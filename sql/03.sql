create table facts(cik text,metric text,period date,started text,unit text,val float8,filed date,form text,tag text,primary key(cik,metric,period,started,unit,filed));
create view returns as select symbol,day,c/lag(c) over(partition by symbol order by day)-1 r,lag(day) over(partition by symbol order by day) prev from prices;
