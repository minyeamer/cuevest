create table valuations(
 symbol text primary key references stocks(symbol),
 usd float8 not null check(usd>0),
 fetched timestamptz not null default now()
);
create index facts_shares on facts(cik,period desc,filed desc)
 where tag='EntityCommonStockSharesOutstanding' and unit='shares' and form in ('10-K','10-Q');
-- Rank an issuer only once in the UI. Do not infer ADR conversion or sum share classes.
create view quotes as
select u.*,p.day,p.c,p.v,p.src,p.change,
 coalesce(v.usd,s.val*p.c) cap,
 case when v.usd is not null then 'Finnhub' when s.val is not null then 'SEC × '||p.src end cap_source,
 coalesce((v.fetched at time zone 'America/New_York')::date,s.period) cap_date
from universe u
left join lateral (
 select day,c,v,src,100*(c/lead(c) over(order by day desc)-1) change
 from prices where symbol=u.symbol order by day desc limit 1
) p on true
left join lateral (
 select val,period from facts
 where cik=u.cik and tag='EntityCommonStockSharesOutstanding' and unit='shares'
 and form in ('10-K','10-Q') and filed<=p.day and period>=p.day-180 and val>0
 and not exists(select from stocks x where x.cik=u.cik and x.symbol<>u.symbol)
 order by period desc,filed desc limit 1
) s on true
left join lateral (
 select z.* from valuations z join stocks x on x.symbol=z.symbol
 where (x.symbol=u.symbol or (u.cik<>'' and x.cik=u.cik)) and z.fetched > now()-interval '7 days'
 order by z.fetched desc limit 1
) v on true;
