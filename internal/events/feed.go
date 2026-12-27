package events

import (
	"net/http"
	"slices"
	"strings"
	"time"

	"cuevest/internal/platform"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

type story struct {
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

func registerFeed(router *httpapi.Router, db store.DB) {
	router.JSON("GET /api/news", func(r *http.Request) any {
		q := r.URL.Query()
		owners, matchers := newsScope(db, q.Get("sector"), q.Get("group"))
		symbols := make([]string, 0, len(owners))
		for s := range owners {
			symbols = append(symbols, s)
		}
		rows, err := db.QueryContext(r.Context(), `select id,symbol,title,link,stamp,false from events e
 where src='Finnhub' and symbol=any($1) and stamp<coalesce(nullif($2,'')::timestamptz,'infinity')
 and not exists(select from edits x where x.id=e.id)
 union all
 select x.id,x.symbol,x.title,x.link,x.stamp,true from edits x join events e using(id)
 where e.src='Finnhub' and x.symbol=any($1) and x.stamp<coalesce(nullif($2,'')::timestamptz,'infinity')
 order by stamp desc,id desc`, symbols, q.Get("before"))
		platform.Check(err)
		defer rows.Close()
		items := []*story{}
		seen := map[string]*story{}
		var next string
		for rows.Next() {
			var a story
			platform.Check(rows.Scan(&a.ID, &a.Symbol, &a.Title, &a.Link, &a.Stamp, &a.Edited))
			// Finish all stories sharing the boundary timestamp before advancing.
			if len(items) >= 24 && a.Stamp.Before(items[len(items)-1].Stamp) {
				next = items[len(items)-1].Stamp.Format(time.RFC3339Nano)
				break
			}
			a.Symbol = owners[a.Symbol]
			a.Stars, a.Reason = matchers[a.Symbol].score(a.Title)
			switch q.Get("stars") {
			case "all":
			case "1":
				if a.Stars != 1 {
					continue
				}
			case "2":
				if a.Stars != 2 {
					continue
				}
			default:
				if a.Stars != 3 {
					continue
				}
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
		return map[string]any{"items": items, "next": next}
	})
}
