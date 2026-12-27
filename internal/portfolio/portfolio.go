package portfolio

import (
	"net/http"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

func registerPortfolio(router *httpapi.Router, db store.DB) {
	router.JSON("GET /api/portfolio", func(r *http.Request) any {
		q := r.URL.Query()
		start, end, symbol, bucket := q.Get("from"), q.Get("to"), q.Get("s"), q.Get("bucket")
		for _, d := range []string{start, end} {
			if d != "" {
				_, err := time.Parse(time.DateOnly, d)
				platform.Check(err)
			}
		}
		if (end != "" && start > end) || (symbol != "" && !market.Ticker.MatchString(symbol)) || (bucket != "" && bucket != "month" && bucket != "year" && bucket != "day") {
			panic("invalid portfolio filter")
		}
		return map[string]any{
			"cash": db.List(`select id,revision,day,kind,symbol,memo,amount::text amount,krw::text krw,currency,to_char(clock,'HH24:MI') clock,
 rate::text rate,commission::text commission,sum(amount) over(order by day) balance,sum(krw) over(order by day) won_balance
 from cash_ledger order by day desc,clock desc,id desc nulls last,kind,symbol`),
			"rates":     db.List("select * from portfolio_rates order by day"),
			"history":   db.List("select * from portfolio_days order by day"),
			"positions": db.List("select * from current_positions order by value desc nulls last,symbol"),
			"stats":     db.List("select * from realized_stats(nullif($1,'')::date,nullif($2,'')::date,$3,$4) order by scope,label desc", start, end, symbol, bucket),
			"symbols":   db.List("select distinct symbol from journal order by symbol"),
			"today":     time.Now().In(market.NY).Format(time.DateOnly),
		}
	})
}
