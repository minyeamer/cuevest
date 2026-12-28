package events

import (
	"encoding/json"
	"net/http"

	"cuevest/internal/market"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

// Fingerprint the inputs without rebuilding full charts, beta or ranked articles.
// Use effective events for edits, but raw Finnhub coverage for the chart.
const detailVersions = `
with issuer as materialized (
 select symbol,name,cik from stocks where symbol=$1 or cik=(select cik from stocks where symbol=$1 and cik<>'')
), rivals as materialized (
 select peer from peers where symbol=$1
), revisions as (
 select coalesce((select revision::text from screen_prices where symbol=$1),'empty') price,
 (select json_agg(i order by symbol)::text from issuer i) identity,
 (select json_agg(peer order by peer)::text from rivals) peers
), relevant as materialized (
 select id,md5(t::text) token,symbol in(select symbol from issuer) own,
 src='Finnhub' or kind='뉴스' news,kind like '실적%' or title like '실적 관련%' earnings
 from timeline t
 where symbol=any(array(select symbol from issuer union select peer from rivals))
 and (symbol in(select symbol from issuer) or kind like '실적%' or title like '실적 관련%')
), feed as (
 select string_agg(token,'' order by id) all_items,
 string_agg(token,'' order by id) filter(where own and news) articles,
 string_agg(token,'' order by id) filter(where not own and earnings) competitors
 from relevant
)
select json_build_object(
 'chart',price,
 'finance',md5(concat_ws('|',price,identity,
   (select revision from screen_prices where symbol='SPY'),
   (select row(cap,cap_source,cap_date) from quotes where symbol=$1),
   (select string_agg(md5(f::text),'' order by f::text) from facts f where cik=(select cik from issuer where symbol=$1)))),
 'actions',md5(coalesce((select json_agg(a order by day,kind,details)::text from actions a where symbol=$1),'')),
 'peers',md5(coalesce(peers,'')),
 'events',md5(concat(identity,all_items)),
 'news',md5(concat(identity,articles)),
 'competitors',md5(coalesce(competitors,'')),
 'markers',md5(json_build_array(
   (select json_agg(t) from (` + tradesSQL + `) t),
   (select json_agg(c) from (` + coverageSQL + `) c),
   (select json_agg(d) from (` + calendarDays + `) d)
 )::text)
) from revisions cross join feed`

func registerDetailVersions(router *httpapi.Router, db store.DB) {
	router.JSON("GET /api/detail/{s}/versions", func(r *http.Request) any {
		symbol := r.PathValue("s")
		if !market.Ticker.MatchString(symbol) {
			panic("invalid ticker")
		}
		return json.RawMessage(db.Scalar(detailVersions, symbol, "Finnhub Calendar", "1900-01-01", "9999-12-31"))
	})
}
