package events

import (
	"net/http"
	"strconv"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform"
	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

type Window struct{ Before, Open, End, Same string }

func sessionTimes(d string) (time.Time, time.Time) {
	day, e := time.ParseInLocation(time.DateOnly, d, market.NY)
	platform.Check(e)
	closeHour := 16
	if (day.Month() == 11 && day.Weekday() == time.Friday && day.Day() >= 23 && day.Day() <= 29) || d[5:] == "07-03" || d[5:] == "12-24" {
		closeHour = 13
	}
	return day.Add(9*time.Hour + 30*time.Minute), day.Add(time.Duration(closeHour) * time.Hour)
}

func window(stamp time.Time, n int, days []string) Window {
	var w Window
	for _, d := range days {
		open, closeTime := sessionTimes(d)
		if !stamp.Before(closeTime) {
			w.Before = d
			continue
		}
		if !stamp.Before(open) {
			w.Same = d
			continue
		}
		if w.Open == "" {
			w.Open = d
		}
		n--
		if n == 0 {
			w.End = d
			break
		}
	}
	return w
}

func registerAnalysis(router *httpapi.Router, db store.DB) {
	router.JSON("GET /api/analysis/{s}/{id}", func(r *http.Request) any {
		s := r.PathValue("s")
		n, e := strconv.Atoi(r.URL.Query().Get("n"))
		platform.Check(e)
		if n < 1 || n > 10000 {
			panic("n")
		}
		var stamp time.Time
		platform.Check(db.QueryRow("select stamp from timeline where id=$1", r.PathValue("id")).Scan(&stamp))
		dates := market.Sessions(stamp, n)
		w := window(stamp, n, dates)
		result := map[string]any{"dates": w}
		if w.Same != "" && w.Before != "" {
			result["same"] = db.List("select 100*(b.c/a.c-1) r from prices a join prices b using(symbol) where a.symbol=$1 and a.day=$2 and b.day=$3", s, w.Before, w.Same)
		}
		if w.End == "" {
			return result
		}
		result["rows"] = db.List(`with target as(select * from stocks where symbol=$1), members as(
 select '종목' label,$1::text symbol union all select '시장 · SPY','SPY'
 union all select '섹터',u.symbol from universe u,target t where u.sector=t.sector and t.sector<>'' and u.symbol<>t.symbol and (u.cik='' or u.cik<>t.cik)
 union all select '경쟁사',peer from peers where symbol=$1),
 raw as(select label,m.symbol,100*(e.c/b.c-1) r1,100*(e.c/o.o-1) r2 from members m
 left join prices b on m.symbol=b.symbol and b.day=nullif($2,'')::date
 left join prices o on m.symbol=o.symbol and o.day=$3
 left join prices e on m.symbol=e.symbol and e.day=$4),
 stats as(select label,avg(r1) r1,avg(r2) r2,count(r1) n1,count(r2) n2,count(*) total,string_agg(symbol,', ' order by symbol) filter(where r1 is not null) names1,string_agg(symbol,', ' order by symbol) filter(where r2 is not null) names2 from raw group by label)
 select *, (select r1 from stats where label='종목')-r1 excess1,(select r2 from stats where label='종목')-r2 excess2 from stats order by (label='종목') desc,label`, s, w.Before, w.Open, w.End)
		return result
	})
}
