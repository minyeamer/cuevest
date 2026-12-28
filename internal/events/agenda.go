package events

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

type Release struct {
	Day, Symbol, Title, Slot string
	Actual, Estimate         *float64
}

func ParseBEA(data string) []Release {
	data = strings.ReplaceAll(data, "\r\n", "\n")
	data = strings.NewReplacer("\n ", "", "\n\t", "").Replace(data)
	if !strings.Contains(data, "END:VCALENDAR") {
		panic("incomplete schedule")
	}
	var rows []Release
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
		platform.Check(e)
		d = d.In(market.NY)
		rows = append(rows, Release{Day: d.Format(time.DateOnly), Title: title, Slot: d.Format("15:04")})
	}
	return rows
}

// Replace a complete provider window only after every page has arrived.
func ReplaceAgenda(db store.DB, source, start, end string, rows []Release) {
	if len(rows) == 0 {
		panic("empty schedule")
	}
	data, e := json.Marshal(rows)
	platform.Check(e)
	tx, e := db.Begin()
	platform.Check(e)
	defer tx.Rollback()
	_, e = tx.Exec(`delete from agenda where source=$1 and day between $2 and $3`, source, start, end)
	platform.Check(e)
	_, e = tx.Exec(`insert into agenda select $1,"Day","Symbol","Title","Slot","Actual","Estimate" from jsonb_to_recordset($2) as t("Day" date,"Symbol" text,"Title" text,"Slot" text,"Actual" float8,"Estimate" float8) where "Day" between $3::date and $4::date on conflict do nothing`, source, string(data), start, end)
	platform.Check(e)
	platform.Check(tx.Commit())
}

const calendarDays = `with scope as (
 select symbol from universe where $1='' or symbol=$1 or symbol in (select peer from peers where symbol=$1)
 ), entries as (
 select * from agenda where source=$2 and (source='BEA' or symbol in (select symbol from scope))
 union all
 select src,(stamp at time zone 'America/New_York')::date,symbol,title,to_char(stamp at time zone 'America/New_York','HH24:MI'),null,null
 from timeline where $2='Finnhub Calendar' and symbol=any(array(select symbol from scope))
 and (kind='실적 발표' or title like '실적 관련 공시%' or ((edited or src='직접 입력') and kind='일정'))
 ) select * from entries where day >=$3::date and day<$4::date order by day,slot,symbol,title`

const tradesSQL = `select j.id,j.note,n.title,f.buying,to_char(f.stamp,'YYYY-MM-DD"T"HH24:MI') stamp,
 f.price::text price,f.qty::text qty,f.reason from journal j join fills f on j.id=f.trade
 left join notes n on n.id=j.note where j.symbol=$1 order by f.stamp,f.buying desc,f.trade,f.seq`

const coverageSQL = `select min(stamp at time zone 'America/New_York')::date as first,max(stamp at time zone 'America/New_York')::date as last,count(*) from events where src='Finnhub' and stamp is not null and symbol=any(array(select $1::text union select symbol from stocks where cik=(select cik from stocks where symbol=$1 and cik<>'')))`

func registerAgenda(router *httpapi.Router, db store.DB) {
	router.JSON("GET /api/markers/{s}", func(r *http.Request) any {
		s := r.PathValue("s")
		if !market.Ticker.MatchString(s) {
			panic("invalid ticker")
		}
		return map[string]any{
			"trades":   db.List(tradesSQL, s),
			"coverage": db.List(coverageSQL, s),
			"dates":    db.List(calendarDays, s, "Finnhub Calendar", "1900-01-01", "9999-12-31"),
		}
	})

	router.JSON("GET /api/agenda", func(r *http.Request) any {
		q := r.URL.Query()
		month, e := time.Parse("2006-01", q.Get("month"))
		platform.Check(e)
		s := q.Get("s")
		source := "Finnhub Calendar"
		if q.Get("type") == "economy" {
			source = "BEA"
		}
		return map[string]any{
			"sync": db.List("select status,updated from jobs where src=$1 and item='US'", source),
			"days": db.List(calendarDays, s, source, month.Format(time.DateOnly), month.AddDate(0, 1, 0).Format(time.DateOnly))}
	})
}
