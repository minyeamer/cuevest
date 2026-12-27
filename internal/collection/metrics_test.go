package collection

import "testing"

func TestScreeningMetrics(t *testing.T) {
	f := fundamentals{"BRK-B", map[string]any{"pb": 2.5, "peTTM": nil, "epsTTM": 0.0, "date": "yesterday"}}
	if string(f.numbers("BRK.B")) != `{"epsTTM":0,"pb":2.5}` {
		t.Fatal("unexpected numeric fields")
	}
	defer func() {
		if recover() != "no facts" {
			t.Fatal("accepted mismatched ticker")
		}
	}()
	f.numbers("AAPL")
}
