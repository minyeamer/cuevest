package main

import (
	"testing"
	"time"
)

func TestDays(t *testing.T) {
	for _, tt := range []struct {
		hour int
		date string
	}{{16, "2025-03-07"}, {21, "2025-03-10"}} {
		if days(time.Date(2025, 3, 10, tt.hour, 0, 0, 0, ny))[0] != tt.date {
			t.Fatal(tt)
		}
	}
}
