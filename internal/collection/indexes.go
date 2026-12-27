package collection

import (
	"io"
	"time"

	"cuevest/internal/market"
)

var urls = map[string]string{"SP500": "https://en.wikipedia.org/wiki/List_of_S%26P_500_companies", "NDX": "https://stockanalysis.com/list/nasdaq-100-stocks/", "DJIA": "https://stockanalysis.com/list/dow-jones-stocks/"}

func (svc *Service) syncIndexes() {
	for k, u := range urls {
		if svc.due("Index", k) {
			svc.job("Index", k, 24*time.Hour, func() { fetch(u, nil, func(r io.Reader) { market.ApplyIndex(svc.db, k, market.ParseIndex(k, r)) }) })
		}
	}
}
