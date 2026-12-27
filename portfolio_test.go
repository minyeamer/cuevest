package main

import (
	"strings"
	"testing"
)

func checkPortfolio(t *testing.T) {
	exec(`insert into journal(id,symbol,bought,qty,price,reason,review) values
 (101,'AAPL','2024-01-10',4,80,'',''),
 (102,'AAPL','2024-01-12',1,120,'',''),
 (103,'MSFT','2024-01-03',2,50,'',''),
 (104,'TSM','2024-01-01',1,100,'',''),
 (105,'TSM','2099-01-01',1,100,'','');
 insert into additions values(101,0,'2024-02-03',120,2,'');
 insert into exits values
 (101,0,'2024-01-29',100,2,''),
 (101,1,'2024-02-20',90,1,''),
 (103,0,'2024-02-22',40,1,''),
 (104,0,'2024-02-22',100,1,'')`)
	expect := func(q string) {
		t.Helper()
		if scalar("select count(*) from "+q) != "1" {
			t.Fatal(q)
		}
	}
	expect("current_positions where symbol='AAPL' and qty=4 and average=105 and cost=420 and pnl=value-420 and weight is null")
	expect("current_positions where symbol='MSFT' and value is null and pnl is null")
	exec("insert into bars values('MSFT','2025-03-11','Alpaca',120,120,120,120,10)")
	expect("current_positions where symbol='AAPL' and value=480 and pnl=60 and weight=80")
	expect("current_positions where symbol='MSFT' and value=120 and weight=20")
	expect("realized_stats(null,null,'','month') where scope='total' and trades=3 and wins=1 and losses=1 and profit=20 and payoff=3 and profit_factor=3 and round(win_rate,2)=33.33")
	expect("realized_stats(null,null,'','month') where scope='period' and label='2024-02' and profit=-20 and trades=3 and payoff is null")
	expect("realized_stats('2024-02-20','2024-02-20','AAPL','day') where scope='period' and label='2024-02-20' and profit=-10 and rate=-10")
	if !strings.Contains(requestTest(t, "GET", "portfolio?bucket=year&s=MSFT", "", 200), `"label":"2024"`) {
		t.Fatal("missing yearly result")
	}
	requestTest(t, "GET", "portfolio?from=2025-01-01&to=2024-01-01", "", 400)
}

func TestBenchmarkCSV(t *testing.T) {
	v := benchmarkCSV(strings.NewReader("observation_date,SP500\n2025-01-01,\n2025-01-02,5345.6\n2025-01-03,.\n"), "SP500")
	if len(v) != 1 || v["2025-01-02"] != 5345.6 {
		t.Fatal(v)
	}
}

func checkDaily(t *testing.T) {
	exec(`insert into journal(id,symbol,bought,qty,price,reason,review) values(500,'AAPL','2025-03-10',2,100,'','');
 insert into additions values(500,0,'2025-03-11',100,1,'');
 insert into exits values(500,0,'2025-03-11',110,1,''),(500,1,'2025-03-12',130,1,''),(500,2,'2025-03-13',140,1,'');
 insert into benchmark_closes values('SP500','2025-03-10',5000),('NASDAQ100','2025-03-11',20000),('NASDAQ100','2025-03-12',19999),('NASDAQ100','2025-03-13',21000)`)
	for _, cond := range []string{
		"day='2025-03-10' and value=200 and factor=1 and sp500=5000 and nasdaq100 is null",
		"day='2025-03-11' and value=240 and round(factor,6)=1.166667",
		"day='2025-03-12' and value is null",
		"day='2025-03-13' and value=0 and factor=1.125",
	} {
		if scalar("select count(*) from stock_days where "+cond) != "1" {
			t.Fatal(cond, string(list("select * from stock_days")))
		}
	}
	checkCash(t)
	exec("delete from benchmark_closes")
}

