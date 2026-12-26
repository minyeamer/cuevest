-- Ignore only well-known tracking parameters, keeping article identifiers and fragments.
create function article_key(link text) returns text language sql immutable strict as $$
 select case when strpos(split_part(link,'#',1),'?')=0 then link else
 split_part(link,'?',1) || coalesce('?' || (
   select string_agg(part,'&' order by ord)
   from unnest(string_to_array(substr(split_part(link,'#',1),strpos(link,'?')+1),'&')) with ordinality as a(part,ord)
   where part !~* '^(utm_[a-z0-9_]+|fbclid|gclid)=' and part<>''
 ),'') || case when strpos(link,'#')>0 then substr(link,strpos(link,'#')) else '' end end
$$;
create or replace view event_feed as
with grouped as (
 select *,case when link='' then 'id:'||id else article_key(link) end as identity_key from timeline
)
select distinct on(symbol,identity_key) id,src,symbol,
 case when src='Finnhub' and not edited and kind='뉴스' then
   case when title ~* '\m(raises|hikes|boosts) (price target|pt) to \$[0-9]' then '목표가 상향 기사'
        when title ~* '\m(lowers|cuts) (price target|pt) to \$[0-9]' then '목표가 하향 기사'
        else kind end
 else kind end as kind,title,stamp,link,edited,
 count(*) over(partition by symbol,identity_key) as copies
from grouped order by symbol,identity_key,edited desc,(src='직접 입력') desc,id desc;
