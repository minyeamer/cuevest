package main

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"time"
)

var ny, _ = time.LoadLocation("America/New_York")
var client = http.Client{Timeout: 25 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
var workers []chan struct{}

func fetch(address string, headers map[string]string, consume func(io.Reader)) {
	req, e := http.NewRequest("GET", address, nil)
	req.Header.Set("User-Agent", "Cuevest/1.0 (personal stock dashboard)")
	check(e)
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	res, e := client.Do(req)
	if e != nil {
		panic("network")
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		panic(fmt.Sprintf("HTTP %d", res.StatusCode))
	}
	consume(io.LimitReader(res.Body, 64<<20))
}
func get(address string, h map[string]string, v any) {
	fetch(address, h, func(r io.Reader) { check(json.NewDecoder(r).Decode(v)) })
}
func job(src, item string, ttl time.Duration, fn func()) {
	status := "완료"
	defer func() {
		if x := recover(); x != nil {
			status = "실패"
			ttl = 30 * time.Minute
			if x == "no facts" || x == "USD 시총 미제공" {
				status = "미제공"
				ttl = 24 * time.Hour
			}
			if x == "휴장 또는 미제공" {
				ttl = 7 * 24 * time.Hour
			}
			if s, ok := x.(string); ok && status == "실패" {
				status += " " + s
			}
			log.Println(src, item, status)
		}
		exec(`insert into jobs values($1,$2,$3,now(),now()+$4*interval '1 second') on conflict(src,item) do update set status=excluded.status,updated=now(),due=excluded.due`, src, item, status, ttl.Seconds())
	}()
	fn()
}
func due(src, item string) bool {
	return scalar("select count(*) from jobs where src=$1 and item=$2 and due>now()", src, item) == "0"
}

type Bar struct {
	T             string
	O, H, L, C, V float64
}

// Massive sends both T (symbol) and t (Unix time). Bind both explicitly
// to keep encoding/json's case-insensitive fallback away from the ticker.
func (b *Bar) UnmarshalJSON(data []byte) error {
	type fields Bar
	return json.Unmarshal(data, &struct {
		*fields
		Timestamp int64 `json:"t"`
	}{fields: (*fields)(b)})
}

func saveBars(src string, rows []Bar, day string) {
	if len(rows) == 0 {
		panic("empty")
	}
	data, e := json.Marshal(rows)
	check(e)
	exec(`insert into bars select "T",$1,$2,"O","H","L","C","V" from jsonb_to_recordset($3) as t("T" text,"O" float8,"H" float8,"L" float8,"C" float8,"V" float8) where "T" in(select symbol from universe) or "T"='SPY'
 on conflict(symbol,day,src) do update set o=excluded.o,h=excluded.h,l=excluded.l,c=excluded.c,v=excluded.v`, day, src, string(data))
}
func massive(day, key string, adjusted bool) {
	var d struct {
		Results []Bar
		Status  string
	}
	get("https://api.massive.com/v2/aggs/grouped/locale/us/market/stocks/"+day+fmt.Sprint("?adjusted=", adjusted), map[string]string{"Authorization": "Bearer " + key}, &d)
	if len(d.Results) == 0 && d.Status == "OK" {
		panic("휴장 또는 미제공")
	}
	for _, r := range d.Results {
		if r.T == "SPY" {
			src := "Massive"
			if !adjusted {
				src = "Massive Raw"
			}
			saveBars(src, d.Results, day)
			return
		}
	}
	panic("incomplete")
}
func days(now time.Time) []string {
	d := now.In(ny)
	if d.Hour() < 20 {
		d = d.AddDate(0, 0, -1)
	}
	var out []string
	for end := now.AddDate(-2, 0, 0); d.After(end); d = d.AddDate(0, 0, -1) {
		if tradingDay(d) {
			out = append(out, d.Format(time.DateOnly))
		}
	}
	return out
}
func syncIndexes() {
	for k, u := range urls {
		if due("Index", k) {
			job("Index", k, 24*time.Hour, func() { fetch(u, nil, func(r io.Reader) { applyIndex(k, parseIndex(k, r)) }) })
		}
	}
}
func syncMassive() {
	if key := os.Getenv("MASSIVE_KEY"); key != "" {
		massiveValuation(key)
		var scheduled map[string]bool
		check(json.Unmarshal([]byte(scalar("select coalesce(json_object_agg(src||item,true),'{}') from jobs where src in ('Massive','Massive Raw') and due>now()")), &scheduled))
		n := 0
	outer:
		for i, d := range days(time.Now()) {
			for _, source := range []string{"Massive", "Massive Raw"} {
				if scheduled[source+d] {
					continue
				}
				ttl := 30 * 24 * time.Hour
				if i < 3 {
					ttl = 12 * time.Hour
				}
				job(source, d, ttl, func() { massive(d, key, source == "Massive") })
				time.Sleep(13 * time.Second)
				n++
				if n == 4 {
					break outer
				}
			}
		}
		actionBatch(key)
	}
}

// Each provider has one loop. Retries wake that loop without overlapping a running batch.
func schedule(name string, delay time.Duration, run func()) {
	wake := make(chan struct{}, 1)
	workers = append(workers, wake)
	go func() {
		for {
			func() {
				defer func() {
					if recover() != nil {
						log.Print(name, " sync interrupted")
					}
				}()
				run()
			}()
			select {
			case <-wake:
			case <-time.After(delay):
			}
		}
	}()
}
func startSync() {
	schedule("FRED", time.Minute, syncBenchmarks)
	schedule("BEA", time.Minute, syncBEA)
	schedule("index", time.Minute, syncIndexes)
	schedule("Massive", 10*time.Second, syncMassive)
	schedule("SEC", 2*time.Second, func() { syncIdentifiers(); secBatch("SEC Filings", filings); secBatch("SEC Facts", facts) })
	schedule("Finnhub", 3*time.Second, func() { syncEarnings(); syncValuations(); syncNews() })
	schedule("Alpaca", time.Second, syncHistory)
}
func init() {
	api("GET /api/status", func(*http.Request) any {
		keys := map[string]bool{}
		for _, k := range []string{"MASSIVE_KEY", "SEC_AGENT", "FINNHUB_KEY", "ALPACA_KEY"} {
			keys[k] = os.Getenv(k) != ""
		}
		keys["ALPACA_KEY"] = keys["ALPACA_KEY"] && os.Getenv("ALPACA_SECRET") != ""
		progress := list(`with targets as (
 select 'Alpaca' src,symbol item from universe union select 'Alpaca','SPY'
 union select 'FRED','SP500' union select 'FRED','NASDAQ100' union select 'FRED','DEXKOUS'
 union select 'Finnhub',symbol from universe union select 'Finnhub Cap',symbol from universe
 union select 'SEC Filings',cik from universe where cik<>''
 union select 'SEC Facts',cik from universe where cik<>''
 ) select src,count(*) total,count(*) filter(where status='완료') done,count(*) filter(where status like '실패%') failed,count(*) filter(where status like '미제공%') unavailable from targets left join jobs using(src,item) group by src order by src`)
		return map[string]any{"keys": keys, "progress": progress, "unmapped": list("select symbol from universe where cik='' order by symbol"), "jobs": list("select * from ((select src,item,status,updated,due from jobs where src<>'Alpaca full' order by updated desc limit 30) union select src,item,status,updated,due from jobs where status like '실패%' or status like '미제공%') a order by updated desc"), "coverage": list("select src,min(first_day) min,max(last_day) max,count(*) symbols from (select src,symbol,min(day) first_day,max(day) last_day from bars group by src,symbol) a group by src order by src")}
	})
	api("POST /api/retry", func(*http.Request) any {
		exec("update jobs set due=now() where status like '실패%' and not (src in ('Massive','Massive Raw') and item<=$1)", time.Now().In(ny).AddDate(-2, 0, 0).Format(time.DateOnly))
		for _, wake := range workers {
			select {
			case wake <- struct{}{}:
			default:
			}
		}
		return true
	})
}
