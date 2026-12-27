package collection

import (
	"encoding/json"
	"log"
	"net/url"
	"os"
	"sync"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform"
)

// Keep each provider separate. Use one series per symbol to avoid a splice across split bases.
func (svc *Service) history(symbol, key, secret string) {
	args := url.Values{"timeframe": {"1Day"}, "feed": {"sip"}, "adjustment": {"split"}, "start": {"1970-01-01"}, "end": {time.Now().Add(-20 * time.Minute).UTC().Format(time.RFC3339)}, "limit": {"10000"}, "sort": {"desc"}}
	now := time.Now().In(market.NY)
	if now.Hour() < 20 {
		args.Set("end", time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, market.NY).Add(-time.Second).UTC().Format(time.RFC3339))
	}
	// Refresh a short overlap. Periodically re-read the full history for adjustments.
	var last string
	platform.Check(svc.db.QueryRow("select coalesce(max(day)::text,'') from bars where symbol=$1 and src='Alpaca'", symbol).Scan(&last))
	if last != "" && !svc.due("Alpaca full", symbol) {
		day, e := time.Parse(time.DateOnly, last)
		platform.Check(e)
		args.Set("start", day.AddDate(0, 0, -10).Format(time.DateOnly))
	}
	var all []json.RawMessage
	for {
		var data struct {
			Bars []json.RawMessage
			Next string `json:"next_page_token"`
		}
		<-alpacaRate.C
		get("https://data.alpaca.markets/v2/stocks/"+symbol+"/bars?"+args.Encode(), map[string]string{"APCA-API-KEY-ID": key, "APCA-API-SECRET-KEY": secret}, &data)
		all = append(all, data.Bars...)
		if data.Next == "" {
			break
		}
		args.Set("page_token", data.Next)
		time.Sleep(400 * time.Millisecond)
	}
	if len(all) == 0 {
		panic("empty SIP")
	}
	b, e := json.Marshal(all)
	platform.Check(e)
	svc.db.Run(`insert into bars select $1,(t at time zone 'America/New_York')::date,'Alpaca',o,h,l,c,v from jsonb_to_recordset($2) as a(t timestamptz,o float8,h float8,l float8,c float8,v float8)
 on conflict(symbol,day,src) do update set o=excluded.o,h=excluded.h,l=excluded.l,c=excluded.c,v=excluded.v`, symbol, string(b))
	if args.Get("start") == "1970-01-01" {
		svc.db.Run(`insert into jobs values('Alpaca full',$1,'완료',now(),now()+interval '7 days') on conflict(src,item) do update set updated=now(),due=excluded.due,status=excluded.status`, symbol)
	}
}

func (svc *Service) pending(src string, n int) []string {
	var out []string
	platform.Check(json.Unmarshal(svc.listSymbols(src, n), &out))
	return out
}

func (svc *Service) listSymbols(src string, n int) []byte {
	return []byte(svc.db.Scalar(`select coalesce(json_agg(symbol),'[]') from (select u.symbol from (select symbol from universe union select 'SPY' where $1='Alpaca') u left join jobs j on j.src=$1 and j.item=u.symbol where j.due is null or j.due<=now() order by (u.symbol='SPY') desc,j.updated nulls first,u.symbol limit $2) a`, src, n))
}

// Share the request budget across symbols and pagination.
var alpacaRate = time.NewTicker(450 * time.Millisecond)

func (svc *Service) syncHistory() {
	key, secret := os.Getenv("ALPACA_KEY"), os.Getenv("ALPACA_SECRET")
	if key == "" || secret == "" {
		return
	}
	var wg sync.WaitGroup
	slots := make(chan struct{}, 4)
	for _, s := range svc.pending("Alpaca", 24) {
		slots <- struct{}{}
		wg.Go(func() {
			defer func() {
				<-slots
				if recover() != nil {
					log.Print("Alpaca job interrupted")
				}
			}()
			svc.job("Alpaca", s, 18*time.Hour, func() { svc.history(s, key, secret) })
		})
	}
	wg.Wait()
}
