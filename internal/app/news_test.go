package app

import (
	"cuevest/internal/events"
	"encoding/json"
	"math"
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

func (env *fixture) checkNewsReturns(t *testing.T) {
	env.db.Run(`insert into bars(symbol,day,src,o,h,l,c,v)
 select s,day::date,'Alpaca',c,c,c,c,100 from (values
 ('GOOG','2025-03-10',100),('GOOG','2025-03-11',110),('GOOG','2025-03-13',115),
 ('GOOG','2025-03-17',90),('GOOG','2025-03-24',105),('GOOG','2025-04-07',125),
 ('TSM','2025-03-10',100),('TSM','2025-03-11',80)) as t(s,day,c)`)
	stamp := time.Date(2025, 3, 10, 22, 0, 0, 0, time.UTC)
	for _, s := range []string{"TSM", "GOOG", "NVDA"} {
		events.Save(env.db, events.Event{Symbol: s, Kind: "뉴스", Title: "Market reaction sample", Stamp: &stamp}, "Finnhub", "sample")
	}
	type row struct {
		Symbol  string
		Returns [5]*float64
		ID      int64
	}
	get := func(path string) ([]row, string) {
		var batch struct {
			Items []row
			Next  string
		}
		if err := json.Unmarshal([]byte(env.request(t, "GET", "news?stars=all&"+path, "", 200)), &batch); err != nil {
			t.Fatal(err)
		}
		return batch.Items, batch.Next
	}
	for order, first := range map[string]string{"down": "TSM", "abs": "TSM", "up": "GOOG"} {
		rows, _ := get("q=reaction&days=1&order=" + order)
		if len(rows) != 3 || rows[0].Symbol != first || rows[2].Returns[0] != nil {
			t.Fatal(order, rows)
		}
	}
	rows, _ := get("q=reaction&days=20&order=up")
	for i, want := range []float64{10, 15, -10, 5, 25} {
		if v := rows[0].Returns[i]; v == nil || math.Abs(*v-want) > 1e-6 {
			t.Fatalf("horizon %d: %v", i, v)
		}
	}
	latest, _ := get("q=Google+reports")
	if len(latest) != 1 || latest[0].Returns[0] == nil || math.Abs(*latest[0].Returns[0]-10) > 1e-6 {
		t.Fatal(latest)
	}
	unique, _ := get("days=1&order=abs&unique=1")
	seen := map[string]bool{}
	for _, row := range unique {
		if seen[row.Symbol] {
			t.Fatal("duplicate issuer")
		}
		seen[row.Symbol] = true
	}
	if !seen["GOOG"] || !seen["TSM"] {
		t.Fatal(unique)
	}
	first, next := get("days=1&order=up")
	second, _ := get("days=1&order=up&before=" + next)
	if len(first) != 24 || len(second) == 0 || next == "" {
		t.Fatal("missing second page")
	}
	for _, a := range first {
		for _, b := range second {
			if a.ID == b.ID {
				t.Fatal("duplicate ranking")
			}
		}
	}
	env.request(t, "GET", "news?days=7&order=up", "", 400)
}

func (env *fixture) checkNewsCache(t *testing.T) {
	const path = "news?stars=all&days=1&order=abs"
	type result struct {
		Next               string
		Version            string
		Unchanged, Restart bool
		Items              []json.RawMessage
	}
	get := func(extra string) result {
		var page result
		if err := json.Unmarshal([]byte(env.request(t, "GET", path+extra, "", 200)), &page); err != nil || page.Version == "" {
			t.Fatal(err, page.Version)
		}
		return page
	}
	if len(get("&take=48").Items) != 48 {
		t.Fatal("expected two batches")
	}
	initial := get("")
	known := "&known=" + initial.Version
	if got := get(known); !got.Unchanged || len(got.Items) > 0 {
		t.Fatal("expected cache hit")
	}
	if got := get(known + "&refresh=1"); got.Unchanged || len(got.Items) == 0 {
		t.Fatal("forced refresh skipped")
	}
	env.db.Run("update bars set c=c where symbol='GOOG'")
	if !get(known).Unchanged {
		t.Fatal("unchanged price invalidated cache")
	}
	env.db.Run("update bars set c=c+1,h=h+1 where symbol='GOOG' and day='2025-03-11'")
	if page := get("&before=" + initial.Next + "&version=" + initial.Version); page.Version != initial.Version || len(page.Items) == 0 {
		t.Fatal("lost in-flight ranking")
	}
	if get(known).Unchanged || !get("&before=1&version="+initial.Version).Restart {
		t.Fatal("price change not detected")
	}
	v := get("").Version
	env.db.Run("insert into events(src,ref,symbol,kind,title,stamp,link) values('Finnhub','validator','GOOG','뉴스','test',now(),'')")
	if get("&known=" + v).Unchanged {
		t.Fatal("new article not detected")
	}
}
