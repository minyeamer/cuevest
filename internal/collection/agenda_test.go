package collection

import (
	"testing"
)

func TestEarningsWindow(t *testing.T) {
	n := 0
	collectWindow(0, 30, func(lo, hi int) bool {
		if hi-lo > 6 {
			return false
		}
		if lo != n {
			t.Fatal("gap or overlap", lo, n)
		}
		n = hi + 1
		return true
	})
	if n != 30 {
		t.Fatal(n)
	}
}
