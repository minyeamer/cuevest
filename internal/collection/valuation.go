package collection

import (
	"encoding/json"
	"os"
	"strings"
	"time"

	"cuevest/internal/platform"
)

type profile struct {
	Ticker, Currency     string
	MarketCapitalization float64
}

func (p profile) usd(symbol string) float64 {
	if p.Currency != "USD" || p.MarketCapitalization <= 0 || strings.ReplaceAll(p.Ticker, "-", ".") != symbol {
		return 0
	}
	return p.MarketCapitalization * 1e6
}

func (svc *Service) valuation(symbol, key string) {
	var p profile
	get("https://finnhub.io/api/v1/stock/profile2?symbol="+symbol, map[string]string{"X-Finnhub-Token": key}, &p)
	value := p.usd(symbol)
	if value == 0 {
		panic("USD 시총 미제공")
	}
	svc.db.Run("insert into valuations(symbol,usd) values($1,$2) on conflict(symbol) do update set usd=excluded.usd,fetched=now(),provider='Finnhub'", symbol, value)
}

// Use the same serial queue and request interval as company news.
func (svc *Service) syncValuations() {
	key := os.Getenv("FINNHUB_KEY")
	if key == "" {
		return
	}
	var symbols []string
	platform.Check(json.Unmarshal([]byte(svc.db.Scalar(`select coalesce(json_agg(symbol),'[]') from (
 select q.symbol from quotes q left join jobs j on j.item=q.symbol and j.src='Finnhub Cap'
 where j.due is null or j.due<=now()
 order by (q.cap is null) desc,j.updated nulls first,q.cap desc nulls last,q.symbol limit 10
 ) a`)), &symbols))
	for _, s := range symbols {
		svc.job("Finnhub Cap", s, 24*time.Hour, func() { svc.valuation(s, key) })
		time.Sleep(1100 * time.Millisecond)
	}
}

// A foreign issuer's profile may contain its home listing, not the US ADR.
func (svc *Service) massiveValuation(key string) {
	var pending []struct{ Symbol, Cik string }
	platform.Check(json.Unmarshal(svc.db.List(`select q.symbol,q.cik from quotes q join jobs j on j.item=q.symbol and j.src='Finnhub Cap'
 left join jobs m on m.item=q.symbol and m.src='Massive Cap'
 where j.status like '미제공%' and (m.due is null or m.due<=now())
 order by (q.cap is null) desc,q.symbol limit 3`), &pending))
	for _, s := range pending {
		svc.job("Massive Cap", s.Symbol, 24*time.Hour, func() {
			var response struct {
				Results struct {
					Ticker, Cik string
					Currency    string  `json:"currency_name"`
					Cap         float64 `json:"market_cap"`
				}
			}
			get("https://api.massive.com/v3/reference/tickers/"+s.Symbol, map[string]string{"Authorization": "Bearer " + key}, &response)
			r := response.Results
			if r.Ticker != s.Symbol || !strings.EqualFold(r.Currency, "usd") || r.Cap <= 0 || (s.Cik != "" && r.Cik != "" && r.Cik != s.Cik) {
				panic("USD 시총 미제공")
			}
			svc.db.Run(`insert into valuations(symbol,usd,provider) values($1,$2,'Massive') on conflict(symbol) do update set usd=excluded.usd,provider=excluded.provider,fetched=now()`, s.Symbol, r.Cap)
		})
		time.Sleep(13 * time.Second)
	}
}

type fundamentals struct {
	Symbol string
	Metric map[string]any
}

func (f fundamentals) numbers(symbol string) []byte {
	values := map[string]float64{}
	if strings.ReplaceAll(f.Symbol, "-", ".") == symbol {
		for k, v := range f.Metric {
			if n, ok := v.(float64); ok {
				values[k] = n
			}
		}
	}
	if len(values) == 0 {
		panic("no facts")
	}
	data, err := json.Marshal(values)
	platform.Check(err)
	return data
}

// Share the serial Finnhub queue with news and market caps.
func (svc *Service) syncMetrics() {
	key := os.Getenv("FINNHUB_KEY")
	if key == "" {
		return
	}
	var pending []struct{ Symbol string }
	platform.Check(json.Unmarshal(svc.db.List(`select q.symbol from quotes q left join jobs j on j.src='Finnhub Metrics' and j.item=q.symbol
 where j.due is null or j.due<=now() order by j.updated nulls first,q.cap desc nulls last,q.symbol limit 10`), &pending))
	for _, s := range pending {
		svc.job("Finnhub Metrics", s.Symbol, 24*time.Hour, func() {
			var f fundamentals
			get("https://finnhub.io/api/v1/stock/metric?symbol="+s.Symbol+"&metric=all", map[string]string{"X-Finnhub-Token": key}, &f)
			svc.db.Run(`insert into screening_metrics(symbol,metrics) values($1,$2)
 on conflict(symbol) do update set metrics=excluded.metrics,fetched=now()`, s.Symbol, f.numbers(s.Symbol))
		})
		time.Sleep(1100 * time.Millisecond)
	}
}
