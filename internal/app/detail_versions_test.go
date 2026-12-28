package app

import (
	"encoding/json"
	"slices"
	"testing"
)

func (env *fixture) checkDetailVersions(t *testing.T) {
	read := func() map[string]string {
		t.Helper()
		var v map[string]string
		if err := json.Unmarshal([]byte(env.request(t, "GET", "detail/AAPL/versions", "", 200)), &v); err != nil || len(v) != 8 {
			t.Fatal(err, v)
		}
		return v
	}
	prev := read()
	expect := func(changed ...string) {
		t.Helper()
		next := read()
		for key, v := range next {
			if v == "" || (v != prev[key]) != slices.Contains(changed, key) {
				t.Fatalf("unexpected revision for %s, expected changes %v", key, changed)
			}
		}
		prev = next
	}
	expect()
	env.db.Run("update bars set v=v+1 where symbol='AAPL' and day='2025-03-10' and src='Massive'")
	expect("finance", "chart")
	env.db.Run("insert into actions values('AAPL','test','2025-01-01','{}')")
	expect("actions")
	env.db.Run("insert into stocks(symbol,name) values('RIVAL','test')")
	env.db.Run("insert into overrides values('AAPL','RIVAL',true)")
	expect("peers")
	env.db.Run("insert into events(src,ref,symbol,kind,title,stamp,link) values('Finnhub','detail','RIVAL','뉴스','unrelated',now(),'')")
	expect()
	env.db.Run("insert into edits select id,symbol,'실적 발표','result',stamp,link from events where ref='detail'")
	expect("competitors", "events", "markers")
	env.db.Run("update edits set symbol='AAPL' where symbol='RIVAL'")
	expect("competitors", "events", "news", "markers")
}
