package main

import (
	"net/http"
	"strings"
	"time"
)

type cashEntry struct {
	ID, Revision                    int64
	Day, Kind, Amount, Symbol, Memo string
	Remove                          bool
}

func init() {
	api("POST /api/cash", func(r *http.Request) any {
		var e cashEntry
		body(r, &e)
		if e.Remove {
			check(db.QueryRow("delete from cash_entries where id=$1 and revision=$2 returning id", e.ID, e.Revision).Scan(&e.ID))
			return e.ID
		}
		day, err := time.Parse(time.DateOnly, e.Day)
		check(err)
		e.Symbol = strings.ToUpper(strings.TrimSpace(e.Symbol))
		if day.Year() < 1900 || e.Day > time.Now().In(ny).Format(time.DateOnly) || !decimalEntry.MatchString(e.Amount) || (e.Symbol != "" && !ticker.MatchString(e.Symbol)) || len(e.Memo) > 2000 {
			panic("invalid cash entry")
		}
		if e.ID == 0 {
			check(db.QueryRow(`insert into cash_entries(day,kind,amount,symbol,memo) values($1,$2,$3,$4,$5) returning id`, e.Day, e.Kind, e.Amount, e.Symbol, e.Memo).Scan(&e.ID))
		} else {
			check(db.QueryRow(`update cash_entries set day=$1,kind=$2,amount=$3,symbol=$4,memo=$5,revision=revision+1 where id=$6 and revision=$7 returning id`, e.Day, e.Kind, e.Amount, e.Symbol, e.Memo, e.ID, e.Revision).Scan(&e.ID))
		}
		return e.ID
	})
}
