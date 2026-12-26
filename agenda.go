package main

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

const beaFeed = "https://www.bea.gov/news/schedule/ics/online-calendar-subscription.ics"

type release struct {
	Day, Symbol, Title, Slot string
	Actual, Estimate         *float64
}

func parseBEA(data string) []release {
	data = strings.ReplaceAll(data, "\r\n", "\n")
	data = strings.NewReplacer("\n ", "", "\n\t", "").Replace(data)
	if !strings.Contains(data, "END:VCALENDAR") {
		panic("incomplete schedule")
	}
	var rows []release
	for _, block := range strings.Split(data, "BEGIN:VEVENT")[1:] {
		var title, stamp string
		cancelled := false
		for _, line := range strings.Split(block, "\n") {
			name, value, _ := strings.Cut(line, ":")
			field, _, _ := strings.Cut(name, ";")
			switch field {
			case "DTSTART":
				stamp = value
			case "SUMMARY":
				title = strings.ReplaceAll(value, `\,`, ",")
			case "STATUS":
				cancelled = value == "CANCELLED"
			}
		}
		if cancelled || title == "" {
			continue
		}
		d, e := time.Parse("20060102T150405Z", stamp)
		check(e)
		d = d.In(ny)
		rows = append(rows, release{Day: d.Format(time.DateOnly), Title: title, Slot: d.Format("15:04")})
	}
	return rows
}

// Replace a complete provider window only after every page has arrived.
func replaceAgenda(source, start, end string, rows []release) {
	if len(rows) == 0 {
		panic("empty schedule")
	}
	data, e := json.Marshal(rows)
	check(e)
	tx, e := db.Begin()
	check(e)
	defer tx.Rollback()
	_, e = tx.Exec(`delete from agenda where source=$1 and day between $2 and $3`, source, start, end)
	check(e)
	_, e = tx.Exec(`insert into agenda select $1,"Day","Symbol","Title","Slot","Actual","Estimate" from jsonb_to_recordset($2) as t("Day" date,"Symbol" text,"Title" text,"Slot" text,"Actual" float8,"Estimate" float8) where "Day" between $3::date and $4::date on conflict do nothing`, source, string(data), start, end)
	check(e)
	check(tx.Commit())
}
func syncBEA() {
	if !due("BEA", "US") {
		return
	}
	job("BEA", "US", 24*time.Hour, func() {
		fetch(beaFeed, nil, func(r io.Reader) {
			data, e := io.ReadAll(r)
			check(e)
			replaceAgenda("BEA", "1900-01-01", "9999-12-31", parseBEA(string(data)))
		})
	})
}

// Finnhub may truncate a busy date range to the latest 1,500 records.
func collectWindow(offset, size int, read func(int, int) bool) {
	if read(offset, offset+size-1) {
		return
	}
	if size <= 1 {
		panic("incomplete daily earnings calendar")
	}
	left := size / 2
	collectWindow(offset, left, read)
	collectWindow(offset+left, size-left, read)
}
func syncEarnings() {
	key := os.Getenv("FINNHUB_KEY")
	if key == "" || !due("Finnhub Calendar", "US") {
		return
	}
	job("Finnhub Calendar", "US", 12*time.Hour, func() {
		today := time.Now().In(ny)
		start := today.AddDate(0, 0, -30)
		var rows []release
		for i := 0; i < 4; i++ {
			collectWindow(30*i, 30, func(lo, hi int) bool {
				from := start.AddDate(0, 0, lo).Format(time.DateOnly)
				to := start.AddDate(0, 0, hi).Format(time.DateOnly)
				var result struct {
					EarningsCalendar *[]struct {
						Date, Symbol, Hour     string
						EPSActual, EPSEstimate *float64
					}
				}
				get("https://finnhub.io/api/v1/calendar/earnings?from="+from+"&to="+to, map[string]string{"X-Finnhub-Token": key}, &result)
				time.Sleep(1100 * time.Millisecond)
				if result.EarningsCalendar == nil {
					panic("missing earnings calendar")
				}
				if len(*result.EarningsCalendar) >= 1500 {
					return false
				}
				for _, e := range *result.EarningsCalendar {
					if !ticker.MatchString(e.Symbol) || e.Date < from || e.Date > to {
						continue
					}
					slot := map[string]string{"bmo": "장 전", "amc": "장 후", "dmh": "장중"}[e.Hour]
					if slot == "" {
						slot = "시각 미정"
					}
					rows = append(rows, release{e.Date, e.Symbol, "실적 발표", slot, e.EPSActual, e.EPSEstimate})
				}
				return true
			})
		}
		replaceAgenda("Finnhub Calendar", start.Format(time.DateOnly), start.AddDate(0, 0, 119).Format(time.DateOnly), rows)
	})
}

const calendarDays = `with scope as (
 select symbol from universe where $1='' or symbol=$1 or symbol in (select peer from peers where symbol=$1)
 ), entries as (
 select * from agenda where source=$2 and (source='BEA' or symbol in (select symbol from scope))
 union all
 select src,(stamp at time zone 'America/New_York')::date,symbol,title,to_char(stamp at time zone 'America/New_York','HH24:MI'),null,null
 from timeline where $2='Finnhub Calendar' and symbol in(select symbol from scope)
 and (kind='실적 발표' or title like '실적 관련 공시%' or ((edited or src='직접 입력') and kind='일정'))
 ) select * from entries where day >=$3::date and day<$4::date order by day,slot,symbol,title`

func init() {
	api("GET /api/markers/{s}", func(r *http.Request) any {
		s := r.PathValue("s")
		if !ticker.MatchString(s) {
			panic("invalid ticker")
		}
		return map[string]any{
			"trades": list(`select j.id,j.note,n.title,f.buying,to_char(f.stamp,'YYYY-MM-DD"T"HH24:MI') stamp,
 f.price::text price,f.qty::text qty,f.reason from journal j join fills f on j.id=f.trade
 left join notes n on n.id=j.note where j.symbol=$1 order by f.stamp,f.buying desc,f.trade,f.seq`, s),
			"dates": list(calendarDays, s, "Finnhub Calendar", "1900-01-01", "9999-12-31"),
		}
	})

	api("GET /api/agenda", func(r *http.Request) any {
		q := r.URL.Query()
		month, e := time.Parse("2006-01", q.Get("month"))
		check(e)
		s := q.Get("s")
		source := "Finnhub Calendar"
		if q.Get("type") == "economy" {
			source = "BEA"
		}
		return map[string]any{
			"sync": list("select status,updated from jobs where src=$1 and item='US'", source),
			"days": list(calendarDays, s, source, month.Format(time.DateOnly), month.AddDate(0, 1, 0).Format(time.DateOnly))}
	})
}
