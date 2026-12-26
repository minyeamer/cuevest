package main

import (
	"encoding/json"
	"net/http"
	"os"
	"time"
)

type Fact struct {
	Start, End, Filed, Form string
	Val                     float64
}
type Concept struct{ Units map[string][]Fact }
type Company struct{ Facts map[string]map[string]Concept }
type Record struct {
	Fact
	Metric, Tag, Unit string
}

var labels = map[string]string{
	"RevenueFromContractWithCustomerExcludingAssessedTax": "매출", "Revenues": "매출", "Revenue": "매출", "SalesRevenueNet": "매출", "OperatingIncomeLoss": "영업이익", "ProfitLossFromOperatingActivities": "영업이익", "EarningsPerShareDiluted": "희석 EPS", "DilutedEarningsLossPerShare": "희석 EPS", "PaymentsForRepurchaseOfCommonStock": "자사주 매입", "PaymentsOfDividends": "배당 지급", "CommonStockDividendsPerShareDeclared": "주당 배당", "EntityCommonStockSharesOutstanding": "발행 주식 수"}

func extract(data Company) []Record {
	var rows []Record
	for _, ns := range []string{"us-gaap", "ifrs-full", "dei"} {
		for tag, c := range data.Facts[ns] {
			label := labels[tag]
			if label == "" {
				continue
			}
			for unit, values := range c.Units {
				for _, f := range values {
					if f.End != "" && f.Filed != "" {
						rows = append(rows, Record{f, label, tag, unit})
					}
				}
			}
		}
	}
	return rows
}
func sec(path string, v any) {
	get("https://data.sec.gov/"+path, map[string]string{"User-Agent": os.Getenv("SEC_AGENT")}, v)
}
func facts(cik string) {
	var data Company
	sec("api/xbrl/companyfacts/CIK"+cik+".json", &data)
	rows := extract(data)
	if len(rows) == 0 {
		panic("no facts")
	}
	b, e := json.Marshal(rows)
	check(e)
	exec(`insert into facts select $1,"Metric","End","Start","Unit","Val","Filed","Form","Tag" from jsonb_to_recordset($2) as r("Metric" text,"End" date,"Start" text,"Unit" text,"Val" float8,"Filed" date,"Form" text,"Tag" text) order by "Tag" on conflict do nothing`, cik, string(b))
}
func secBatch(src string, fn func(string)) {
	if os.Getenv("SEC_AGENT") == "" {
		return
	}
	var ids []string
	check(json.Unmarshal([]byte(scalar(`select coalesce(json_agg(cik),'[]') from (select distinct cik,j.updated from universe left join jobs j on src=$1 and item=cik where cik<>'' and (due is null or due<=now()) order by j.updated nulls first,cik limit 8) a`, src)), &ids))
	for _, id := range ids {
		job(src, id, 24*time.Hour, func() { fn(id) })
		time.Sleep(400 * time.Millisecond)
	}
}
func init() {
	extra = append(extra, func() { secBatch("SEC Facts", facts) })
	api("GET /api/finance/{s}", func(r *http.Request) any {
		s := r.PathValue("s")
		return map[string]any{
			"facts": list(`with f as (select distinct on(metric,period,started) metric,period,started,unit,val,filed,form,tag from facts join stocks using(cik) where symbol=$1 order by metric,period,started,filed desc) select * from f order by period desc,metric limit 80`, s),
			"metrics": list(`with paired as (select a.r x,b.r y from returns a join returns b using(day,prev) where a.symbol=$1 and b.symbol='SPY' order by a.day desc limit 252),
 lastprice as (select day,c from prices where symbol=$1 order by day desc limit 1),
 f as(select * from facts join stocks using(cik) where symbol=$1 and cik<>'' and (select count(*) from stocks t where t.cik=stocks.cik)=1 and filed<=(select day from lastprice)),
 shares as(select val,period from f where unit='shares' and tag='EntityCommonStockSharesOutstanding' and form in ('10-K','10-Q') order by period desc,filed desc limit 1),
 div as(select distinct on(period) period,val from f where metric='주당 배당' and unit='USD/shares' and period-nullif(started,'')::date between 75 and 105 and period>(select day from lastprice)-interval '1 year' order by period desc,filed desc)
 select (select case when count(*)=252 then covar_samp(x,y)/nullif(var_samp(y),0) end from paired) beta,(select val from shares)*c cap,(select period from shares) asof,(select case when count(*)=4 then sum(val)*100/c end from div) yield from lastprice`, s)}
	})
}
