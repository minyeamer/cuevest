package market

import (
	"net/http"

	"cuevest/internal/platform/httpapi"
	"cuevest/internal/platform/store"
)

func registerFinance(router *httpapi.Router, db store.DB) {

	router.JSON("GET /api/finance/{s}", func(r *http.Request) any {
		s := r.PathValue("s")
		return map[string]any{
			"facts": db.List(`with f as (select distinct on(metric,period,started) metric,period,started,unit,val,filed,form,tag from facts join stocks using(cik) where symbol=$1 order by metric,period,started,filed desc) select * from f order by period desc,metric limit 80`, s),
			"metrics": db.List(`with paired as (select a.r x,b.r y from returns a join returns b using(day,prev) where a.symbol=$1 and b.symbol='SPY' order by a.day desc limit 252),
 lastprice as (select day,c,cap,cap_source,cap_date from quotes where symbol=$1),
 f as(select * from facts join stocks using(cik) where symbol=$1 and cik<>'' and (select count(*) from stocks t where t.cik=stocks.cik)=1 and filed<=(select day from lastprice)),
 div as(select distinct on(period) period,val from f where metric='주당 배당' and unit='USD/shares' and period-nullif(started,'')::date between 75 and 105 and period>(select day from lastprice)-interval '1 year' order by period desc,filed desc)
 select (select case when count(*)=252 then covar_samp(x,y)/nullif(var_samp(y),0) end from paired) beta,cap,cap_source,cap_date asof,(select case when count(*)=4 then sum(val)*100/c end from div) yield from lastprice`, s)}
	})
}
