package main

import (
	_ "embed"
	"encoding/json"
	"golang.org/x/net/html"
	"io"
	"net/http"
	"regexp"
	"strings"
)

type Stock struct{ Symbol, Name, Sector, Industry, CIK string }

var classifications = map[string][2]string{
	"SPCX": {"Industrials", "Aerospace & Defense"}, "ANT": {"Information Technology", "Application Software"}, "ASML": {"Information Technology", "Semiconductor Materials & Equipment"}, "ARM": {"Information Technology", "Semiconductors"}, "ALAB": {"Information Technology", "Semiconductors"}, "SHOP": {"Information Technology", "Application Software"}, "MELI": {"Consumer Discretionary", "Broadline Retail"}, "PDD": {"Consumer Discretionary", "Broadline Retail"}, "CCEP": {"Consumer Staples", "Soft Drinks & Non-alcoholic Beverages"}, "FER": {"Industrials", "Construction & Engineering"}, "TRI": {"Industrials", "Research & Consulting Services"}, "MDLN": {"Health Care", "Health Care Supplies"}, "RKLB": {"Industrials", "Aerospace & Defense"}, "MSTR": {"Information Technology", "Application Software"}, "NBIS": {"Information Technology", "Internet Services & Infrastructure"}}
var urls = map[string]string{"SP500": "https://en.wikipedia.org/wiki/List_of_S%26P_500_companies", "NDX": "https://stockanalysis.com/list/nasdaq-100-stocks/", "DJIA": "https://stockanalysis.com/list/dow-jones-stocks/"}
var ticker = regexp.MustCompile("^[A-Z][A-Z0-9.]{0,9}$")

func parseIndex(key string, reader io.Reader) []Stock {
	doc, e := html.Parse(reader)
	check(e)
	var out []Stock
	for n := range doc.Descendants() {
		if n.Data != "tr" {
			continue
		}
		var cells []string
		for c := range n.ChildNodes() {
			if c.Data != "td" {
				continue
			}
			s := ""
			for t := range c.Descendants() {
				if t.Type == html.TextNode {
					s += t.Data
				}
			}
			cells = append(cells, strings.TrimSpace(s))
		}
		var x Stock
		if key == "SP500" {
			if len(cells) != 8 {
				continue
			}
			x = Stock{cells[0], cells[1], cells[2], cells[3], cells[6]}
		} else {
			if len(cells) < 3 {
				continue
			}
			x.Symbol = strings.ReplaceAll(cells[1], "-", ".")
			x.Name = cells[2]
		}
		if ticker.MatchString(x.Symbol) {
			out = append(out, x)
		}
	}
	return out
}

//go:embed stocks.json
var seed []byte

func applyIndex(k string, rows []Stock) {
	m := map[string]bool{}
	for i, s := range rows {
		if c, ok := classifications[s.Symbol]; ok && s.Sector == "" {
			rows[i].Sector = c[0]
			rows[i].Industry = c[1]
		}
		m[s.Symbol] = true
	}
	if len(m) != len(rows) || !m["AAPL"] || len(m) < map[string]int{"NDX": 100, "DJIA": 30, "SP500": 500}[k] || len(m) > map[string]int{"NDX": 106, "DJIA": 30, "SP500": 510}[k] {
		panic("invalid index")
	}
	b, e := json.Marshal(rows)
	check(e)
	tx, e := db.Begin()
	check(e)
	defer tx.Rollback()
	run := func(q string, a ...any) { _, e := tx.Exec(q, a...); check(e) }
	run(`create temporary table incoming on commit drop as select * from jsonb_to_recordset($1) as r("Symbol" text,"Name" text,"Sector" text,"Industry" text,"CIK" text)`, string(b))
	run(`insert into stocks select "Symbol","Name","Sector","Industry","CIK" from incoming on conflict(symbol) do update set name=excluded.name,sector=excluded.sector,industry=excluded.industry,cik=coalesce(nullif(excluded.cik,''),stocks.cik) where excluded.cik<>'' or stocks.sector=''`)
	run(`insert into aliases(symbol,cik) select "Symbol","CIK" from incoming i where "CIK"<>'' and not exists(select from aliases where symbol=i."Symbol" and cik=i."CIK")`)
	res, e := tx.Exec(`update membership set ended=now() where idx=$1 and ended is null and symbol not in(select "Symbol" from incoming)`, k)
	check(e)
	n, e := res.RowsAffected()
	check(e)
	if n > int64(len(rows)/10) {
		panic("index turnover")
	}
	run(`insert into membership(idx,symbol) select $1,"Symbol" from incoming on conflict do nothing`, k)
	check(tx.Commit())
}
func body(r *http.Request, v any) { check(json.NewDecoder(r.Body).Decode(v)) }
func init() {
	starters = append(starters, func() {
		if scalar("select count(*) from membership") == "0" {
			var data map[string][]Stock
			check(json.Unmarshal(seed, &data))
			for k, s := range data {
				applyIndex(k, s)
			}
		}
	})
	api("GET /api/stocks", func(*http.Request) any { return list("select * from universe order by symbol") })
	api("GET /api/peers/{symbol}", func(r *http.Request) any {
		return list("select peer from peers where symbol=$1 order by peer", r.PathValue("symbol"))
	})
	api("POST /api/peers/{symbol}", func(r *http.Request) any {
		var p struct {
			Peer, Name string
			Enabled    bool
		}
		body(r, &p)
		s := r.PathValue("symbol")
		if !ticker.MatchString(p.Peer) || p.Peer == s {
			panic("invalid")
		}
		if p.Enabled {
			exec("insert into stocks(symbol,name) values($1,$2) on conflict do nothing", p.Peer, p.Name)
		}
		exec("insert into overrides values($1,$2,$3) on conflict(symbol,peer) do update set enabled=excluded.enabled", s, p.Peer, p.Enabled)
		return true
	})
}
