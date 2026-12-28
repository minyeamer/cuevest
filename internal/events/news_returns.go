package events

import (
	"cmp"
	"context"
	"math"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform"
	"cuevest/internal/platform/store"
)

var horizons = [...]int{1, 3, 5, 10, 20}

type changes [5]*float64
type priceDay struct{ symbol, day string }
type newsWindow struct {
	before string
	ends   [5]string
}

// Within each NY session, all releases in the same phase share a window.
func returnWindow(stamp time.Time, cache map[string]newsWindow) newsWindow {
	local := stamp.In(market.NY)
	day := local.Format(time.DateOnly)
	open, closeTime := sessionTimes(day)
	phase := "pre"
	if !stamp.Before(closeTime) {
		phase = "post"
	} else if !stamp.Before(open) {
		phase = "during"
	}
	key := day + phase
	if w, ok := cache[key]; ok {
		return w
	}
	days := market.Sessions(stamp, 20)
	var w newsWindow
	for i, n := range horizons {
		bounds := window(stamp, n, days)
		w.before = bounds.Before
		w.ends[i] = bounds.End
	}
	cache[key] = w
	return w
}

type movement struct {
	ID      int64
	Symbol  string
	Stamp   time.Time
	Returns *changes
}

// Read the necessary date range once, never one SQL request per card or horizon.
func loadChanges(ctx context.Context, db store.DB, entries []movement) {
	if len(entries) == 0 {
		return
	}
	cache := map[string]newsWindow{}
	scope := map[string]bool{}
	var symbols []string
	from, to := "9999-12-31", ""
	for _, e := range entries {
		if !scope[e.Symbol] {
			scope[e.Symbol] = true
			symbols = append(symbols, e.Symbol)
		}
		w := returnWindow(e.Stamp, cache)
		if w.before != "" {
			from = min(from, w.before)
		}
		for _, d := range w.ends {
			to = max(to, d)
		}
	}
	prices := map[priceDay]float64{}
	if from <= to {
		rows, err := db.QueryContext(ctx, "select symbol,day::text,c from prices where symbol=any($1) and day between $2 and $3", symbols, from, to)
		platform.Check(err)
		defer rows.Close()
		for rows.Next() {
			var k priceDay
			var c float64
			platform.Check(rows.Scan(&k.symbol, &k.day, &c))
			prices[k] = c
		}
		platform.Check(rows.Err())
	}
	type bucket struct {
		symbol string
		window newsWindow
	}
	computed := map[bucket]*changes{}
	for i, e := range entries {
		w := returnWindow(e.Stamp, cache)
		k := bucket{e.Symbol, w}
		if computed[k] == nil {
			values := new(changes)
			start := prices[priceDay{e.Symbol, w.before}]
			if start > 0 {
				for j, d := range w.ends {
					if end := prices[priceDay{e.Symbol, d}]; end > 0 {
						v := 100 * (end/start - 1)
						values[j] = &v
					}
				}
			}
			computed[k] = values
		}
		entries[i].Returns = computed[k]
	}
}

func attachChanges(ctx context.Context, db store.DB, items []*story) {
	entries := make([]movement, len(items))
	for i, a := range items {
		entries[i] = movement{ID: a.ID, Symbol: a.Symbol, Stamp: a.Stamp}
	}
	loadChanges(ctx, db, entries)
	for i, e := range entries {
		items[i].Returns = e.Returns
	}
}

// Cache one compact snapshot for the active filters. Keep titles and
// links in Postgres and hydrate only the visible page. A fresh query can always
// reconstruct the order from the last event ID if the snapshot was evicted.
type feedRanks struct {
	mu  sync.Mutex
	key string

	entries []movement
	sortKey string
}

