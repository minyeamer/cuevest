package events

import (
	"testing"
)

func TestNews(t *testing.T) {
	for s, k := range map[string]string{"Bank Raises Apple Price Target to $230 from $200": "목표가 상향", "Bank Cuts NVDA PT to $80 from $90": "목표가 하향", "Bank raises rating": "뉴스", "Company Reports Quarterly Financial Results": "실적 기사"} {
		if Classify(s) != k {
			t.Fatal(s)
		}
	}
}

func TestPriceTargetPairs(t *testing.T) {
	for title, want := range map[string]priceChange{
		"Bank Raises Apple Price Target to $1,230.50 from $900":                                       {"Bank", 900, 1230.5},
		"Acme price target lowered to $94 from $102 at Example Capital":                               {"Example Capital", 102, 94},
		"Shares rise after B. Riley Securities raised its price target on the stock from $16 to $22.": {"B. Riley Securities", 16, 22},
	} {
		if got := pair(title); got == nil || *got != want {
			t.Errorf("%s: %v", title, got)
		}
	}
	for _, title := range []string{"Bank cuts rating", "Bank raises PT to $100", "Bank raises PT to $100 from $100", "Bank cuts PT to $1 from $2M"} {
		if pair(title) != nil {
			t.Error(title)
		}
	}
}
