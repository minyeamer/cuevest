create table cash_entries (
 id bigserial primary key,
 revision integer not null default 1,
 day date not null,
 kind text not null check(kind in ('deposit','withdrawal','dividend','fee','tax')),
 amount numeric(20,8) not null check(amount>0),
 symbol text not null default '',
 memo text not null default ''
);

-- Derive trade cash movements directly. No copy to reconcile on edits or deletes.
create view cash_ledger as
select id,revision,day,kind,symbol,memo,
 case when kind in ('deposit','dividend') then amount else -amount end amount
from cash_entries
union all
select null,null,f.stamp::date,case when buying then 'buy' else 'sell' end,j.symbol,'',
 case when buying then -f.qty*f.price else f.qty*f.price end
from fills f join journal j on j.id=f.trade
where f.stamp<=now() at time zone 'America/New_York';

alter view portfolio_days rename to stock_days;

-- Include cash-only time before the first purchase. Keep one preceding close for
-- the common index baseline so the first funded day's return is not lost.
create view portfolio_days as
with flows as materialized (
 select day,sum(amount) net,
 coalesce(sum(amount) filter(where kind='deposit'),0) deposits,
 coalesce(-sum(amount) filter(where kind='withdrawal'),0) withdrawals
 from cash_ledger group by day
), stocks_by_day as materialized (select day,value from stock_days),
sessions as (
 select day from stocks_by_day
 union select day from prices where symbol='SPY'
 union select day from benchmark_closes
), calendar as materialized (
 select day from sessions
 where day between (select min(day)-14 from flows) and (now() at time zone 'America/New_York')::date
), dates as (
 select day from calendar where day >= (select min(day) from flows)
 or day=(select max(day) from calendar where day<(select min(day) from flows))
 union select day from flows
), ledger as (
 select day,coalesce(sum(net) over w,0) cash,coalesce(sum(deposits) over w,0) paid,
 coalesce(sum(withdrawals) over w,0) withdrawn
 from dates left join flows using(day) window w as (order by day)
), totals as (
 select day,cash,paid,withdrawn,
 case when s.day is null then 0 else s.value end + cash as value
 from ledger join calendar using(day) left join stocks_by_day s using(day)
), periods as (
 select day,value+withdrawn-lag(withdrawn,1,0) over w as ending,
 lag(value,1,0) over w+paid-lag(paid,1,0) over w as starting
 from totals where value is not null window w as (order by day)
)
select t.day,t.value,
 case when starting>0 and ending>=0 then ending/starting
      when starting=0 and ending=0 then 1 end factor,
 sp.level sp500,nd.level nasdaq100,t.cash,t.value-t.cash as stocks,
 t.paid-t.withdrawn as contributed
from totals t left join periods using(day)
left join benchmark_closes sp on sp.day=t.day and sp.series='SP500'
left join benchmark_closes nd on nd.day=t.day and nd.series='NASDAQ100';
