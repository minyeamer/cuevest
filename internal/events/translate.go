package events

import (
	"encoding/json"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"cuevest/internal/platform"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

func translatedText(r io.Reader) string {
	var result []json.RawMessage
	if err := json.NewDecoder(io.LimitReader(r, 1<<18)).Decode(&result); err != nil || len(result) == 0 {
		return ""
	}
	var parts [][]json.RawMessage
	if json.Unmarshal(result[0], &parts) != nil {
		return ""
	}
	var b strings.Builder
	for _, p := range parts {
		var text string
		if len(p) == 0 || json.Unmarshal(p[0], &text) != nil {
			return ""
		}
		b.WriteString(text)
	}
	return strings.TrimSpace(b.String())
}

func registerTranslation(router *httpapi.Router, db store.DB) {
	client := &http.Client{Timeout: 8 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	router.JSON("POST /api/events/translate", func(r *http.Request) any {
		var body struct{ ID int64 }
		httpapi.Body(r, &body)
		// Resolve the original headline locally. Never forward user edits or arbitrary input.
		title := db.Scalar("select title from timeline where id=$1 and src='Finnhub' and not edited and length(title) between 1 and 700", body.ID)
		if cached := db.Scalar("select coalesce((select translation from headline_ko where title=$1),'')", title); cached != "" {
			return cached
		}
		req, err := http.NewRequestWithContext(r.Context(), "GET", "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ko&dt=t&q="+url.QueryEscape(title), nil)
		platform.Check(err)
		res, err := client.Do(req)
		platform.Check(err)
		defer res.Body.Close()
		if res.StatusCode != http.StatusOK {
			panic("translation unavailable")
		}
		text := translatedText(res.Body)
		if text == "" {
			panic("empty translation")
		}
		db.Run("insert into headline_ko values($1,$2) on conflict do nothing", title, text)
		return text
	})
}
