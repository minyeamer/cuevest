package collection

import (
	"fmt"
	"os"
	"time"

	"cuevest/internal/events"
	"cuevest/internal/market"
)

func (svc *Service) news(s string) {
	now := time.Now().In(market.NY)
	today := now.Format(time.DateOnly)
	from := svc.db.Scalar(`select greatest($2::date-365,coalesce((select (max(stamp) at time zone 'America/New_York')::date-2 from events where src='Finnhub' and symbol=$1),$2::date-365))::text`, s, today)
	// Record a known outage before a new response advances the watermark.
	svc.db.Run(`insert into news_gaps select symbol,checked+1,$2::date-366 from news_checked where symbol=$1 and checked+1 <= $2::date-366 on conflict(symbol,first_day) do update set last_day=excluded.last_day`, s, today)
	var rows []struct {
		ID, Datetime  int64
		Headline, URL string
	}
	get("https://finnhub.io/api/v1/company-news?symbol="+s+"&from="+from+"&to="+now.Format(time.DateOnly), map[string]string{"X-Finnhub-Token": os.Getenv("FINNHUB_KEY")}, &rows)
	for _, n := range rows {
		if n.Headline == "" || n.ID == 0 {
			continue
		}
		var t *time.Time
		if n.Datetime > 0 {
			v := time.Unix(n.Datetime, 0)
			t = &v
		}
		events.Save(svc.db, events.Event{Symbol: s, Kind: events.Classify(n.Headline), Title: n.Headline, Link: n.URL, Stamp: t}, "Finnhub", fmt.Sprint(n.ID))
	}
	svc.db.Run(`insert into news_checked values($1,$2) on conflict(symbol) do update set checked=excluded.checked`, s, today)
}

func (svc *Service) syncNews() {
	if os.Getenv("FINNHUB_KEY") != "" {
		for _, s := range svc.pending("Finnhub", 10) {
			if s != "SPY" {
				svc.job("Finnhub", s, 12*time.Hour, func() { svc.news(s) })
				time.Sleep(1100 * time.Millisecond)
			}
		}
	}
}
