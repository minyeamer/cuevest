package httpapi

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestGuard(t *testing.T) {
	for _, c := range []struct {
		host, origin string
		want         int
	}{{"localhost:5760", "http://localhost:5760", 200}, {"localhost:5760", "https://external.example", 403}, {"external.example", "http://external.example", 403}} {
		req := httptest.NewRequest("POST", "http://"+c.host+"/api/events", nil)
		req.Header.Set("Origin", c.origin)
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		Guard(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })).ServeHTTP(w, req)
		if w.Code != c.want {
			t.Fatal(c)
		}
	}
}
