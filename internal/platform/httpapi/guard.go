package httpapi

import (
	"net/http"
)

func Guard(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if (r.Host != "localhost:5760" && r.Host != "127.0.0.1:5760") || (r.Method != "GET" && (r.Method != "POST" || r.Header.Get("Origin") != "http://"+r.Host || r.Header.Get("Content-Type") != "application/json")) {
			http.Error(w, "forbidden", 403)
			return
		}
		w.Header().Set("Content-Security-Policy", "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		limit := int64(65536)
		if r.URL.Path == "/api/illustrations" {
			limit = 7 << 20
		}
		if r.URL.Path == "/api/notes" {
			limit = 1 << 20
		}
		r.Body = http.MaxBytesReader(w, r.Body, limit)
		next.ServeHTTP(w, r)
	})
}
