package events

import (
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

type story struct {
	Returns *changes  `json:"returns"`
	ID      int64     `json:"id"`
	Symbol  string    `json:"symbol"`
	Title   string    `json:"title"`
	Link    string    `json:"link"`
	Stamp   time.Time `json:"stamp"`
	Edited  bool      `json:"edited"`
	Stars   int       `json:"stars"`
	Reason  string    `json:"reason"`
	Related []string  `json:"related"`
}

// Scope before paging, including other share classes of a watched issuer.
func newsScope(db store.DB, sector, group string) (map[string]string, map[string]matcher) {
	if group == "" {
		group = "0"
	}
	rows, err := db.Query(`with eligible as (
 select distinct on (coalesce(nullif(cik,''),symbol)) symbol,cik from universe u
 where ($1='' or sector=$1 or ($1='-' and sector='')) and
 ($2::bigint=0 or exists(select from watched where list_id=$2 and symbol=u.symbol))
 order by coalesce(nullif(cik,''),symbol),symbol)
 select e.symbol,s.symbol,s.name from eligible e join stocks s on e.symbol=s.symbol or (e.cik<>'' and e.cik=s.cik)`, sector, group)
	platform.Check(err)
	defer rows.Close()
	owners := map[string]string{}
	names := map[string]map[string]string{}
	for rows.Next() {
		var base, s, n string
		platform.Check(rows.Scan(&base, &s, &n))
		owners[s] = base
		if names[base] == nil {
			names[base] = map[string]string{}
		}
		names[base][s] = n
	}
	platform.Check(rows.Err())
	matchers := map[string]matcher{}
	for s, n := range names {
		matchers[s] = newMatcher(n)
	}
	return owners, matchers
}

// Dates in the feed refer to the publication day in New York. Use calendar
// arithmetic so that the exclusive end also works on DST transition days.
func feedDates(from, to string) (start, end any) {
	if from != "" {
		v, err := time.ParseInLocation(time.DateOnly, from, market.NY)
		platform.Check(err)
		start = v
	}
	if to != "" {
		v, err := time.ParseInLocation(time.DateOnly, to, market.NY)
		platform.Check(err)
		if from != "" && from > to {
			panic("invalid date range")
		}
		end = v.AddDate(0, 0, 1)
	}
	return
}

const feedQuery = `with matching as materialized (
 select s.symbol from stocks s join stocks m on s.symbol=m.symbol or (s.cik<>'' and s.cik=m.cik)
 where $5<>'' and (strpos(lower(m.symbol),lower($5))>0 or strpos(lower(m.name),lower($5))>0)
), filtered as (
 select id,symbol,title,link,stamp,false edited from events e
 where src='Finnhub' and symbol=any($1)
 and not exists(select from edits x where x.id=e.id)
 union all
 select x.id,x.symbol,x.title,x.link,x.stamp,true from edits x join events e using(id)
 where e.src='Finnhub' and x.symbol=any($1)
)
select id,symbol,title,link,stamp,edited from filtered f
 where stamp>=coalesce($3::timestamptz,'-infinity')
 and stamp<least(coalesce(nullif($2,'')::timestamptz,'infinity'),coalesce($4::timestamptz,'infinity'))
 and ($5='' or symbol in (select symbol from matching)
 or strpos(lower(title),lower($5))>0
 or (not edited and title in (select title from headline_ko where strpos(lower(translation),lower($5))>0)))
 order by stamp desc,id desc`

type feedPage struct {
	Items   []*story `json:"items"`
	Next    string   `json:"next"`
	Version string   `json:"version"`
}

func registerFeed(router *httpapi.Router, db store.DB) {
	var ranks feedRanks
	router.JSON("GET /api/news", func(r *http.Request) any {
		q := r.URL.Query()
		start, end := feedDates(q.Get("from"), q.Get("to"))
		// Check the cheap validator before matching issuers or computing returns.
		version := db.Scalar(`select string_agg(token::text, '.' order by scope)
            from news_revision where scope='feed' or $1`, strings.TrimSpace(q.Get("q")) != "")
		known := q.Get("known")
		q.Del("known")
		if q.Get("refresh") != "1" && known == version {
			return map[string]any{"unchanged": true, "version": version}
		}
		limit, _ := strconv.Atoi(q.Get("take"))
		limit = max(24, min(limit, 480))
		q.Del("take")
		if prior := q.Get("version"); prior != "" && prior != version && q.Get("days") == "" {
			return map[string]any{"restart": true, "version": version}
		}
		owners, matchers := newsScope(db, q.Get("sector"), q.Get("group"))
		symbols := make([]string, 0, len(owners))
		for s := range owners {
			symbols = append(symbols, s)
		}
		if q.Get("days") != "" {
			return ranks.ranked(r.Context(), db, q, owners, matchers, symbols, start, end, version, limit)
		}
		// A server cursor bounds network traffic even when the selected star rating is rare.
		ctx := r.Context()
		tx, err := db.BeginTx(ctx, nil)
		platform.Check(err)
		defer tx.Rollback()
		_, err = tx.ExecContext(ctx, "declare news_page no scroll cursor for "+feedQuery, symbols, q.Get("before"), start, end, strings.TrimSpace(q.Get("q")))
		platform.Check(err)
		items := []*story{}
		seen := map[string]*story{}
		var next string
	scan:
		for {
			rows, err := tx.QueryContext(ctx, "fetch forward 256 from news_page")
			platform.Check(err)
			count := 0
			for rows.Next() {
				count++
				var a story
				platform.Check(rows.Scan(&a.ID, &a.Symbol, &a.Title, &a.Link, &a.Stamp, &a.Edited))
				// Finish all stories sharing the boundary timestamp before advancing.
				if len(items) >= limit && a.Stamp.Before(items[len(items)-1].Stamp) {
					next = items[len(items)-1].Stamp.Format(time.RFC3339Nano)
					rows.Close()
					break scan
				}
				a.Symbol = owners[a.Symbol]
				a.Stars, a.Reason = matchers[a.Symbol].score(a.Title)
				if !acceptRating(q.Get("stars"), a.Stars) {
					continue
				}
				key := a.Stamp.Format(time.RFC3339Nano) + strings.ToLower(strings.TrimSpace(a.Title))
				if !a.Edited {
					if prev := seen[key]; prev != nil {
						if a.Stars > prev.Stars {
							prev.Stars, prev.Symbol, prev.Reason = a.Stars, a.Symbol, a.Reason
						}
						if !slices.Contains(prev.Related, a.Symbol) {
							prev.Related = append(prev.Related, a.Symbol)
						}
						continue
					}
					seen[key] = &a
				}
				a.Related = []string{a.Symbol}
				items = append(items, &a)
			}
			platform.Check(rows.Err())
			if count < 256 {
				break
			}
		}
		platform.Check(tx.Rollback())
		attachChanges(ctx, db, items)
		return feedPage{items, next, version}
	})
}
