-- Existing manual cash entries and journal fills remain USD.
alter table cash_entries
 drop constraint cash_entries_kind_check,
 add column currency text not null default 'USD',
 add column clock time not null default '00:00',
 add column rate numeric(20,8) not null default 0,
 add column commission numeric(20,8) not null default 0,
 add constraint cash_entry_shape check (
   (kind in ('deposit','withdrawal','fee','dividend','tax') and currency in ('KRW','USD')
    and rate=0 and commission=0)
   or (kind in ('fx_buy','fx_sell') and currency='USD' and rate>0 and commission>=0
       and (kind='fx_buy' or commission<amount*rate))
 );

-- One row is one event. Each conversion affects both currencies atomically.
create or replace view cash_ledger as
select id,revision,day,kind,symbol,memo,
 case when currency='KRW' then 0 when kind in ('deposit','dividend','fx_buy') then amount else -amount end amount,
 case when kind='fx_buy' then -amount*rate-commission
      when kind='fx_sell' then amount*rate-commission
      when currency='USD' then 0
      when kind in ('deposit','dividend') then amount else -amount end krw,
 currency,clock,rate,commission
from cash_entries
union all
select null,null,f.stamp::date,case when buying then 'buy' else 'sell' end,j.symbol,'',
 case when buying then -f.qty*f.price else f.qty*f.price end,
 0,'USD',f.stamp::time,0,0
from fills f join journal j on j.id=f.trade
where f.stamp<=now() at time zone 'America/New_York';
