package main

import "testing"

func TestNews(t *testing.T) {
	for s, k := range map[string]string{"Bank Raises Apple Price Target to $230 from $200": "목표가 상향", "Bank Cuts NVDA PT to $80 from $90": "목표가 하향", "Bank raises rating": "뉴스", "Company Reports Quarterly Financial Results": "실적 기사"} {
		if classify(s) != k {
			t.Fatal(s)
		}
	}
}
