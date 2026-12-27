package collection

import (
	"encoding/json"
	"fmt"
	"os"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform"
)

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

func (svc *Service) SaveBars(src string, rows []Bar, day string) {
	if len(rows) == 0 {
		panic("empty")
	}
	data, e := json.Marshal(rows)
	platform.Check(e)
	svc.db.Run(`insert into bars select "T",$1,$2,"O","H","L","C","V" from jsonb_to_recordset($3) as t("T" text,"O" float8,"H" float8,"L" float8,"C" float8,"V" float8) where "T" in(select symbol from universe) or "T"='SPY'
 on conflict(symbol,day,src) do update set o=excluded.o,h=excluded.h,l=excluded.l,c=excluded.c,v=excluded.v`, day, src, string(data))
}

func (svc *Service) massive(day, key string, adjusted bool) {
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
			svc.SaveBars(src, d.Results, day)
			return
		}
	}
	panic("incomplete")
}

func days(now time.Time) []string {
	d := now.In(market.NY)
	if d.Hour() < 20 {
		d = d.AddDate(0, 0, -1)
	}
	var out []string
	for end := now.AddDate(-2, 0, 0); d.After(end); d = d.AddDate(0, 0, -1) {
		if market.TradingDay(d) {
			out = append(out, d.Format(time.DateOnly))
		}
	}
	return out
}

func (svc *Service) syncMassive() {
	if key := os.Getenv("MASSIVE_KEY"); key != "" {
		svc.massiveValuation(key)
		var scheduled map[string]bool
		platform.Check(json.Unmarshal([]byte(svc.db.Scalar("select coalesce(json_object_agg(src||item,true),'{}') from jobs where src in ('Massive','Massive Raw') and due>now()")), &scheduled))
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
				svc.job(source, d, ttl, func() { svc.massive(d, key, source == "Massive") })
				time.Sleep(13 * time.Second)
				n++
				if n == 4 {
					break outer
				}
			}
		}
		svc.actionBatch(key)
	}
}
