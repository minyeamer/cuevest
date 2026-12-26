package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"time"
)

func saveActions(kind string, rows []json.RawMessage) {
	if len(rows) == 0 {
		return
	}
	b, e := json.Marshal(rows)
	check(e)
	exec(`insert into actions select d->>'ticker',$1,coalesce(d->>'execution_date',d->>'ex_dividend_date')::date,d
 from jsonb_array_elements($2) d where d->>'ticker' in(select symbol from universe) or d->>'ticker'='SPY' on conflict do nothing`, kind, string(b))
}
func actionBatch(key string) {
	now := time.Now().In(ny)
	month := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, ny)
	for i := 0; i < 24; i++ {
		start := month.AddDate(0, -i, 0).Format(time.DateOnly)
		end := month.AddDate(0, 1-i, 0).Format(time.DateOnly)
		for _, kind := range []string{"splits", "dividends"} {
			src := "Massive " + kind
			if !due(src, start) {
				continue
			}
			ttl := 30 * 24 * time.Hour
			if i == 0 {
				ttl = 24 * time.Hour
			}
			job(src, start, ttl, func() {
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
					saveActions(kind, data.Results)
					if data.Next == "" {
						return
					}
					next, e := url.Parse(data.Next)
					check(e)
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
func init() {
	api("GET /api/actions/{s}", func(r *http.Request) any {
		return list("select day,kind,details from actions where symbol=$1 order by day desc", r.PathValue("s"))
	})
}
