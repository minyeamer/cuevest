package market

import (
	"encoding/json"
	"net/http"

	"cuevest/internal/platform"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

func registerScreen(router *httpapi.Router, db store.DB) {
	router.JSON("GET /api/screen", func(*http.Request) any {
		return db.List("select * from quotes order by cap desc nulls last,symbol")
	})
	// Compare the effective quote (including expiring valuations) and each
	// history dependency. Missing symbols are tombstones in the same snapshot.
	router.JSON("POST /api/screen/sync", func(r *http.Request) any {
		var known map[string]string
		httpapi.Body(r, &known)
		if known == nil {
			panic("missing versions")
		}
		encoded, err := json.Marshal(known)
		platform.Check(err)
		return db.List(`with cached as (select key as symbol,value from jsonb_each_text($1::jsonb)),
        current_rows as materialized (
          select q.*, p.revision as price_version,
            md5(concat_ws(':','dated-v1',p.revision::text,m.metrics::text)) as history_version
          from quotes q
          left join screen_prices p using(symbol)
          left join screening_metrics m on m.symbol=q.symbol and m.fetched>now()-interval '7 days'
        ), versioned as (
          select item.*,md5(row_to_json(item)::text) as version from current_rows item
        )
        select coalesce(updated.symbol,k.symbol) as ticker,updated as stock
        from versioned updated full join cached k using(symbol)
        where updated.version is distinct from k.value`, string(encoded))
	})
	// Load histories only when the advanced screener is used. Keep one price source per symbol.
	router.JSON("GET /api/screen/metrics", func(r *http.Request) any {
		symbols := r.URL.Query()["s"]
		if len(symbols) > 600 {
			panic("limit")
		}
		return db.List(`select u.symbol, m.metrics, m.fetched, b.*
 from (select symbol from universe where $1::text[] is null or symbol=any($1)) u left join screening_metrics m on m.symbol=u.symbol and m.fetched>now()-interval '7 days'
 cross join lateral (
 select array_agg(day order by day desc) filter(where rn<=253) dates,
 max(day) as day, array_agg(c order by day desc) closes,
 array_agg(v order by day desc) filter(where rn<=253) volumes,
 max(o) filter(where rn=1) opening,
 array_agg(h order by day desc) filter(where rn<=253) highs,
 array_agg(l order by day desc) filter(where rn<=253) lows,
 case when min(day)<=latest-364 then max(h) filter(where day>latest-364) end high52,
 case when min(day)<=latest-364 then min(l) filter(where day>latest-364) end low52
 from (select *,max(day) over() latest,row_number() over(order by day desc) rn from
 (select day,o,h,l,c,v from prices where symbol=u.symbol order by day desc limit 504) history) p group by latest
 ) b`, symbols)
	})
	router.JSON("GET /api/chart", func(r *http.Request) any {
		symbols := r.URL.Query()["s"]
		if len(symbols) > 50 {
			panic("limit")
		}
		n := 90
		if r.URL.Query().Get("full") == "1" && len(symbols) == 1 {
			n = 100000
		}
		return db.List(`select a.symbol,p.* from unnest($1::text[]) a(symbol) cross join lateral(select day,o,h,l,c,v,avg(c) over(order by day rows 19 preceding) ma from prices where symbol=a.symbol order by day desc limit $2)p order by a.symbol,day`, symbols, n)
	})
}
