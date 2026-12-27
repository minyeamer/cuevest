package collection

import (
	"net/http"
	"os"
	"time"

	"cuevest/internal/market"
	"cuevest/internal/platform/httpapi"
)

func (svc *Service) Register(router *httpapi.Router) {
	svc.registerGaps(router)
	router.JSON("GET /api/status", func(*http.Request) any {
		keys := map[string]bool{}
		for _, k := range []string{"MASSIVE_KEY", "SEC_AGENT", "FINNHUB_KEY", "ALPACA_KEY"} {
			keys[k] = os.Getenv(k) != ""
		}
		keys["ALPACA_KEY"] = keys["ALPACA_KEY"] && os.Getenv("ALPACA_SECRET") != ""
		progress := svc.db.List(`with targets as (
 select 'Alpaca' src,symbol item from universe union select 'Alpaca','SPY'
 union select 'FRED','SP500' union select 'FRED','NASDAQ100' union select 'FRED','DEXKOUS'
 union select 'Finnhub',symbol from universe union select 'Finnhub Cap',symbol from universe
 union select 'SEC Filings',cik from universe where cik<>''
 union select 'SEC Facts',cik from universe where cik<>''
 ) select src,count(*) total,count(*) filter(where status='완료') done,count(*) filter(where status like '실패%') failed,count(*) filter(where status like '미제공%') unavailable from targets left join jobs using(src,item) group by src order by src`)
		return map[string]any{"keys": keys, "progress": progress, "unmapped": svc.db.List("select symbol from universe where cik='' order by symbol"), "jobs": svc.db.List("select * from ((select src,item,status,updated,due from jobs where src<>'Alpaca full' order by updated desc limit 30) union select src,item,status,updated,due from jobs where status like '실패%' or status like '미제공%') a order by updated desc"), "coverage": svc.db.List("select src,min(first_day) min,max(last_day) max,count(*) symbols from (select src,symbol,min(day) first_day,max(day) last_day from bars group by src,symbol) a group by src order by src")}
	})
	router.JSON("POST /api/retry", func(*http.Request) any {
		svc.db.Run("update jobs set due=now() where status like '실패%' and not (src in ('Massive','Massive Raw') and item<=$1)", time.Now().In(market.NY).AddDate(-2, 0, 0).Format(time.DateOnly))
		for _, wake := range svc.workers {
			select {
			case wake <- struct{}{}:
			default:
			}
		}
		return true
	})
}
