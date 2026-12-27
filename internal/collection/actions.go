package collection

import (
	"encoding/json"
	"fmt"
	"net/url"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform"
)

func (svc *Service) SaveActions(kind string, rows []json.RawMessage) {
	if len(rows) == 0 {
		return
	}
	b, e := json.Marshal(rows)
	platform.Check(e)
	svc.db.Run(`insert into actions select d->>'ticker',$1,coalesce(d->>'execution_date',d->>'ex_dividend_date')::date,d
 from jsonb_array_elements($2) d where d->>'ticker' in(select symbol from universe) or d->>'ticker'='SPY' on conflict do nothing`, kind, string(b))
}

func (svc *Service) actionBatch(key string) {
	now := time.Now().In(market.NY)
	month := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, market.NY)
	for i := 0; i < 24; i++ {
		start := month.AddDate(0, -i, 0).Format(time.DateOnly)
		end := month.AddDate(0, 1-i, 0).Format(time.DateOnly)
		for _, kind := range []string{"splits", "dividends"} {
			src := "Massive " + kind
			if !svc.due(src, start) {
				continue
			}
			ttl := 30 * 24 * time.Hour
			if i == 0 {
				ttl = 24 * time.Hour
			}
			svc.job(src, start, ttl, func() {
				col := "execution_date"
				if kind == "dividends" {
					col = "ex_dividend_date"
				}
				var data struct {
					Results []json.RawMessage
					Next    string `json:"next_url"`
				}
				address := fmt.Sprintf("https://api.massive.com/stocks/v1/%s?%s.gte=%s&%s.lt=%s&limit=5000", kind, col, start, col, end)
				for page := 0; page < 25; page++ {
					data.Next = ""
					data.Results = nil
					get(address, map[string]string{"Authorization": "Bearer " + key}, &data)
					svc.SaveActions(kind, data.Results)
					if data.Next == "" {
						return
					}
					next, e := url.Parse(data.Next)
					platform.Check(e)
					if next.Scheme != "https" || next.Host != "api.massive.com" || next.Path != "/stocks/v1/"+kind || next.User != nil {
						panic("unexpected page")
					}
					address = next.String()
					time.Sleep(13 * time.Second)
				}
				panic("partial month")
			})
			time.Sleep(13 * time.Second)
			return
		}
	}
}
