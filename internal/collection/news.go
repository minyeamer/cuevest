package collection

import (
	"database/sql"
	"fmt"
	"os"
	"time"

	"cuevest/internal/events"
	"cuevest/internal/market"
	"cuevest/internal/platform"
)

func (svc *Service) news(s string) {
	now := time.Now().In(market.NY)
	today := now.Format(time.DateOnly)
	from := svc.db.Scalar(`select greatest($2::date-365,coalesce((select (max(stamp) at time zone 'America/New_York')::date-2 from events where src='Finnhub' and symbol=$1),$2::date-365))::text`, s, today)
	// Record a known outage before a new response advances the watermark.
	svc.db.Run(`insert into news_gaps select symbol,checked+1,$2::date-366 from news_checked where symbol=$1 and checked+1 <= $2::date-366 on conflict(symbol,first_day) do update set last_day=excluded.last_day`, s, today)
	svc.fetchNews(s, from, today)
	svc.db.Run(`insert into news_checked values($1,$2) on conflict(symbol) do update set checked=excluded.checked`, s, today)
}

func (svc *Service) fetchNews(s, from, to string) string {
	oldest := to
	var rows []struct {
		ID, Datetime  int64
		Headline, URL string
	}
	get("https://finnhub.io/api/v1/company-news?symbol="+s+"&from="+from+"&to="+to, map[string]string{"X-Finnhub-Token": os.Getenv("FINNHUB_KEY")}, &rows)
	for _, n := range rows {
		if n.Headline == "" || n.ID == 0 {
			continue
		}
		var t *time.Time
		if n.Datetime > 0 {
			v := time.Unix(n.Datetime, 0)
			t = &v
			oldest = min(oldest, v.In(market.NY).Format(time.DateOnly))
		}
		events.Save(svc.db, events.Event{Symbol: s, Kind: events.Classify(n.Headline), Title: n.Headline, Link: n.URL, Stamp: t}, "Finnhub", fmt.Sprint(n.ID))
	}
	// Revisit the boundary day if the provider may have truncated the result.
	if len(rows) >= 200 {
		return max(from, oldest)
	}
	return previousNewsDay(from)
}

func previousNewsDay(day string) string {
	d, err := time.Parse(time.DateOnly, day)
	platform.Check(err)
	return d.AddDate(0, 0, -1).Format(time.DateOnly)
}

func (svc *Service) backfillNews(today string) {
	var symbol, from, to string
	err := svc.db.QueryRow(`with pending as (
 select u.symbol,coalesce(h.through_day,(select (stamp at time zone 'America/New_York')::date from events
 where src='Finnhub' and symbol=u.symbol and stamp is not null order by stamp limit 1),$1::date-1) last_day,
 j.updated,v.usd
 from universe u join news_checked c using(symbol)
 left join news_history h using(symbol) left join valuations v using(symbol)
 left join jobs j on j.src='Finnhub History' and j.item=u.symbol
 where (j.due is null or j.due<=now()) and (h.through_day is null or h.through_day >= $1::date-365)
 ) select symbol,greatest(last_day-29,$1::date-365)::text,last_day::text from pending
 where last_day >= $1::date-365 order by updated nulls first,usd desc nulls last,symbol limit 1`, today).Scan(&symbol, &from, &to)
	if err == sql.ErrNoRows {
		return
	}
	platform.Check(err)
	svc.job("Finnhub History", symbol, 0, func() {
		boundary := svc.fetchNews(symbol, from, to)
		svc.db.Run(`insert into news_history values($1,least($2::date,$3::date-1))
  on conflict(symbol) do update set through_day=excluded.through_day`, symbol, boundary, to)
	})
}

func (svc *Service) syncNews() {
	if os.Getenv("FINNHUB_KEY") != "" {
		for _, s := range svc.pending("Finnhub", 10) {
			if s != "SPY" {
				svc.job("Finnhub", s, 12*time.Hour, func() { svc.news(s) })
				time.Sleep(1100 * time.Millisecond)
			}
		}
		svc.backfillNews(time.Now().In(market.NY).Format(time.DateOnly))
	}
}
