package main

import (
	"fmt"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"time"
)

type Event struct {
	ID                        int64
	Symbol, Kind, Title, Link string
	Stamp                     *time.Time
}

func event(e Event, src, ref string) {
	if e.Title == "" || e.Kind == "" || !ticker.MatchString(e.Symbol) {
		panic("invalid event")
	}
	if e.Link != "" {
		u, err := url.Parse(e.Link)
		check(err)
		if (u.Scheme != "https" && u.Scheme != "http") || u.Hostname() == "" {
			panic("invalid link")
		}
	}
	if e.ID != 0 {
		exec(`insert into edits values($1,$2,$3,$4,$5,$6) on conflict(id) do update set symbol=excluded.symbol,kind=excluded.kind,title=excluded.title,stamp=excluded.stamp,link=excluded.link`, e.ID, e.Symbol, e.Kind, e.Title, e.Stamp, e.Link)
		return
	}
	exec(`insert into events(src,ref,symbol,kind,title,stamp,link) values($1,$2,$3,$4,$5,$6,$7) on conflict(src,ref,symbol) do nothing`, src, ref, e.Symbol, e.Kind, e.Title, e.Stamp, e.Link)
}
func filings(cik string) {
	var d struct {
		Filings struct {
			Recent struct{ Form, AccessionNumber, PrimaryDocument, AcceptanceDateTime, Items []string }
		}
	}
	sec("submissions/CIK"+cik+".json", &d)
	a := d.Filings.Recent
	symbol := scalar("select min(symbol) from universe where cik=$1", cik)
	for i, f := range a.Form {
		switch f {
		case "10-K", "10-Q", "8-K", "20-F", "6-K":
		default:
			continue
		}
		var stamp *time.Time
		if t, e := time.Parse(time.RFC3339, a.AcceptanceDateTime[i]); e == nil {
			stamp = &t
		}
		link := "https://www.sec.gov/Archives/edgar/data/" + strings.TrimLeft(cik, "0") + "/" + strings.ReplaceAll(a.AccessionNumber[i], "-", "") + "/" + a.PrimaryDocument[i]
		title := f + " · " + a.PrimaryDocument[i]
		if f == "8-K" && strings.Contains(a.Items[i], "2.02") {
			title = "실적 관련 공시 · " + title
		}
		event(Event{0, symbol, "SEC", title, link, stamp}, "SEC", a.AccessionNumber[i])
	}
}

var earnings = regexp.MustCompile(`(?i)\b(reports|announces)\b.*\b(earnings|financial results|quarter results|EPS)\b`)

func classify(title string) string {
	if c := pair(title); c != nil {
		return c.kind()
	}
	if earnings.MatchString(title) {
		return "실적 기사"
	}
	return "뉴스"
}
func news(s string) {
	now := time.Now().In(ny)
	today := now.Format(time.DateOnly)
	from := scalar(`select greatest($2::date-365,coalesce((select (max(stamp) at time zone 'America/New_York')::date-2 from events where src='Finnhub' and symbol=$1),$2::date-365))::text`, s, today)
	// Record a known outage before a new response advances the watermark.
	exec(`insert into news_gaps select symbol,checked+1,$2::date-366 from news_checked where symbol=$1 and checked+1 <= $2::date-366 on conflict(symbol,first_day) do update set last_day=excluded.last_day`, s, today)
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
		event(Event{0, s, classify(n.Headline), n.Headline, n.URL, t}, "Finnhub", fmt.Sprint(n.ID))
	}
	exec(`insert into news_checked values($1,$2) on conflict(symbol) do update set checked=excluded.checked`, s, today)
}
func syncNews() {
	if os.Getenv("FINNHUB_KEY") != "" {
		for _, s := range pending("Finnhub", 10) {
			if s != "SPY" {
				job("Finnhub", s, 12*time.Hour, func() { news(s) })
				time.Sleep(1100 * time.Millisecond)
			}
		}
	}
}
func init() {
	api("POST /api/events", func(r *http.Request) any {
		var e Event
		body(r, &e)
		event(e, "직접 입력", fmt.Sprint(time.Now().UnixNano()))
		return true
	})
	api("GET /api/events/{s}", func(r *http.Request) any {
		filter := r.URL.Query().Get("type")
		return enrich(list(`with self as (
 select $1::text as symbol union
 select b.symbol from stocks a join stocks b using(cik) where a.symbol=$1 and a.cik<>''
 ), relevant as (
 select f.*,f.symbol not in(select symbol from self) competitor,
 (kind like '실적%' or title like '실적 관련%') earnings
 from event_feed f where f.symbol=any(array(select symbol from self union select peer from peers where symbol=$1))
 )
 select * from relevant where (not competitor or earnings) and
 case $2::text
 when 'earnings' then earnings and not competitor
 when 'peers' then competitor
 when 'sec' then kind='SEC' and not competitor
 when 'targets' then kind like '목표가%' or (src='Finnhub' and not edited and title ~* '(price target| PT ).*[$].*[$]')
 when 'manual' then edited or src='직접 입력'
 else true end
 order by stamp desc nulls first,id desc limit case when $2='targets' then null else 200 end`, r.PathValue("s"), filter), filter == "targets")
	})
}
