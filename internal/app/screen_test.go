package app

import (
	"encoding/json"
	"testing"
)

func (env *fixture) checkScreenSync(t *testing.T) {
	type stock struct {
		Symbol, Version string
		Price           string `json:"price_version"`
		History         string `json:"history_version"`
	}
	type patch struct {
		Ticker string
		Stock  *stock
	}
	known := map[string]string{}
	syncRows := func() []patch {
		t.Helper()
		payload, _ := json.Marshal(known)
		var changes []patch
		if err := json.Unmarshal([]byte(env.request(t, "POST", "screen/sync", string(payload), 200)), &changes); err != nil {
			t.Fatal(err)
		}
		for _, p := range changes {
			if p.Stock == nil {
				delete(known, p.Ticker)
			} else {
				if p.Stock.Symbol != p.Ticker || p.Stock.Version == "" {
					t.Fatal(p)
				}
				known[p.Ticker] = p.Stock.Version
			}
		}
		return changes
	}
	var initial stock
	for _, p := range syncRows() {
		if p.Ticker == "AAPL" {
			initial = *p.Stock
		}
	}
	if initial.Price == "" || len(syncRows()) != 0 {
		t.Fatal("missing quote or unstable version")
	}
	known["REMOVED"] = "old"
	if rows := syncRows(); len(rows) != 1 || rows[0].Stock != nil || rows[0].Ticker != "REMOVED" {
		t.Fatal(rows)
	}
	changed := func() stock {
		t.Helper()
		rows := syncRows()
		if len(rows) != 1 || rows[0].Ticker != "AAPL" {
			t.Fatal(rows)
		}
		return *rows[0].Stock
	}
	env.db.Run("update bars set v=v where symbol='AAPL'")
	if len(syncRows()) != 0 {
		t.Fatal("no-op invalidated chart")
	}
	env.db.Run("update bars set v=v+1 where symbol='AAPL' and day='2025-03-10' and src='Massive'")
	corrected := changed()
	if corrected.Price == initial.Price || corrected.History == initial.History {
		t.Fatal("missing historical correction")
	}
	env.db.Run(`insert into screening_metrics(symbol,metrics) values('AAPL','{"pe":12}')`)
	financial := changed()
	if financial.Price != corrected.Price || financial.History == corrected.History {
		t.Fatal("metric invalidation")
	}
	env.db.Run("update screening_metrics set fetched=now()-interval '8 days' where symbol='AAPL'")
	if changed().History != corrected.History {
		t.Fatal("expired metric retained")
	}
	var history []stock
	if err := json.Unmarshal([]byte(env.request(t, "GET", "screen/metrics?s=AAPL", "", 200)), &history); err != nil || len(history) != 1 || history[0].Symbol != "AAPL" {
		t.Fatal(err, history)
	}
}
