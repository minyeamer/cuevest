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
