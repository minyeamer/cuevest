package main

import "net/http"

func init() {
	api("GET /api/screen", func(*http.Request) any {
		return list("select * from quotes order by cap desc nulls last,symbol")
	})
	api("GET /api/chart", func(r *http.Request) any {
		symbols := r.URL.Query()["s"]
		if len(symbols) > 50 {
			panic("limit")
		}
		n := 90
		if r.URL.Query().Get("full") == "1" && len(symbols) == 1 {
			n = 100000
		}
		return list(`select a.symbol,p.* from unnest($1::text[]) a(symbol) cross join lateral(select day,o,h,l,c,v,avg(c) over(order by day rows 19 preceding) ma from prices where symbol=a.symbol order by day desc limit $2)p order by a.symbol,day`, symbols, n)
	})
}
