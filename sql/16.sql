-- Keep the original purchase on journal. Existing records need no conversion.
create table additions(
 trade bigint references journal on delete cascade,
 seq integer,
 bought timestamp not null,
 price numeric not null check(price>0),
 qty numeric not null check(qty>0),
 reason text not null,
 primary key(trade,seq)
);

create view fills as
 select id trade,-1 seq,bought stamp,true buying,price,qty,reason from journal
 union all select trade,seq,bought,true,price,qty,reason from additions
 union all select trade,seq,sold,false,price,qty,reason from exits;

-- Minute precision: purchases precede sales in the same minute.
create function position_totals(t bigint)
returns table(remaining numeric,profit numeric,rate numeric,average numeric)
language plpgsql stable as $$
declare
 f record;
 basis numeric := 0;
 realized_cost numeric := 0;
 proceeds numeric := 0;
 cost numeric;
begin
 remaining:=0;
 for f in select * from fills where trade=t order by stamp,buying desc,seq loop
   if f.buying then
     basis:=basis+f.qty*f.price;
     remaining:=remaining+f.qty;
   else
     if remaining<f.qty then raise exception 'insufficient shares'; end if;
     cost:=case when remaining=f.qty then basis else round(basis*f.qty/remaining,24) end;
     basis:=basis-cost;
     remaining:=remaining-f.qty;
     realized_cost:=realized_cost+cost;
     proceeds:=proceeds+f.qty*f.price;
   end if;
 end loop;
 if remaining>0 then average:=round(basis/remaining,8); end if;
 if realized_cost>0 then
   profit:=proceeds-realized_cost;
   rate:=round(profit*100/realized_cost,6);
 end if;
 return next;
end $$;

create or replace view trade_review as
select j.id,j.symbol,j.note,n.title,j.revision,j.reason,j.review,
 to_char(j.bought,'YYYY-MM-DD"T"HH24:MI') bought,j.price::text price,j.qty::text qty,
 coalesce(x.sales,'[]'::json) sales,
 p.remaining::text remaining,p.profit,p.rate,coalesce(x.purchases,'[]'::json) purchases,p.average
from journal j left join notes n on j.note=n.id
cross join lateral position_totals(j.id) p
cross join lateral (
 select json_agg(json_build_object('sold',to_char(stamp,'YYYY-MM-DD"T"HH24:MI'),
 'price',price::text,'qty',qty::text,'reason',reason) order by stamp,seq) filter(where not buying) sales,
 json_agg(json_build_object('bought',to_char(stamp,'YYYY-MM-DD"T"HH24:MI'),
 'price',price::text,'qty',qty::text,'reason',reason) order by stamp,seq) filter(where buying and seq>=0) purchases
 from fills where trade=j.id
) x;
