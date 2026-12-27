-- FX observations must not add trading sessions to the equity calendar.
create table usd_krw (
 day date primary key,
 rate numeric not null check(rate>0)
);

-- Include one prior observation for weekends and the pre-funding chart baseline.
create view portfolio_rates as
with bounds as (
 select coalesce(min(day),(now() at time zone 'America/New_York')::date)-14 as start_day,
 (now() at time zone 'America/New_York')::date as end_day from cash_ledger
)
select day,rate from usd_krw,bounds
where day between coalesce((select max(day) from usd_krw where day<=start_day),start_day) and end_day;
