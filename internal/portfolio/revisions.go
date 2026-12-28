package portfolio

// Compare inputs, not the expensive valuation and realized-performance views.
// Future fills become effective at their New York time even without a write.
const revisionsSQL = `
with clock as (select now() at time zone 'America/New_York' as stamp),
trades as materialized (
 select j.symbol,f.trade,f.seq,f.stamp,f.buying,f.price,f.qty
 from fills f join journal j on j.id=f.trade where f.stamp<=(select stamp from clock)
), tickers as (select distinct symbol from trades),
inputs as (
 select (select stamp::date from clock) today,
 (select md5(json_agg(t order by trade,buying,seq)::text) from trades t) fills,
 (select md5(json_agg(c order by id)::text) from cash_entries c) cash,
 (select md5(json_agg(row(symbol,revision) order by symbol)::text)
  from screen_prices where symbol in(select symbol from tickers)) prices,
 (select md5(json_agg(row(symbol,name) order by symbol)::text)
  from stocks where symbol in(select symbol from tickers)) names,
 (select min(day)-14 from cash_ledger) first_day
)
select today::text,json_build_object(
 'symbols',md5(array(select distinct symbol from journal order by symbol)::text),
 'cash',md5(json_build_array(fills,cash)::text),
 'stats',md5(json_build_array(fills,$1::text,$2::text,$3::text,$4::text)::text),
 'positions',md5(json_build_array(today,fills,prices,names)::text),
 'rates',md5(coalesce((select json_agg(r order by day)::text from portfolio_rates r),'[]')),
 'history',md5(json_build_array(today,fills,cash,prices,
    (select revision from screen_prices where symbol='SPY' and first_day is not null),
    (select json_agg(b order by day,series) from benchmark_closes b where day between first_day and today)
 )::text)
) from inputs`
