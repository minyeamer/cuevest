package portfolio

import (
	"net/http"
	"regexp"
	"sort"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

type purchase struct{ Bought, Price, Qty, Reason string }
type sale struct{ Sold, Price, Qty, Reason string }
type trade struct {
	ID, Revision                               int64
	Note                                       *int64
	Symbol, Bought, Price, Qty, Reason, Review string
	Sales                                      []sale
	Purchases                                  []purchase
	Remove                                     bool
}

var decimalEntry = regexp.MustCompile(`^[0-9]{1,12}(\.[0-9]{1,8})?$`)

func execution(stamp, price, qty string) time.Time {
	const layout = "2006-01-02T15:04"
	d, err := time.ParseInLocation(layout, stamp, market.NY)
	platform.Check(err)
	if d.Format(layout) != stamp || !decimalEntry.MatchString(price) || !decimalEntry.MatchString(qty) {
		panic("invalid execution")
	}
	return d
}

func record(db store.DB, t trade) int64 {
	if t.Remove {
		var id int64
		platform.Check(db.QueryRow("delete from journal where id=$1 and revision=$2 returning id", t.ID, t.Revision).Scan(&id))
		return id
	}
	buys := append([]purchase{{t.Bought, t.Price, t.Qty, t.Reason}}, t.Purchases...)
	for _, b := range buys {
		execution(b.Bought, b.Price, b.Qty)
	}
	sort.SliceStable(buys, func(i, j int) bool { return buys[i].Bought < buys[j].Bought })
	t.Bought, t.Price, t.Qty, t.Reason = buys[0].Bought, buys[0].Price, buys[0].Qty, buys[0].Reason
	tx, err := db.Begin()
	platform.Check(err)
	defer tx.Rollback()
	if t.ID == 0 {
		platform.Check(tx.QueryRow(`insert into journal(symbol,note,bought,price,qty,reason,review) values($1,$2,$3,$4,$5,$6,$7) returning id`, t.Symbol, t.Note, t.Bought, t.Price, t.Qty, t.Reason, t.Review).Scan(&t.ID))
	} else {
		platform.Check(tx.QueryRow(`update journal set note=$2,bought=$3,price=$4,qty=$5,reason=$6,review=$7,revision=revision+1 where symbol=$1 and id=$8 and revision=$9 returning id`, t.Symbol, t.Note, t.Bought, t.Price, t.Qty, t.Reason, t.Review, t.ID, t.Revision).Scan(&t.ID))
		_, err = tx.Exec("delete from exits where trade=$1", t.ID)
		platform.Check(err)
		_, err = tx.Exec("delete from additions where trade=$1", t.ID)
		platform.Check(err)
	}
	for i, b := range buys[1:] {
		_, err = tx.Exec("insert into additions values($1,$2,$3,$4,$5,$6)", t.ID, i, b.Bought, b.Price, b.Qty, b.Reason)
		platform.Check(err)
	}
	for i, e := range t.Sales {
		execution(e.Sold, e.Price, e.Qty)
		_, err = tx.Exec("insert into exits values($1,$2,$3,$4,$5,$6)", t.ID, i, e.Sold, e.Price, e.Qty, e.Reason)
		platform.Check(err)
	}
	// Run the same chronological check used for the report before committing.
	var remaining string
	platform.Check(tx.QueryRow("select remaining::text from position_totals($1)", t.ID).Scan(&remaining))
	platform.Check(tx.Commit())
	return t.ID
}

func registerJournal(router *httpapi.Router, db store.DB) {
	router.JSON("GET /api/journal", func(r *http.Request) any {
		return db.List("select * from trade_review order by bought desc,id desc")
	})
	router.JSON("POST /api/journal", func(r *http.Request) any {
		var t trade
		httpapi.Body(r, &t)
		return record(db, t)
	})
}
