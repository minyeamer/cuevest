package market

import (
	"testing"
	"time"

	"cuevest/internal/platform"
)

func TestClosures(t *testing.T) {
	for _, s := range []string{"2025-01-09", "2025-04-18", "2025-11-27", "2026-07-03", "2026-06-19"} {
		d, e := time.ParseInLocation(time.DateOnly, s, NY)
		platform.Check(e)
		if TradingDay(d) {
			t.Fatal(s)
		}
	}
}