func checkCash(t *testing.T) {
	post := func(payload string, code int) string {
		return strings.TrimSpace(requestTest(t, "POST", "cash", payload, code))
	}
	post(`{"day":"2025-03-09","kind":"deposit","amount":"500"}`, 200)
	exec("insert into usd_krw values ('2024-12-01',1200),('2025-01-01',1300),('2025-03-10',1400),('2099-01-01',1500)")
	if scalar("select string_agg(rate::text,',' order by day) from portfolio_rates") != "1300,1400" {
		t.Fatal("wrong exchange rate window")
	}
	if scalar("select count(*) from portfolio_days where day='2025-01-01'") != "0" {
		t.Fatal("FX created a trading session")
	}
	post(`{"day":"2025-03-10","kind":"fee","amount":"2"}`, 200)
	post(`{"day":"2025-03-11","kind":"deposit","amount":"102"}`, 200)
	post(`{"day":"2025-03-11","kind":"withdrawal","amount":"50"}`, 200)
	post(`{"day":"2025-03-11","kind":"dividend","amount":"12","symbol":"AAPL"}`, 200)
	id := post(`{"day":"2025-03-11","kind":"tax","amount":"1"}`, 200)
	edit := `{"day":"2025-03-11","kind":"tax","amount":"2","revision":1,"id":` + id + `}`
	post(edit, 200)
	post(edit, 400)
	for _, cond := range []string{
		"day='2025-03-10' and value=498 and cash=298 and factor=0.996",
		"day='2025-03-11' and value=610 and cash=370 and factor=1.10 and contributed=552",
		"day='2025-03-12' and cash=500 and value is null",
		"day='2025-03-13' and cash=640 and stocks=0 and value=640 and factor=640::numeric/610",
	} {
		if scalar("select count(*) from portfolio_days where "+cond) != "1" {
			t.Fatal(cond, string(list("select * from portfolio_days")))
		}
	}
	post(`{"id":`+id+`,"revision":2,"remove":true}`, 200)
	post(`{"day":"2025-03-11","kind":"buy","amount":"10"}`, 400)
	post(`{"day":"2025-03-11","kind":"fee","amount":"0"}`, 400)
	post(`{"day":"2099-03-11","kind":"fee","amount":"1"}`, 400)
	exec("update journal set price=101 where id=500")
	if scalar("select sum(amount)::numeric(20,2) from cash_ledger") != "640.00" {
		t.Fatal("trade change not reflected")
	}
	exec("delete from journal where id=500")
	if scalar("select count(*) from portfolio_days where day='2025-03-11' and value=562 and stocks=0 and cash=562 and factor=612::numeric/600") != "1" {
		t.Fatal("cash-only valuation after removing a trade", string(list("select * from portfolio_days")))
	}
	exec("delete from cash_entries")
	post(`{"day":"2025-03-10","kind":"deposit","amount":"2000000","currency":"KRW"}`, 200)
	id = post(`{"day":"2025-03-10","kind":"fx_buy","amount":"1000","rate":"1350.25","commission":"500","clock":"09:30"}`, 200)
	sale := post(`{"day":"2025-03-11","kind":"fx_sell","amount":"200","rate":"1400","commission":"300"}`, 200)
	balances := func(dollars, won string) {
		t.Helper()
		if scalar("select sum(amount)=$1::numeric and sum(krw)=$2::numeric from cash_ledger", dollars, won) != "true" {
			t.Fatal("incorrect currency balances")
		}
	}
	balances("800", "928950")
	post(`{"day":"2025-03-10","kind":"fx_buy","amount":"1000","rate":"1351","commission":"500","revision":1,"id":`+id+`}`, 200)
	balances("800", "928200")
	post(`{"id":`+sale+`,"revision":1,"remove":true}`, 200)
	balances("1000", "648500")
	post(`{"day":"2025-03-11","kind":"fx_buy","amount":"1"}`, 400)
	post(`{"day":"2025-03-11","kind":"fx_sell","amount":"1","rate":"1200","commission":"1200"}`, 400)
	post(`{"day":"2025-03-11","kind":"deposit","amount":"1","currency":"EUR"}`, 400)
	post(`{"day":"2025-03-11","kind":"fx_buy","amount":"1","rate":"1200","commission":"-1"}`, 400)
	exec("delete from cash_entries")
}
