package main

import (
	"database/sql"
	"encoding/json"
	"math"
	"net/http/httptest"
	"os"
	"testing"
	"time"
)

// Set only to an empty disposable database. No network requests are issued.
func TestIntegration(t *testing.T) {
	dsn := os.Getenv("CUEVEST_TEST_DATABASE")
	if dsn == "" {
		t.Skip("set CUEVEST_TEST_DATABASE to an empty PostgreSQL database")
	}
	var err error
	db, err = sql.Open("pgx", dsn)
	check(err)
	defer db.Close()
	if scalar("select count(*) from information_schema.tables where table_schema='public'") != "0" {
		t.Fatal("requires empty test database")
	}
	migrate()
	for _, fn := range starters {
		fn()
	}
	checkNotebook(t)
	checkJournal(t)
	exec("insert into overrides values('AAPL','TSM',true)")
	migrate()
	if scalar("select count(*) from peers where symbol='AAPL' and peer='TSM'") != "1" {
		t.Fatal("lost override")
	}
	checkAgenda(t)
	checkLists(t)
	for _, d := range []string{"2025-03-10", "2025-03-11", "2025-03-11"} {
		o, c, so, sc := 99., 100., 99., 100.
		if d == "2025-03-11" {
			o, c, so, sc = 110, 120, 103/1.02, 103
		}
		saveBars("Massive", []Bar{{"AAPL", o, c, o, c, 1000}, {"SPY", so, sc, so, sc, 1000}}, d)
	}
	saveBars("Massive Raw", []Bar{{"AAPL", 198, 200, 198, 200, 500}}, "2025-03-10")
	saveActions("splits", []json.RawMessage{json.RawMessage(`{"ticker":"AAPL","execution_date":"2025-03-11","split_from":1,"split_to":2}`)})
	if scalar("select count(*) from actions") != "1" {
		t.Fatal("missing split")
	}
	if scalar("select count(*) from prices") != "4" {
		t.Fatal("duplicate bars")
	}
	exec("insert into valuations(symbol,usd) values('GOOG',1000000)")
	if scalar("select count(*) from quotes where symbol in ('GOOG','GOOGL') and cap=1000000") != "2" {
		t.Fatal("class valuation missing")
	}
	if scalar("select count(*) from quotes where symbol='TSM' and cap is null") != "1" {
		t.Fatal("unsafe ADR valuation")
	}
	stamp := time.Date(2025, 3, 10, 17, 0, 0, 0, ny)
	entry := Event{0, "AAPL", "실적 발표", "initial", "https://example.org/event", &stamp}
	event(entry, "직접 입력", "test")
	copy := entry
	copy.Link += "?utm_source=test&fbclid=extra"
	event(copy, "Finnhub", "test")
	if scalar("select article_key('https://example.org/?id=2&utm_source=test#s')") != "https://example.org/?id=2#s" {
		t.Fatal("lost article identifier")
	}
	entry.ID = 1
	entry.Title = "edited"
	event(entry, "", "")
	if scalar("select title from event_feed where copies=2") != "edited" {
		t.Fatal("event merge")
	}

	event(Event{Symbol: "AAPL", Kind: "뉴스", Title: "Broker Raises Price Target to $123", Stamp: &stamp}, "Finnhub", "test-target")
	event(Event{Symbol: "TSM", Kind: "실적 발표", Title: "Results", Stamp: &stamp}, "직접 입력", "test-peer")
	exec(`insert into events(src,ref,symbol,kind,title,stamp,link) select 'Finnhub',i::text,'AAPL','뉴스','headline',now(),'' from generate_series(1,205) i`)
	for _, path := range []string{"/api/events/AAPL?type=peers", "/api/events/AAPL?type=targets", "/api/events/AAPL?type=earnings", "/api/screen", "/api/chart?s=AAPL", "/api/events/AAPL", "/api/finance/AAPL", "/api/analysis/AAPL/1?n=1", "/api/status", "/api/gaps"} {
		req := httptest.NewRequest("GET", "http://localhost:5760"+path, nil)
		w := httptest.NewRecorder()
		guard(mux).ServeHTTP(w, req)
		if w.Code != 200 || !json.Valid(w.Body.Bytes()) {
			t.Fatal(path, w.Code, w.Body.String())
		}
		if expected, ok := map[string]string{"/api/events/AAPL?type=peers": "Results", "/api/events/AAPL?type=targets": "Broker Raises Price Target to $123", "/api/events/AAPL?type=earnings": "edited"}[path]; ok {
			var rows []Event
			check(json.Unmarshal(w.Body.Bytes(), &rows))
			if len(rows) != 1 || rows[0].Title != expected {
				t.Fatalf("%s: got %d events", path, len(rows))
			}
		}
		if path == "/api/analysis/AAPL/1?n=1" {
			var payload struct {
				Rows []struct {
					Label                    string
					R1, R2, Excess1, Excess2 float64
				}
			}
			check(json.Unmarshal(w.Body.Bytes(), &payload))
			want := map[string][2]float64{"종목": {20, 9.090909}, "시장 · SPY": {17, 7.090909}}
			for _, r := range payload.Rows {
				v, ok := want[r.Label]
				if !ok {
					continue
				}
				x, y := r.R1, r.R2
				if r.Label != "종목" {
					x, y = r.Excess1, r.Excess2
				}
				if math.Abs(x-v[0]) > 0.00001 || math.Abs(y-v[1]) > 0.00001 {
					t.Fatal(r)
				}
				delete(want, r.Label)
			}
			if len(want) != 0 {
				t.Fatal(want)
			}
		}
	}
	checkDaily(t)
	checkPortfolio(t)
}
