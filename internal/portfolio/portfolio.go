package portfolio

import (
	"database/sql"
	"encoding/json"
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
		// Keep the revision check and every changed section on one snapshot.
		tx, err := db.BeginTx(r.Context(), &sql.TxOptions{Isolation: sql.LevelRepeatableRead, ReadOnly: true})
		platform.Check(err)
		defer tx.Rollback()
		params := []any{start, end, symbol, bucket}
		result := map[string]any{}
		var versions map[string]string
		var today string
		if q.Get("sync") == "1" {
			var encoded []byte
			platform.Check(tx.QueryRowContext(r.Context(), revisionsSQL, params...).Scan(&today, &encoded))
			platform.Check(json.Unmarshal(encoded, &versions))
			result["versions"] = versions
		} else {
			today = time.Now().In(market.NY).Format(time.DateOnly)
		}
		result["today"] = today
		section := func(key, query string, args ...any) {
			if versions != nil && versions[key] == q.Get(key) {
				return
			}
			var rows json.RawMessage
			platform.Check(tx.QueryRowContext(r.Context(), "select coalesce(json_agg(t),'[]') from ("+query+") t", args...).Scan(&rows))
			result[key] = rows
		}
		section("cash", `select id,revision,day,kind,symbol,memo,amount::text amount,krw::text krw,currency,to_char(clock,'HH24:MI') clock,
 rate::text rate,commission::text commission,sum(amount) over(order by day) balance,sum(krw) over(order by day) won_balance
 from cash_ledger order by day desc,clock desc,id desc nulls last,kind,symbol`)
		section("rates", "select * from portfolio_rates order by day")
		section("history", "select * from portfolio_days order by day")
		section("positions", "select * from current_positions order by value desc nulls last,symbol")
		section("stats", "select * from realized_stats(nullif($1,'')::date,nullif($2,'')::date,$3,$4) order by scope,label desc", params...)
		section("symbols", "select distinct symbol from journal order by symbol")
		platform.Check(tx.Commit())
		return result
	})
}
