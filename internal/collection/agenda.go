package collection

import (
	"io"
	"os"
	"time"

	"cuevest/internal/events"
	"cuevest/internal/market"
	"cuevest/internal/platform"
)

const beaFeed = "https://www.bea.gov/news/schedule/ics/online-calendar-subscription.ics"

func (svc *Service) syncBEA() {
	if !svc.due("BEA", "US") {
		return
	}
	svc.job("BEA", "US", 24*time.Hour, func() {
		fetch(beaFeed, nil, func(r io.Reader) {
			data, e := io.ReadAll(r)
			platform.Check(e)
			events.ReplaceAgenda(svc.db, "BEA", "1900-01-01", "9999-12-31", events.ParseBEA(string(data)))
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

func (svc *Service) syncEarnings() {
	key := os.Getenv("FINNHUB_KEY")
	if key == "" || !svc.due("Finnhub Calendar", "US") {
		return
	}
	svc.job("Finnhub Calendar", "US", 12*time.Hour, func() {
		today := time.Now().In(market.NY)
		start := today.AddDate(0, 0, -30)
		var rows []events.Release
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
					if !market.Ticker.MatchString(e.Symbol) || e.Date < from || e.Date > to {
						continue
					}
					slot := map[string]string{"bmo": "장 전", "amc": "장 후", "dmh": "장중"}[e.Hour]
					if slot == "" {
						slot = "시각 미정"
					}
					rows = append(rows, events.Release{Day: e.Date, Symbol: e.Symbol, Title: "실적 발표", Slot: slot, Actual: e.EPSActual, Estimate: e.EPSEstimate})
				}
				return true
			})
		}
		events.ReplaceAgenda(svc.db, "Finnhub Calendar", start.Format(time.DateOnly), start.AddDate(0, 0, 119).Format(time.DateOnly), rows)
	})
}
