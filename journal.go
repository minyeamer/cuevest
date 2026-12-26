package main

import (
	"net/http"
	"regexp"
	"time"
)

type sale struct{ Sold, Price, Qty, Reason string }
type trade struct {
	ID, Revision                               int64
	Note                                       *int64
	Symbol, Bought, Price, Qty, Reason, Review string
	Sales                                      []sale
	Remove                                     bool
}

var decimalEntry = regexp.MustCompile(`^[0-9]{1,12}(\.[0-9]{1,8})?$`)

func execution(stamp, price, qty string) time.Time {
	const layout = "2006-01-02T15:04"
	d, err := time.ParseInLocation(layout, stamp, ny)
	check(err)
	if d.Format(layout) != stamp || !decimalEntry.MatchString(price) || !decimalEntry.MatchString(qty) {
		panic("invalid execution")
	}
	return d
}
func record(t trade) int64 {
	if t.Remove {
		var id int64
		check(db.QueryRow("delete from journal where id=$1 and revision=$2 returning id", t.ID, t.Revision).Scan(&id))
		return id
	}
	bought := execution(t.Bought, t.Price, t.Qty)
	tx, err := db.Begin()
	check(err)
	defer tx.Rollback()
	if t.ID == 0 {
		check(tx.QueryRow(`insert into journal(symbol,note,bought,price,qty,reason,review) values($1,$2,$3,$4,$5,$6,$7) returning id`, t.Symbol, t.Note, t.Bought, t.Price, t.Qty, t.Reason, t.Review).Scan(&t.ID))
	} else {
		check(tx.QueryRow(`update journal set note=$2,bought=$3,price=$4,qty=$5,reason=$6,review=$7,revision=revision+1 where symbol=$1 and id=$8 and revision=$9 returning id`, t.Symbol, t.Note, t.Bought, t.Price, t.Qty, t.Reason, t.Review, t.ID, t.Revision).Scan(&t.ID))
		_, err = tx.Exec("delete from exits where trade=$1", t.ID)
		check(err)
	}
	for i, e := range t.Sales {
		if execution(e.Sold, e.Price, e.Qty).Before(bought) {
			panic("sale before purchase")
		}
		_, err = tx.Exec("insert into exits values($1,$2,$3,$4,$5,$6)", t.ID, i, e.Sold, e.Price, e.Qty, e.Reason)
		check(err)
	}
	var oversold bool
	check(tx.QueryRow("select coalesce(sum(qty),0)>$2::numeric from exits where trade=$1", t.ID, t.Qty).Scan(&oversold))
	if oversold {
		panic("oversold")
	}
	check(tx.Commit())
	return t.ID
}
func init() {
	api("GET /api/journal", func(r *http.Request) any {
		return list("select * from trade_review order by bought desc,id desc")
	})
	api("POST /api/journal", func(r *http.Request) any {
		var t trade
		body(r, &t)
		return record(t)
	})
}
