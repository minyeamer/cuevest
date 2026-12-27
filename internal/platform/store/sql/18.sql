create table benchmark_closes (
 series text not null check(series in ('SP500','NASDAQ100')),
 day date not null, level numeric not null check(level>0),
 primary key(series,day)
);

-- A fill on a non-session day enters at the next observed close.
create view portfolio_days as
with trades as materialized (
 select j.symbol,f.stamp::date as day,
 sum(case when buying then f.qty else -f.qty end) delta,
 sum(case when buying then f.price*f.qty else 0 end) purchases,
 sum(case when buying then 0 else f.price*f.qty end) proceeds
 from fills f join journal j on j.id=f.trade
 where stamp<=now() at time zone 'America/New_York'
 group by 1,2
), marks as materialized (
 select symbol,day,c::numeric c from prices
 where symbol in (select symbol from trades union select 'SPY')
 and day between (select min(day) from trades) and (now() at time zone 'America/New_York')::date
), sessions as materialized (
 select day from marks union
 select day from benchmark_closes where day between (select min(day) from trades)
 and (now() at time zone 'America/New_York')::date
), lots as (
 select symbol,day,lead(day) over w until_day,sum(delta) over w qty
 from trades window w as (partition by symbol order by day)
), balances as (
 select s.day,case when count(l.symbol)=count(m.c) then coalesce(sum(l.qty*m.c),0) end as value
 from sessions s left join lots l on l.qty>0 and s.day>=l.day and (s.day<l.until_day or l.until_day is null)
 left join marks m on m.symbol=l.symbol and m.day=s.day
 group by s.day
), flows as (
 select (select min(day) from sessions where day>=t.day) as day,
 sum(purchases) bought,sum(proceeds) sold from trades t group by 1
), totals as (
 select day,value,coalesce(sum(bought) over w,0) paid,coalesce(sum(sold) over w,0) received
 from balances left join flows using(day) window w as (order by day)
), valid as (
 -- Span a missing valuation without losing any intermediate cash flows.
 select day,value,paid-lag(paid,1,0) over w buys,received-lag(received,1,0) over w sales,
 lag(value,1,0) over w previous
 from totals where value is not null window w as (order by day)
)
select b.day,b.value,coalesce((b.value+v.sales)/nullif(v.previous+v.buys,0),1) factor,
 sp.level sp500,nd.level nasdaq100
from balances b left join valid v using(day)
left join benchmark_closes sp on sp.day=b.day and sp.series='SP500'
left join benchmark_closes nd on nd.day=b.day and nd.series='NASDAQ100';
