package main

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func requestTest(t *testing.T, method, path, data string, code int) string {
	t.Helper()
	req := httptest.NewRequest(method, "http://localhost:5760/api/"+path, strings.NewReader(data))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Origin", "http://localhost:5760")
	w := httptest.NewRecorder()
	guard(mux).ServeHTTP(w, req)
	if w.Code != code {
		t.Fatalf("%s: %d", path, w.Code)
	}
	return w.Body.String()
}
func checkNotebook(t *testing.T) {
	id := strings.TrimSpace(requestTest(t, "POST", "notes", `{"symbol":"AAPL","title":"글","content":"**확인**"}`, 200))
	if id != `"1"` {
		t.Fatal(id)
	}
	edit := `{"id":1,"revision":1,"symbol":"AAPL","title":"글","content":"**분석**","publish":true}`
	requestTest(t, "POST", "notes", edit, 200)
	requestTest(t, "POST", "notes", edit, 400)
	if !strings.Contains(requestTest(t, "GET", "notes/1", "", 200), "**분석**") || strings.Contains(requestTest(t, "GET", "notes?s=AAPL", "", 200), `"published":null`) {
		t.Fatal("publish")
	}
	requestTest(t, "POST", "illustrations", `{"data":"YWJj"}`, 400)
	path := strings.TrimSpace(requestTest(t, "POST", "illustrations", `{"data":"R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="}`, 200))
	if !strings.HasPrefix(requestTest(t, "GET", strings.Trim(path, "\"")[5:], "", 200), "GIF") {
		t.Fatal("image")
	}
}

func checkAgenda(t *testing.T) {
	rows := parseBEA("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:Gross Domestic Pro\r\n duct\\, Q1\r\nDTSTART;VALUE=DATE-TIME:20250311T123000Z\r\nEND:VEVENT\r\nEND:VCALENDAR")
	if len(rows) != 1 || rows[0].Title != "Gross Domestic Product, Q1" || rows[0].Slot != "08:30" {
		t.Fatal(rows)
	}
	replaceAgenda("BEA", "2025-03-01", "2025-03-31", rows)
	replaceAgenda("Finnhub Calendar", "2025-03-01", "2025-03-31", []release{{Symbol: "TSM", Title: "earnings", Day: "2025-03-11"}, {Symbol: "XOM", Title: "other", Day: "2025-03-11"}})
	if !strings.Contains(requestTest(t, "GET", "agenda?month=2025-03&type=economy", "", 200), "Gross Domestic") {
		t.Fatal("missing release")
	}
	result := requestTest(t, "GET", "agenda?month=2025-03&s=AAPL", "", 200)
	if !strings.Contains(requestTest(t, "GET", "markers/AAPL", "", 200), "TSM") {
		t.Fatal("missing calendar marker")
	}
	if !strings.Contains(result, "TSM") || strings.Contains(result, "XOM") {
		t.Fatal("wrong scope")
	}
}

func TestEarningsWindow(t *testing.T) {
	n := 0
	collectWindow(0, 30, func(lo, hi int) bool {
		if hi-lo > 6 {
			return false
		}
		if lo != n {
			t.Fatal("gap or overlap", lo, n)
		}
		n = hi + 1
		return true
	})
	if n != 30 {
		t.Fatal(n)
	}
}

func checkLists(t *testing.T) {
	requestTest(t, "POST", "watchlists", `{"name":"그룹","symbols":["AAPL","AAPL"]}`, 200)
	requestTest(t, "POST", "watchlists", `{"name":"다른 그룹","symbols":["AAPL"]}`, 200)
	requestTest(t, "POST", "watchlists", `{"id":1,"revision":1,"name":"변경","symbols":["TSM"]}`, 200)
	requestTest(t, "POST", "watchlists", `{"id":1,"revision":1,"name":"충돌"}`, 400)
	requestTest(t, "POST", "watchlists", `{"id":1,"revision":2,"name":"실패","symbols":["INVALID_TICKER"]}`, 400)
	if scalar("select count(*) from watched where symbol='TSM'") != "1" {
		t.Fatal("lost watchlist")
	}
	requestTest(t, "POST", "watchlists", `{"id":1,"revision":2,"remove":true}`, 200)
	if !strings.Contains(requestTest(t, "GET", "watchlists", "", 200), "AAPL") {
		t.Fatal("lost second list")
	}
}

