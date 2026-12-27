-- Keep the symbol predicate indexable even when an edit changes a ticker.
create or replace view timeline as
select e.id,e.src,e.symbol,e.kind,e.title,e.stamp,e.link,false as edited from events e
where not exists (select 1 from edits x where x.id=e.id)
union all
select x.id,e.src,x.symbol,x.kind,x.title,x.stamp,x.link,true from edits x join events e using(id);

-- Keep a publisher's stated direction separate from two verified prices.
-- No change to raw articles or user corrections.
create or replace view event_feed as
with grouped as (
 select *,case when link='' then 'id:'||id else link end as identity_key from timeline
)
select distinct on(symbol,identity_key) id,src,symbol,
 case when src='Finnhub' and not edited and kind='뉴스' then
   case when title ~* '\m(raises|hikes|boosts) (price target|pt) to \$[0-9]' then '목표가 상향 기사'
        when title ~* '\m(lowers|cuts) (price target|pt) to \$[0-9]' then '목표가 하향 기사'
        else kind end
 else kind end as kind,title,stamp,link,edited,
 count(*) over(partition by symbol,identity_key) as copies
from grouped order by symbol,identity_key,edited desc,(src='직접 입력') desc,id desc;
