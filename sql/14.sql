create table watchlists(
 id bigserial primary key,
 name text not null unique check(char_length(name) between 1 and 48),
 revision integer not null default 1
);
create table watched(
 list_id bigint references watchlists on delete cascade,
 symbol text references stocks,
 primary key(list_id,symbol)
);
create index watched_symbol on watched(symbol);
create or replace view universe as
select s.*,coalesce(string_agg(m.idx,',' order by m.idx),'') indices from stocks s left join membership m on m.symbol=s.symbol and m.ended is null
group by s.symbol having count(m.idx)>0 or s.symbol in ('TSM','NVO','BABA') or exists(select from overrides o where o.peer=s.symbol and enabled) or exists(select from watched w where w.symbol=s.symbol);
