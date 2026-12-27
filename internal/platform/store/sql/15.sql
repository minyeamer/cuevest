-- Journal times are wall-clock minutes in America/New_York.
alter table notes add unique(id,symbol);
create table journal(
 id bigserial primary key,
 symbol text not null references stocks,
 note bigint,
 foreign key(note,symbol) references notes(id,symbol),
 bought timestamp not null,
 price numeric not null check(price>0),
 qty numeric not null check(qty>0),
 reason text not null,
 review text not null,
 revision integer not null default 1
);
create index journal_by_symbol on journal(symbol,bought desc);
create index journal_by_note on journal(note);
create table exits(
 trade bigint references journal on delete cascade,
 seq int,
 sold timestamp not null,
 price numeric not null check(price>0),
 qty numeric not null check(qty>0),
 reason text not null,
 primary key(trade,seq)
);

-- Use only the cost of shares sold as the denominator. No sales means NULL.
create view trade_review as
select j.id,j.symbol,j.note,n.title,j.revision,j.reason,j.review,
 to_char(j.bought,'YYYY-MM-DD"T"HH24:MI') bought,j.price::text price,j.qty::text qty,
 coalesce(x.sales,'[]'::json) sales,
 (j.qty-coalesce(x.sold,0))::text remaining,
 x.profit,round(x.profit*100/(j.price*x.sold),6) as rate
from journal j left join notes n on j.note=n.id
cross join lateral (
 select sum(e.qty) sold,sum((e.price-j.price)*e.qty) profit,
 json_agg(json_build_object('sold',to_char(e.sold,'YYYY-MM-DD"T"HH24:MI'),
 'price',e.price::text,'qty',e.qty::text,'reason',e.reason) order by e.sold,e.seq) sales
 from exits e where e.trade=j.id
) x;
