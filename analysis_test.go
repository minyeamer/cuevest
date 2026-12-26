package main

import (
	"testing"
	"time"
)

func TestWindow(t *testing.T) {
	dates := []string{"2025-11-26", "2025-11-28", "2025-12-01", "2025-12-02"}
	for _, c := range []struct {
		hour int
		want Window
	}{
		{8, Window{dates[0], dates[1], dates[2], ""}},
		{11, Window{dates[0], dates[2], dates[3], dates[1]}},
		{14, Window{dates[1], dates[2], dates[3], ""}},
	} {
		if w := window(time.Date(2025, 11, 28, c.hour, 0, 0, 0, ny), 2, dates); w != c.want {
			t.Fatal(w)
		}
	}
}
func TestClosures(t *testing.T) {
	for _, s := range []string{"2025-01-09", "2025-04-18", "2025-11-27", "2026-07-03", "2026-06-19"} {
		d, e := time.ParseInLocation(time.DateOnly, s, ny)
		check(e)
		if tradingDay(d) {
			t.Fatal(s)
		}
	}
}
