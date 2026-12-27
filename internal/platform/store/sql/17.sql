-- A sale consumes the cost available at that minute, before any later buys.
-- Both the journal and portfolio use this same sequence.
create function trade_ledger(t bigint)
returns table(step int, stamp timestamp, remaining numeric, basis numeric,
              sold_cost numeric, gain numeric)
language plpgsql stable as $$
declare f record;
begin
 step:=0;
 remaining:=0;
 basis:=0;
 for f in select x.* from fills x where x.trade=t order by x.stamp,x.buying desc,x.seq loop
   step:=step+1;
   stamp:=f.stamp;
   sold_cost:=null;
   gain:=null;
   if f.buying then
     basis:=basis+f.qty*f.price;
     remaining:=remaining+f.qty;
   else
     if remaining<f.qty then raise exception 'insufficient shares'; end if;
     sold_cost:=case when remaining=f.qty then basis else round(basis*f.qty/remaining,24) end;
     basis:=basis-sold_cost;
     remaining:=remaining-f.qty;
     gain:=f.qty*f.price-sold_cost;
   end if;
   return next;
 end loop;
end $$;

create or replace function position_totals(t bigint)
returns table(remaining numeric,profit numeric,rate numeric,average numeric)
language sql stable as $$
 with ledger as materialized (select * from trade_ledger(t))
 select l.remaining,s.pnl,round(s.pnl*100/nullif(s.cost,0),6),
        round(l.basis/nullif(l.remaining,0),8)
 from ledger l cross join (select sum(gain) pnl,sum(sold_cost) cost from ledger) s
 order by l.step desc limit 1
$$;

create view current_positions as
with open_trades as (
 select j.symbol,l.* from journal j cross join lateral (
   select * from trade_ledger(j.id)
   where stamp <= (now() at time zone 'America/New_York')
   order by step desc limit 1
 ) l where l.remaining>0
), positions as (
 select symbol,sum(remaining) qty,sum(basis) cost from open_trades group by symbol
), marked as (
 select p.*,s.name,b.day,b.src,b.close,b.close*p.qty as value
 from positions p join stocks s using(symbol)
 left join lateral (
   select day,src,c::numeric as close from prices
   where symbol=p.symbol and day<=(now() at time zone 'America/New_York')::date and c>0
   order by day desc limit 1
 ) b on true
)
select *,cost/qty as average,value-cost as pnl,100*(value-cost)/cost as rate,
 case when count(value) over()=count(*) over() then value*100/sum(value) over() end as weight
from marked;

-- Group all partial exits of a single journal entry within each reporting
-- bucket before classifying it as a win, loss or break-even.
create function realized_stats(start_day date,end_day date,ticker text,bucket text)
returns table(scope text,label text,profit numeric,rate numeric,trades bigint,
 wins bigint,losses bigint,win_rate numeric,avg_win numeric,avg_loss numeric,
 payoff numeric,profit_factor numeric)
language sql stable as $$
 with sales as (
   select j.id,j.symbol,l.stamp::date as sale_day,l.sold_cost,l.gain
   from journal j cross join lateral trade_ledger(j.id) l
   where (ticker='' or j.symbol=ticker) and l.sold_cost is not null
   and l.stamp <= (now() at time zone 'America/New_York')
   and (start_day is null or l.stamp::date>=start_day)
   and (end_day is null or l.stamp::date<=end_day)
 ), grouped as (
   select k.kind,k.key,id,sum(gain) as net,sum(sold_cost) as cost
   from sales cross join lateral (values
     ('total',''),('symbol',symbol),
     ('period',to_char(sale_day,case bucket when 'year' then 'YYYY' when 'day' then 'YYYY-MM-DD' else 'YYYY-MM' end))
   ) k(kind,key)
   group by k.kind,k.key,id
 ), summary as (
   select kind,key,sum(net) pnl,sum(cost) sold,count(*) n,
     count(*) filter(where net>0) w,count(*) filter(where net<0) l,
     avg(net) filter(where net>0) aw,avg(-net) filter(where net<0) al,
     sum(net) filter(where net>0) gross_win,sum(-net) filter(where net<0) gross_loss
   from grouped group by kind,key
 )
 select kind,key,pnl,pnl*100/nullif(sold,0),n,w,l,w*100::numeric/n,
        aw,al,aw/al,coalesce(gross_win,0)/gross_loss from summary
$$;
