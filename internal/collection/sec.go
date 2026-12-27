package collection

import (
	"encoding/json"
	"os"
	"strings"
	"time"

	"cuevest/internal/events"
	"cuevest/internal/platform"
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

func (svc *Service) facts(cik string) {
	var data Company
	sec("api/xbrl/companyfacts/CIK"+cik+".json", &data)
	rows := extract(data)
	if len(rows) == 0 {
		panic("no facts")
	}
	b, e := json.Marshal(rows)
	platform.Check(e)
	svc.db.Run(`insert into facts select $1,"Metric","End","Start","Unit","Val","Filed","Form","Tag" from jsonb_to_recordset($2) as r("Metric" text,"End" date,"Start" text,"Unit" text,"Val" float8,"Filed" date,"Form" text,"Tag" text) order by "Tag" on conflict do nothing`, cik, string(b))
}

func (svc *Service) secBatch(src string, fn func(string)) {
	if os.Getenv("SEC_AGENT") == "" {
		return
	}
	var ids []string
	platform.Check(json.Unmarshal([]byte(svc.db.Scalar(`select coalesce(json_agg(cik),'[]') from (select distinct cik,j.updated from universe left join jobs j on src=$1 and item=cik where cik<>'' and (due is null or due<=now()) order by j.updated nulls first,cik limit 8) a`, src)), &ids))
	for _, id := range ids {
		svc.job(src, id, 24*time.Hour, func() { fn(id) })
		time.Sleep(400 * time.Millisecond)
	}
}

func (svc *Service) filings(cik string) {
	var d struct {
		Filings struct {
			Recent struct{ Form, AccessionNumber, PrimaryDocument, AcceptanceDateTime, Items []string }
		}
	}
	sec("submissions/CIK"+cik+".json", &d)
	a := d.Filings.Recent
	symbol := svc.db.Scalar("select min(symbol) from universe where cik=$1", cik)
	for i, f := range a.Form {
		switch f {
		case "10-K", "10-Q", "8-K", "20-F", "6-K":
		default:
			continue
		}
		var stamp *time.Time
		if t, e := time.Parse(time.RFC3339, a.AcceptanceDateTime[i]); e == nil {
			stamp = &t
		}
		link := "https://www.sec.gov/Archives/edgar/data/" + strings.TrimLeft(cik, "0") + "/" + strings.ReplaceAll(a.AccessionNumber[i], "-", "") + "/" + a.PrimaryDocument[i]
		title := f + " · " + a.PrimaryDocument[i]
		if f == "8-K" && strings.Contains(a.Items[i], "2.02") {
			title = "실적 관련 공시 · " + title
		}
		events.Save(svc.db, events.Event{Symbol: symbol, Kind: "SEC", Title: title, Link: link, Stamp: stamp}, "SEC", a.AccessionNumber[i])
	}
}
