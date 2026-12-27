package web

import (
	"net/http/httptest"
	"strings"
	"testing"
)

func TestPagePaths(t *testing.T) {
	h := Handler()
	for _, path := range []string{"/", "/notes", "/journal", "/calendar?group=1", "/economy", "/news", "/portfolio", "/watchlists", "/settings/", "/api/missing", "/missing.js"} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if strings.Contains(path, "missing") {
			if w.Code != 404 {
				t.Errorf("%s: %d", path, w.Code)
			}
		} else if w.Code != 200 || !strings.Contains(w.Body.String(), `id="root"`) {
			t.Errorf("%s: missing application shell (%d)", path, w.Code)
		}
	}
}