func checkJournal(t *testing.T) {
	buy := `"symbol":"AAPL","note":1,"bought":"2025-03-10T10:00","price":"100","qty":"2.5","reason":"setup"`
	post := func(s string, code int) { requestTest(t, "POST", "journal", "{"+s+"}", code) }
	post(buy, 200)
	if scalar("select count(*) from trade_review where rate is null and remaining='2.5'") != "1" {
		t.Fatal("open position")
	}
	post(strings.Replace(buy, "AAPL", "TSM", 1), 400)
	update := buy + `,"id":1,"revision":1,"sales":[`
	first := `{"sold":"2025-03-10T11:00","price":"120","qty":"1.5"}`
	post(update+strings.Replace(first, "11:00", "09:00", 1)+"]", 400)
	post(update+first+","+first+"]", 400)
	post(update+first+"]", 200)
	if scalar("select count(*) from trade_review where profit=30 and rate=20 and remaining::numeric=1") != "1" {
		t.Fatal("partial exit")
	}
	post(update+first+"]", 400)
	post(strings.Replace(update, `"revision":1`, `"revision":2`, 1)+first+`,{"sold":"2025-03-11T10:10","price":"90","qty":"1"}]`, 200)
	if scalar("select count(*) from trade_review where profit=20 and rate=8 and remaining::numeric=0") != "1" {
		t.Fatal("closed return")
	}
	if !strings.Contains(requestTest(t, "GET", "journal", "", 200), "setup") {
		t.Fatal("missing review")
	}
	// One share sold before averaging up, then a partial exit: cost 100+150.
	mixed := `"id":1,"revision":3,"symbol":"AAPL","note":1,"bought":"2025-03-10T10:00","price":"100","qty":"2","purchases":[{"bought":"2025-03-11T10:00","price":"200","qty":"1","reason":"add"}],"sales":[{"sold":"2025-03-10T11:00","price":"120","qty":"1"},{"sold":"2025-03-12T10:00","price":"180","qty":"1"}]`
	post(mixed, 200)
	markers := requestTest(t, "GET", "markers/AAPL", "", 200)
	if strings.Count(markers, `"buying":true`) != 2 || strings.Count(markers, `"buying":false`) != 2 || !strings.Contains(markers, `"note":1`) || !strings.Contains(markers, `"reason":"add"`) {
		t.Fatal("missing trade markers")
	}
	if strings.Contains(requestTest(t, "GET", "markers/TSM", "", 200), `"buying"`) {
		t.Fatal("wrong trade scope")
	}
	if scalar("select count(*) from trade_review where profit=50 and rate=20 and average=150 and remaining::numeric=1 and purchases->0->>'reason'='add'") != "1" {
		t.Fatal("moving average")
	}
	invalid := strings.Replace(mixed, `"revision":3`, `"revision":4`, 1)
	invalid = strings.Replace(invalid, `"qty":"2"`, `"qty":"0.5"`, 1)
	post(strings.Replace(invalid, `"price":"180","qty":"1"`, `"price":"180","qty":"0.5"`, 1), 400)
	if scalar("select count(*) from trade_review where profit=50 and revision=4") != "1" {
		t.Fatal("intermediate short sale was not rolled back")
	}
	post(`"id":1,"revision":4,"remove":true`, 200)
	if scalar("select count(*) from exits") != "0" || scalar("select count(*) from notes") != "1" {
		t.Fatal("cascade")
	}
}
