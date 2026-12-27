package portfolio

import (
	"net/http"
	"strings"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

type cashEntry struct {
	ID, Revision                      int64
	Day, Kind, Amount, Symbol, Memo   string
	Remove                            bool
	Currency, Clock, Rate, Commission string
}

func registerCash(router *httpapi.Router, db store.DB) {
	router.JSON("POST /api/cash", func(r *http.Request) any {
		var e cashEntry
		httpapi.Body(r, &e)
		if e.Remove {
			platform.Check(db.QueryRow("delete from cash_entries where id=$1 and revision=$2 returning id", e.ID, e.Revision).Scan(&e.ID))
			return e.ID
		}
		day, err := time.Parse(time.DateOnly, e.Day)
		platform.Check(err)
		e.Symbol = strings.ToUpper(strings.TrimSpace(e.Symbol))
		if day.Year() < 1900 || e.Day > time.Now().In(market.NY).Format(time.DateOnly) || !decimalEntry.MatchString(e.Amount) || (e.Symbol != "" && !market.Ticker.MatchString(e.Symbol)) || len(e.Memo) > 2000 {
			panic("invalid cash entry")
		}
		if e.Currency == "" {
			e.Currency = "USD"
		}
		if e.Clock == "" {
			e.Clock = "00:00"
		}
		if e.Rate == "" {
			e.Rate = "0"
		}
		if e.Commission == "" {
			e.Commission = "0"
		}
		clock, err := time.Parse("15:04", e.Clock)
		platform.Check(err)
		if clock.Format("15:04") != e.Clock || !decimalEntry.MatchString(e.Rate) || !decimalEntry.MatchString(e.Commission) {
			panic("invalid exchange")
		}
		args := []any{e.Day, e.Kind, e.Amount, e.Symbol, e.Memo, e.Currency, e.Clock, e.Rate, e.Commission}
		if e.ID == 0 {
			platform.Check(db.QueryRow(`insert into cash_entries(day,kind,amount,symbol,memo,currency,clock,rate,commission)
 values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id`, args...).Scan(&e.ID))
		} else {
			platform.Check(db.QueryRow(`update cash_entries set day=$1,kind=$2,amount=$3,symbol=$4,memo=$5,currency=$6,clock=$7,rate=$8,commission=$9,revision=revision+1
 where id=$10 and revision=$11 returning id`, append(args, e.ID, e.Revision)...).Scan(&e.ID))
		}
		return e.ID
	})
}
