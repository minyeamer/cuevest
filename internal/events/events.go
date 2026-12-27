package events

import (
	"fmt"
	"net/http"
	"net/url"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

type Event struct {
	ID                        int64
	Symbol, Kind, Title, Link string
	Stamp                     *time.Time
}

func Save(db store.DB, e Event, src, ref string) {
	if e.Title == "" || e.Kind == "" || !market.Ticker.MatchString(e.Symbol) {
		panic("invalid event")
	}
	if e.Link != "" {
		u, err := url.Parse(e.Link)
		platform.Check(err)
		if (u.Scheme != "https" && u.Scheme != "http") || u.Hostname() == "" {
			panic("invalid link")
		}
	}
	if e.ID != 0 {
		db.Run(`insert into edits values($1,$2,$3,$4,$5,$6) on conflict(id) do update set symbol=excluded.symbol,kind=excluded.kind,title=excluded.title,stamp=excluded.stamp,link=excluded.link`, e.ID, e.Symbol, e.Kind, e.Title, e.Stamp, e.Link)
		return
	}
	db.Run(`insert into events(src,ref,symbol,kind,title,stamp,link) values($1,$2,$3,$4,$5,$6,$7) on conflict(src,ref,symbol) do nothing`, src, ref, e.Symbol, e.Kind, e.Title, e.Stamp, e.Link)
}

func registerEvents(router *httpapi.Router, db store.DB) {
	router.JSON("POST /api/events", func(r *http.Request) any {
		var e Event
		httpapi.Body(r, &e)
		Save(db, e, "직접 입력", fmt.Sprint(time.Now().UnixNano()))
		return true
	})
	router.JSON("GET /api/events/{s}", func(r *http.Request) any {
		filter := r.URL.Query().Get("type")
		return enrich(db.List(`with self as (
 select $1::text as symbol union
 select b.symbol from stocks a join stocks b using(cik) where a.symbol=$1 and a.cik<>''
 ), relevant as (
 select f.*,f.symbol not in(select symbol from self) competitor,
 (kind like '실적%' or title like '실적 관련%') earnings
 from event_feed f where f.symbol=any(array(select symbol from self union select peer from peers where symbol=$1))
 )
 select * from relevant where (not competitor or earnings) and
 case $2::text
 when 'earnings' then earnings and not competitor
 when 'peers' then competitor
 when 'sec' then kind='SEC' and not competitor
 when 'targets' then kind like '목표가%' or (src='Finnhub' and not edited and title ~* '(price target| PT ).*[$].*[$]')
 when 'manual' then edited or src='직접 입력'
 else true end
 order by stamp desc nulls first,id desc limit case when $2='targets' then null else 200 end`, r.PathValue("s"), filter), filter == "targets")
	})
}
