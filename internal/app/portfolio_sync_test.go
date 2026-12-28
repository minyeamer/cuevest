package app

import (
	"encoding/json"
	"net/url"
	"slices"
	"testing"
)

func (env *fixture) checkPortfolioSync(t *testing.T) {
	query := url.Values{"sync": {"1"}, "bucket": {"month"}}
	check := func(keys ...string) {
		t.Helper()
		var patch map[string]json.RawMessage
		if err := json.Unmarshal([]byte(env.request(t, "GET", "portfolio?"+query.Encode(), "", 200)), &patch); err != nil {
			t.Fatal(err)
		}
		var versions map[string]string
		if err := json.Unmarshal(patch["versions"], &versions); err != nil || len(versions) != 6 || patch["today"] == nil {
			t.Fatal("invalid versions", err)
		}
		for key, v := range versions {
			if v == "" || (patch[key] != nil) != slices.Contains(keys, key) {
				t.Fatalf("unexpected %s update, expected %v", key, keys)
			}
			query.Set(key, v)
		}
	}
	check("cash", "rates", "stats", "positions", "history", "symbols")
	check()
	query.Set("s", "MSFT")
	check("stats")
	env.db.Run("insert into usd_krw values ('2025-03-15',1450)")
	check("rates")
	env.db.Run("update bars set v=v+1 where symbol='AAPL' and day='2025-03-10'")
	check("positions", "history")
	env.db.Run("insert into bars values('NVO','2025-03-10','Alpaca',10,10,10,10,10)")
	check()
	env.db.Run("insert into benchmark_closes values('SP500','2025-03-15',5800)")
	check("history")
	env.db.Run("insert into cash_entries(day,kind,amount) values('2025-03-11','deposit',10)")
	check("history", "cash")
	env.db.Run("update journal set price=price+1 where id=101")
	check("positions", "history", "cash", "stats")
	check()
}
