package market

import (
	"time"
	_ "time/tzdata"
)

var NY, _ = time.LoadLocation("America/New_York")

// Gregorian Easter date, used to identify Good Friday.
func easter(y int) time.Time {
	a, b, c := y%19, y/100, y%100
	d, e := b/4, b%4
	f := (b + 8) / 25
	g := (b - f + 1) / 3
	h := (19*a + b - d - g + 15) % 30
	i, k := c/4, c%4
	l := (32 + 2*e + 2*i - h - k) % 7
	m := (a + 11*h + 22*l) / 451
	v := h + l - 7*m + 114
	return time.Date(y, time.Month(v/31), v%31+1, 0, 0, 0, 0, NY)
}

func TradingDay(t time.Time) bool {
	t = t.In(NY)
	y, m, d := t.Date()
	w := t.Weekday()
	if w == time.Saturday || w == time.Sunday {
		return false
	}
	date := t.Format(time.DateOnly)
	switch date {
	case "2001-09-11", "2001-09-12", "2001-09-13", "2001-09-14", "2004-06-11", "2007-01-02", "2012-10-29", "2012-10-30", "2018-12-05", "2025-01-09":
		return false
	}
	if w == time.Monday {
		if m == 1 && (d == 2 || y >= 1998 && d >= 15 && d <= 21) || m == 2 && d >= 15 && d <= 21 || m == 5 && d >= 25 || m == 9 && d <= 7 {
			return false
		}
	}
	if m == 1 && d == 1 || m == 11 && w == time.Thursday && d >= 22 && d <= 28 {
		return false
	}
	observed := func(month time.Month, n int) bool {
		return m == month && (d == n || w == time.Friday && d == n-1 || w == time.Monday && d == n+1)
	}
	if observed(7, 4) || observed(12, 25) || y >= 2022 && observed(6, 19) {
		return false
	}
	return date != easter(y).AddDate(0, 0, -2).Format(time.DateOnly)
}

func Sessions(stamp time.Time, n int) []string {
	var out []string
	end := time.Now().In(NY).Format(time.DateOnly)
	for d := stamp.In(NY).AddDate(0, 0, -8); d.Format(time.DateOnly) <= end && len(out) < n+10; d = d.AddDate(0, 0, 1) {
		if TradingDay(d) {
			out = append(out, d.Format(time.DateOnly))
		}
	}
	return out
}
