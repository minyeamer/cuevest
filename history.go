package main

import (
	"encoding/json"
	"net/url"
	"os"

	"time"
)

// Keep each provider separate. Use one series per symbol to avoid a splice across split bases.
func history(symbol, key, secret string) {
	args := url.Values{"timeframe": {"1Day"}, "feed": {"sip"}, "adjustment": {"split"}, "start": {"1970-01-01"}, "end": {time.Now().Add(-20 * time.Minute).UTC().Format(time.RFC3339)}, "limit": {"10000"}, "sort": {"desc"}}
	now := time.Now().In(ny)
	if now.Hour() < 20 {
		args.Set("end", time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, ny).Add(-time.Second).UTC().Format(time.RFC3339))
	}
	var all []json.RawMessage
	for {
		var data struct {
			Bars []json.RawMessage
			Next string `json:"next_page_token"`
		}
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
	check(e)
	exec(`insert into bars select $1,(t at time zone 'America/New_York')::date,'Alpaca',o,h,l,c,v from jsonb_to_recordset($2) as a(t timestamptz,o float8,h float8,l float8,c float8,v float8)
 on conflict(symbol,day,src) do update set o=excluded.o,h=excluded.h,l=excluded.l,c=excluded.c,v=excluded.v`, symbol, string(b))
}
func pending(src string, n int) []string {
	var out []string
	check(json.Unmarshal(listSymbols(src, n), &out))
	return out
}
func listSymbols(src string, n int) []byte {
	return []byte(scalar(`select coalesce(json_agg(symbol),'[]') from (select u.symbol from (select symbol from universe union select 'SPY') u left join jobs j on j.src=$1 and j.item=u.symbol where j.due is null or j.due<=now() order by (u.symbol='SPY') desc,j.updated nulls first,u.symbol limit $2) a`, src, n))
}
func init() {
	extra = append(extra, func() {
		key, secret := os.Getenv("ALPACA_KEY"), os.Getenv("ALPACA_SECRET")
		if key == "" || secret == "" {
			return
		}
		for _, s := range pending("Alpaca", 10) {
			job("Alpaca", s, 18*time.Hour, func() { history(s, key, secret) })
			time.Sleep(500 * time.Millisecond)
		}
	})
}
