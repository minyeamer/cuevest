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
