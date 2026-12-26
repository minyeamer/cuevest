package main

import (
	"net/http"
	"os"
	"time"
)

type gap struct {
	Symbol string `json:"symbol"`
	First  string `json:"first"`
	Last   string `json:"last"`
	Count  int    `json:"count"`
}

// Both boundaries are exclusive. Keep pre-listing days out of the audit.
func missing(symbol, prev, next string) gap {
	start, e := time.ParseInLocation(time.DateOnly, prev, ny)
	check(e)
	end, e := time.ParseInLocation(time.DateOnly, next, ny)
	check(e)
	g := gap{Symbol: symbol}
	for d := start.AddDate(0, 0, 1); d.Before(end); d = d.AddDate(0, 0, 1) {
		if !tradingDay(d) {
			continue
		}
		g.Last = d.Format(time.DateOnly)
		if g.Count == 0 {
			g.First = g.Last
		}
		g.Count++
	}
	return g
}

// Run on demand, not on every status refresh. A missing bar can also be a halt.
func auditGaps() any {
	now := time.Now().In(ny)
	until := now.Format(time.DateOnly)
	if now.Hour() >= 20 {
		until = now.AddDate(0, 0, 1).Format(time.DateOnly)
	}
	rows, e := db.Query(`with observed as (
 select symbol,day from bars where src='Alpaca' and day<$1::date
 union all select symbol,$1::date from universe
 union all select 'SPY',$1::date
 ), pairs as (
 select symbol,day,lag(day) over(partition by symbol order by day) as prev from observed
 ) select symbol,prev::text,day::text from pairs where day-prev>1
 and not (day-prev=3 and extract(isodow from prev)=5)
 and (symbol='SPY' or symbol in (select symbol from universe)) order by day desc,symbol`, until)
	check(e)
	defer rows.Close()
	gaps := []gap{}
	for rows.Next() {
		var sym, a, b string
		check(rows.Scan(&sym, &a, &b))
		if g := missing(sym, a, b); g.Count > 0 {
			gaps = append(gaps, g)
		}
	}
	check(rows.Err())
	return map[string]any{"gaps": gaps,
		"absent":  list(`select symbol from (select symbol from universe union select 'SPY') u where not exists(select from bars where src='Alpaca' and symbol=u.symbol) order by symbol`),
		"expired": list(`select src,item from jobs where src in ('Massive','Massive Raw') and status<>'완료' and item<=$1 order by item desc`, now.AddDate(-2, 0, 0).Format(time.DateOnly)),
		"news":    list(`select symbol,first_day,last_day from news_gaps order by last_day desc,symbol`)}
}

func init() {
	api("GET /api/gaps", func(*http.Request) any { return auditGaps() })
	api("POST /api/gaps/{s}", func(r *http.Request) any {
		s := r.PathValue("s")
		if os.Getenv("ALPACA_KEY") == "" || os.Getenv("ALPACA_SECRET") == "" || !ticker.MatchString(s) || (s != "SPY" && scalar("select count(*) from universe where symbol=$1", s) == "0") {
			panic("unavailable")
		}
		exec(`update jobs set due=now() where src in ('Alpaca','Alpaca full') and item=$1`, s)
		return true
	})
}