func (cache *feedRanks) ranked(ctx context.Context, db store.DB, q url.Values, owners map[string]string, matchers map[string]matcher, symbols []string, start, end any, version string, limit int) any {
	n, err := strconv.Atoi(q.Get("days"))
	platform.Check(err)
	index := slices.Index(horizons[:], n)
	order := q.Get("order")
	if index < 0 || !slices.Contains([]string{"up", "down", "abs"}, order) {
		panic("invalid news sort")
	}
	after := q.Get("before")
	q.Del("before")
	q.Del("order")
	q.Del("days")
	unique := q.Get("unique") == "1"
	q.Del("unique")
	force := q.Get("refresh") == "1" && after == ""
	q.Del("refresh")
	prior := q.Get("version")
	q.Set("version", version)
	key := q.Encode()
	cache.mu.Lock()
	defer cache.mu.Unlock()
	platform.Check(ctx.Err())
	// A collection run may advance the revision while a large ranking is being
	// built. Continue its existing order, never reconstruct it from newer prices.
	if prior != "" && prior != version {
		q.Set("version", prior)
		if after == "" || cache.key != q.Encode() {
			return map[string]any{"restart": true, "version": version}
		}
		key = cache.key
	}
	if force || cache.key != key {
		rows, err := db.QueryContext(ctx, feedQuery, symbols, "", start, end, strings.TrimSpace(q.Get("q")))
		platform.Check(err)
		defer rows.Close()
		entries := []movement{}
		var stamp time.Time
		seen := map[string]bool{}
		for rows.Next() {
			var a story
			platform.Check(rows.Scan(&a.ID, &a.Symbol, &a.Title, &a.Link, &a.Stamp, &a.Edited))
			a.Symbol = owners[a.Symbol]
			// A syndicated story can move multiple companies. Rank each issuer once.
			if !stamp.Equal(a.Stamp) {
				clear(seen)
				stamp = a.Stamp
			}
			if !a.Edited {
				k := a.Symbol + " " + strings.ToLower(strings.TrimSpace(a.Title))
				if seen[k] {
					continue
				}
				seen[k] = true
			}
			if q.Get("stars") != "all" {
				stars, _ := matchers[a.Symbol].score(a.Title)
				if !acceptRating(q.Get("stars"), stars) {
					continue
				}
			}
			entries = append(entries, movement{ID: a.ID, Symbol: a.Symbol, Stamp: a.Stamp})
		}
		platform.Check(rows.Err())
		loadChanges(ctx, db, entries)
		cache.key, cache.entries = key, entries
		cache.sortKey = ""
	}
	sortKey := strconv.Itoa(n) + order
	if cache.sortKey != sortKey {
		slices.SortFunc(cache.entries, func(a, b movement) int {
			if v := compareChange(a.Returns[index], b.Returns[index], order); v != 0 {
				return v
			}
			if v := b.Stamp.Compare(a.Stamp); v != 0 {
				return v
			}
			return cmp.Compare(b.ID, a.ID)
		})
		cache.sortKey = sortKey
	}
	sorted := cache.entries
	if unique {
		used := make(map[string]bool)
		sorted = make([]movement, 0, len(symbols))
		for _, e := range cache.entries {
			if !used[e.Symbol] {
				sorted = append(sorted, e)
				used[e.Symbol] = true
			}
		}
	}
	if after != "" {
		id, err := strconv.ParseInt(after, 10, 64)
		platform.Check(err)
		pos := slices.IndexFunc(sorted, func(e movement) bool { return e.ID == id })
		if pos < 0 {
			if prior != "" {
				return map[string]any{"restart": true, "version": version}
			}
			panic("stale news cursor")
		}
		sorted = sorted[pos+1:]
	}
	next := ""
	if len(sorted) > limit {
		sorted = sorted[:limit]
		next = strconv.FormatInt(sorted[limit-1].ID, 10)
	}
	ids := make([]int64, 0, len(sorted))
	for _, e := range sorted {
		ids = append(ids, e.ID)
	}
	rows, err := db.QueryContext(ctx, "select id,title,link,edited from timeline where id=any($1) and src='Finnhub'", ids)
	platform.Check(err)
	defer rows.Close()
	byID := map[int64]*story{}
	for rows.Next() {
		a := new(story)
		platform.Check(rows.Scan(&a.ID, &a.Title, &a.Link, &a.Edited))
		byID[a.ID] = a
	}
	platform.Check(rows.Err())
	items := []*story{}
	for _, e := range sorted {
		a := byID[e.ID]
		if a == nil {
			continue
		}
		a.Stamp, a.Symbol, a.Returns = e.Stamp, e.Symbol, e.Returns
		a.Related = []string{e.Symbol}
		m, ok := matchers[e.Symbol]
		if !ok {
			return map[string]any{"restart": true, "version": version}
		}
		a.Stars, a.Reason = m.score(a.Title)
		items = append(items, a)
	}
	return feedPage{items, next, q.Get("version")}
}

func compareChange(a, b *float64, order string) int {
	if a == nil && b == nil {
		return 0
	}
	if a == nil {
		return 1
	}
	if b == nil {
		return -1
	}
	x, y := *a, *b
	if order == "abs" {
		x, y = math.Abs(x), math.Abs(y)
	}
	if order == "down" {
		x, y = y, x
	}
	if x > y {
		return -1
	}
	if x < y {
		return 1
	}
	return 0
}

func acceptRating(filter string, stars int) bool {
	switch filter {
	case "all":
		return true
	case "1":
		return stars == 1
	case "2":
		return stars == 2
	default:
		return stars == 3
	}
}
