package collection

import (
	"encoding/json"
	"testing"
	"time"

	"cuevest/internal/market"
)

func TestDays(t *testing.T) {
	for _, tt := range []struct {
		hour int
		date string
	}{{16, "2025-03-07"}, {21, "2025-03-10"}} {
		if days(time.Date(2025, 3, 10, tt.hour, 0, 0, 0, market.NY))[0] != tt.date {
			t.Fatal(tt)
		}
	}
}

func TestGroupedBarTickerAndTimestamp(t *testing.T) {
	var bar Bar
	err := json.Unmarshal([]byte(`{"T":"SPY","t":1766707200000,"o":10,"h":12,"l":9,"c":11,"v":1234}`), &bar)
	if err != nil || bar.T != "SPY" || bar.C != 11 || bar.V != 1234 {
		t.Fatal(bar, err)
	}
}

func TestTickerMapping(t *testing.T) {
	m := tickerMap(map[string]issuer{"a": {Ticker: "BRK-B", CIK: 1}, "b": {Ticker: "DUP", CIK: 2}, "c": {Ticker: "DUP", CIK: 3}, "d": {Ticker: "DUP", CIK: 4}})
	if m["BRK.B"].CIK != 1 || m["DUP"].CIK != 0 {
		t.Fatal(m)
	}
}

func TestProfileUSD(t *testing.T) {
	p := profile{"BRK-B", "USD", 1500.5}
	if p.usd("BRK.B") != 1500500000 || p.usd("AAPL") != 0 {
		t.Fatal(p)
	}
	p.Currency = "EUR"
	if p.usd("BRK.B") != 0 {
		t.Fatal("wrong currency")
	}
}

func TestSessionGaps(t *testing.T) {
	if g := missing("A", "2025-01-08", "2025-01-10"); g.Count != 0 {
		t.Fatal(g)
	}
	if g := missing("A", "2025-07-03", "2025-07-09"); g.Count != 2 || g.First != "2025-07-07" || g.Last != "2025-07-08" {
		t.Fatal(g)
	}
}
