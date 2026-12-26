package main

import (
	"fmt"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strconv"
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

var target = regexp.MustCompile(`(?i)^(.{2,50}?) (?:raises|lowers|cuts|boosts|hikes) .{0,80}?(?:price target|pt) .{0,60}?to [$]([0-9.]+) from [$]([0-9.]+)`)
var earnings = regexp.MustCompile(`(?i)\b(reports|announces)\b.*\b(earnings|financial results|quarter results|EPS)\b`)

func classify(title string) string {
	if a := target.FindStringSubmatch(title); a != nil {
		to, e := strconv.ParseFloat(a[2], 64)
		from, f := strconv.ParseFloat(a[3], 64)
		if e == nil && f == nil && to > 0 && from > 0 {
			if to > from {
				return "목표가 상향"
			}
			if to < from {
				return "목표가 하향"
			}
		}
	}
	if earnings.MatchString(title) {
		return "실적 기사"
	}
	return "뉴스"
}
func news(s string) {
	now := time.Now().In(ny)
	from := scalar(`select greatest(current_date-365,coalesce((select max(stamp)::date-2 from events where src='Finnhub' and symbol=$1),current_date-365))::text`, s)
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
}
func init() {
	extra = append(extra, func() {
		secBatch("SEC Filings", filings)
		if os.Getenv("FINNHUB_KEY") != "" {
			for _, s := range pending("Finnhub", 10) {
				if s != "SPY" {
					job("Finnhub", s, 12*time.Hour, func() { news(s) })
					time.Sleep(1100 * time.Millisecond)
				}
			}
		}
	})
	api("POST /api/events", func(r *http.Request) any {
		var e Event
		body(r, &e)
		event(e, "직접 입력", fmt.Sprint(time.Now().UnixNano()))
		return true
	})
	api("GET /api/events/{s}", func(r *http.Request) any {
		return list(`select * from event_feed where symbol=$1 or symbol in(select peer from peers where symbol=$1) and (kind like '실적%' or title like '실적 관련%') or symbol in(select b.symbol from stocks a join stocks b using(cik) where a.symbol=$1 and a.cik<>'') order by stamp desc nulls first,id desc limit 200`, r.PathValue("s"))
	})
}
