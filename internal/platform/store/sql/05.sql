create index events_by_symbol on events(symbol,stamp desc);
create index stocks_by_cik on stocks(cik);
create table aliases(symbol text references stocks, observed timestamptz default now(),cik text, primary key(symbol,observed));
insert into aliases(symbol,cik) select symbol,cik from stocks where cik<>'';
create view event_feed as
with grouped as (
 select *,case when link='' then 'id:'||id else link end as identity_key from timeline
)
select distinct on(symbol,identity_key) id,src,symbol,kind,title,stamp,link,edited,
 count(*) over(partition by symbol,identity_key) as copies
from grouped order by symbol,identity_key,edited desc,(src='직접 입력') desc,id desc;
