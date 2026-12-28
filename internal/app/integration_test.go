package app

import (
	"encoding/json"
	"math"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"cuevest/internal/collection"
	"cuevest/internal/events"
	"cuevest/internal/market"
	"cuevest/internal/platform"
	"cuevest/internal/platform/store"
)

type fixture struct {
	db      store.DB
	handler http.Handler
	jobs    *collection.Service
}

// Set only to an empty disposable database. No network requests are issued.
func TestIntegration(t *testing.T) {
	dsn := os.Getenv("CUEVEST_TEST_DATABASE")
	if dsn == "" {
		t.Skip("set CUEVEST_TEST_DATABASE to an empty PostgreSQL database")
	}
	db := store.Open(dsn)
	defer db.Close()
	if db.Scalar("select count(*) from information_schema.tables where table_schema='public'") != "0" {
		t.Fatal("requires empty test database")
	}
	handler, jobs := New(db)
	env := &fixture{db: db, handler: handler, jobs: jobs}
	env.checkNotebook(t)
	env.checkJournal(t)
	env.db.Run("insert into overrides values('AAPL','TSM',true)")
	env.db.Migrate()
	if env.db.Scalar("select count(*) from peers where symbol='AAPL' and peer='TSM'") != "1" {
		t.Fatal("lost override")
	}
	env.checkAgenda(t)
	env.checkLists(t)
	for _, d := range []string{"2025-03-10", "2025-03-11", "2025-03-11"} {
		o, c, so, sc := 99., 100., 99., 100.
		if d == "2025-03-11" {
			o, c, so, sc = 110, 120, 103/1.02, 103
		}
		env.jobs.SaveBars("Massive", []collection.Bar{{T: "AAPL", O: o, H: c, L: o, C: c, V: 1000}, {T: "SPY", O: so, H: sc, L: so, C: sc, V: 1000}}, d)
	}
	env.jobs.SaveBars("Massive Raw", []collection.Bar{{T: "AAPL", O: 198, H: 200, L: 198, C: 200, V: 500}}, "2025-03-10")
	env.jobs.SaveActions("splits", []json.RawMessage{json.RawMessage(`{"ticker":"AAPL","execution_date":"2025-03-11","split_from":1,"split_to":2}`)})
	if env.db.Scalar("select count(*) from actions") != "1" {
		t.Fatal("missing split")
	}
	if env.db.Scalar("select count(*) from prices") != "4" {
		t.Fatal("duplicate bars")
	}
	env.db.Run("insert into valuations(symbol,usd) values('GOOG',1000000)")
	if env.db.Scalar("select count(*) from quotes where symbol in ('GOOG','GOOGL') and cap=1000000") != "2" {
		t.Fatal("class valuation missing")
	}
	if env.db.Scalar("select count(*) from quotes where symbol='TSM' and cap is null") != "1" {
		t.Fatal("unsafe ADR valuation")
	}
	stamp := time.Date(2025, 3, 10, 17, 0, 0, 0, market.NY)
	entry := events.Event{Symbol: "AAPL", Kind: "실적 발표", Title: "initial", Link: "https://example.org/event", Stamp: &stamp}
	events.Save(env.db, entry, "직접 입력", "test")
	copy := entry
	copy.Link += "?utm_source=test&fbclid=extra"
	events.Save(env.db, copy, "Finnhub", "test")
	if env.db.Scalar("select article_key('https://example.org/?id=2&utm_source=test#s')") != "https://example.org/?id=2#s" {
		t.Fatal("lost article identifier")
	}
	entry.ID = 1
	entry.Title = "edited"
	events.Save(env.db, entry, "", "")
	if env.db.Scalar("select title from event_feed where copies=2") != "edited" {
		t.Fatal("event merge")
	}

	events.Save(env.db, events.Event{Symbol: "AAPL", Kind: "뉴스", Title: "Broker Raises Price Target to $123", Stamp: &stamp}, "Finnhub", "test-target")
	events.Save(env.db, events.Event{Symbol: "TSM", Kind: "실적 발표", Title: "Results", Stamp: &stamp}, "직접 입력", "test-peer")
	env.db.Run(`insert into events(src,ref,symbol,kind,title,stamp,link) select 'Finnhub',i::text,'AAPL','뉴스','headline',now(),'' from generate_series(1,205) i`)
	for _, path := range []string{"/api/events/AAPL?type=peers", "/api/events/AAPL?type=targets", "/api/events/AAPL?type=earnings", "/api/screen", "/api/chart?s=AAPL", "/api/events/AAPL", "/api/finance/AAPL", "/api/analysis/AAPL/1?n=1", "/api/status", "/api/gaps"} {
		req := httptest.NewRequest("GET", "http://localhost:5760"+path, nil)
		w := httptest.NewRecorder()
		env.handler.ServeHTTP(w, req)
		if w.Code != 200 || !json.Valid(w.Body.Bytes()) {
			t.Fatal(path, w.Code, w.Body.String())
		}
		if expected, ok := map[string]string{"/api/events/AAPL?type=peers": "Results", "/api/events/AAPL?type=targets": "Broker Raises Price Target to $123", "/api/events/AAPL?type=earnings": "edited"}[path]; ok {
			var rows []events.Event
			platform.Check(json.Unmarshal(w.Body.Bytes(), &rows))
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
			platform.Check(json.Unmarshal(w.Body.Bytes(), &payload))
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
	env.checkDaily(t)
	env.checkPortfolio(t)
	for _, symbol := range []string{"GOOG", "GOOGL"} {
		events.Save(db, events.Event{Symbol: symbol, Kind: "뉴스", Title: "Google reports earnings", Stamp: &stamp}, "Finnhub", "earn")
	}
	events.Save(db, events.Event{Symbol: "GOOG", Kind: "뉴스", Title: "Tesla reports earnings", Stamp: &stamp}, "Finnhub", "other")
	var highlights []struct {
		Symbol string
		Stars  int
	}
	platform.Check(json.Unmarshal([]byte(env.request(t, "GET", "events/GOOGL?type=highlights", "", 200)), &highlights))
	if len(highlights) != 1 || highlights[0].Symbol != "GOOGL" || highlights[0].Stars != 3 {
		t.Fatal(highlights)
	}
	env.request(t, "POST", "events/translate", `{"id":1}`, 400)
	db.Run("insert into watchlists(name) values('feed')")
	db.Run("insert into watched select id,'GOOGL' from watchlists where name='feed'")
	group := db.Scalar("select id from watchlists where name='feed'")
	feed := env.request(t, "GET", "news?group="+group, "", 200)
	if strings.Count(feed, "Google reports earnings") != 1 || !strings.Contains(feed, "GOOGL") || strings.Contains(feed, "Tesla") {
		t.Fatal(feed)
	}
	if !strings.Contains(env.request(t, "GET", "news?group="+group+"&stars=1", "", 200), "Tesla") {
		t.Fatal("rating filter")
	}
	if strings.Contains(env.request(t, "GET", "news?sector=Energy", "", 200), "Google reports earnings") {
		t.Fatal("sector filter")
	}
	db.Run("insert into headline_ko values('Google reports earnings','구글 실적 발표')")
	id := db.Scalar("select min(id) from events where title='Google reports earnings'")
	if !strings.Contains(env.request(t, "POST", "events/translate", `{"id":`+id+`}`, 200), "구글 실적 발표") {
		t.Fatal("cache")
	}
	env.checkNewsSearch(t, group)
	env.checkNewsReturns(t)
	env.checkNewsCache(t)
	env.checkScreenSync(t)
	env.checkDetailVersions(t)
	env.checkPortfolioSync(t)
}
