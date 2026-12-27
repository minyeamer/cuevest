package main

import (
	"net/http"
	"time"
)

func init() {
	api("GET /api/portfolio", func(r *http.Request) any {
		q := r.URL.Query()
		start, end, symbol, bucket := q.Get("from"), q.Get("to"), q.Get("s"), q.Get("bucket")
		for _, d := range []string{start, end} {
			if d != "" {
				_, err := time.Parse(time.DateOnly, d)
				check(err)
			}
		}
		if (end != "" && start > end) || (symbol != "" && !ticker.MatchString(symbol)) || (bucket != "" && bucket != "month" && bucket != "year" && bucket != "day") {
			panic("invalid portfolio filter")
		}
		return map[string]any{
			"cash": list(`select id,revision,day,kind,symbol,memo,amount::text amount,krw::text krw,currency,to_char(clock,'HH24:MI') clock,
 rate::text rate,commission::text commission,sum(amount) over(order by day) balance,sum(krw) over(order by day) won_balance
 from cash_ledger order by day desc,clock desc,id desc nulls last,kind,symbol`),
			"rates":     list("select * from portfolio_rates order by day"),
			"history":   list("select * from portfolio_days order by day"),
			"positions": list("select * from current_positions order by value desc nulls last,symbol"),
			"stats":     list("select * from realized_stats(nullif($1,'')::date,nullif($2,'')::date,$3,$4) order by scope,label desc", start, end, symbol, bucket),
			"symbols":   list("select distinct symbol from journal order by symbol"),
			"today":     time.Now().In(ny).Format(time.DateOnly),
		}
	})
}
