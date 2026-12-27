// Package web serves the files built by npm run build.
package web

import (
	"embed"
	"io/fs"
	"net/http"
	"strings"
)

//go:embed static
var files embed.FS

func Handler() http.Handler {
	static, err := fs.Sub(files, "static")
	if err != nil {
		panic(err)
	}
	assets := http.FileServerFS(static)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch strings.TrimSuffix(r.URL.Path, "/") {
		case "/news", "/portfolio", "/notes", "/journal", "/calendar", "/economy", "/watchlists", "/settings":
			r = r.Clone(r.Context())
			r.URL.Path = "/"
		}
		assets.ServeHTTP(w, r)
	})
}
