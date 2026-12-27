package app

import (
	"cuevest/internal/events"
	"encoding/json"
	"net/url"
	"strings"
	"testing"
	"time"
)

func (env *fixture) checkNewsSearch(t *testing.T, group string) {
	for _, term := range []string{"googl", "alPHAbet", "REPORTS", "구글 실적"} {
		path := "news?group=" + group + "&from=2025-03-10&to=2025-03-10&q=" + url.QueryEscape(term)
		if !strings.Contains(env.request(t, "GET", path, "", 200), "Google reports earnings") {
			t.Error(term)
		}
	}
	env.request(t, "GET", "news?from=2025-02-30", "", 400)
	env.request(t, "GET", "news?from=2025-03-10&to=2025-03-09", "", 400)
	for i := 0; i < 50; i++ {
		date := time.Date(2025, 3, 11, 3, i, 0, 0, time.UTC)
		events.Save(env.db, events.Event{Symbol: "GOOG", Kind: "뉴스", Title: "Google earnings " + date.String(), Stamp: &date}, "Finnhub", date.String())
	}
	before := ""
	ids := map[int64]bool{}
	for page := 0; page < 4; page++ {
		var batch struct {
			Items []struct{ ID int64 }
			Next  string
		}
		path := "news?from=2025-03-10&to=2025-03-10&q=earnings&before=" + url.QueryEscape(before)
		if err := json.Unmarshal([]byte(env.request(t, "GET", path, "", 200)), &batch); err != nil {
			t.Fatal(err)
		}
		for _, row := range batch.Items {
			if ids[row.ID] {
				t.Fatal("duplicate story")
			}
			ids[row.ID] = true
		}
		before = batch.Next
		if before == "" {
			break
		}
	}
	if len(ids) != 51 || before != "" {
		t.Fatal(len(ids), before)
	}
}
