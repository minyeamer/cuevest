package main

import (
	"fmt"
	"os"
	"strings"
	"time"
)

type issuer struct {
	Ticker string
	CIK    int `json:"cik_str"`
	Title  string
}

// Do not guess an issuer when a ticker is ambiguous or absent.
func tickerMap(rows map[string]issuer) map[string]issuer {
	m := map[string]issuer{}
	for _, r := range rows {
		if r.CIK <= 0 {
			continue
		}
		key := strings.ReplaceAll(r.Ticker, "-", ".")
		if old, found := m[key]; found && old.CIK != r.CIK {
			m[key] = issuer{}
			continue
		}
		m[key] = r
	}
	return m
}
func syncIdentifiers() {
	agent := os.Getenv("SEC_AGENT")
	if agent == "" || !due("SEC", "Ticker map") {
		return
	}
	job("SEC", "Ticker map", 24*time.Hour, func() {
		var rows map[string]issuer
		get("https://www.sec.gov/files/company_tickers.json", map[string]string{"User-Agent": agent}, &rows)
		mapping := tickerMap(rows)
		if len(mapping) < 1000 {
			panic("incomplete ticker map")
		}
		symbols, err := db.Query("select symbol from universe where cik=''")
		check(err)
		defer symbols.Close()
		for symbols.Next() {
			var symbol string
			check(symbols.Scan(&symbol))
			r := mapping[symbol]
			if r.CIK == 0 {
				continue
			}
			exec(`with changed as (
    update stocks set cik=$2,name=case when name=symbol and $3<>'' then $3 else name end
    where symbol=$1 and cik='' returning symbol,cik)
   insert into aliases(symbol,cik) select symbol,cik from changed`, symbol, fmt.Sprintf("%010d", r.CIK), r.Title)
		}
		check(symbols.Err())
	})
}
