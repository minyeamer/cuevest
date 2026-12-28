-- One revision per symbol, including same-day corrections and source switches.
create table screen_prices (
    symbol text primary key,
    revision uuid not null default gen_random_uuid()
);
insert into screen_prices(symbol) select distinct symbol from bars where src in ('Alpaca','Massive');

create function revise_screen_prices() returns trigger language plpgsql as $$
begin
    if tg_op = 'TRUNCATE' then
        delete from screen_prices;
    elsif tg_op = 'UPDATE' then
        insert into screen_prices(symbol)
        select distinct symbol from changed n full join previous o using(symbol,day,src)
        where src in ('Alpaca','Massive')
          and (n.o,n.h,n.l,n.c,n.v) is distinct from (o.o,o.h,o.l,o.c,o.v)
        order by symbol on conflict(symbol) do update set revision=excluded.revision;
    else
        insert into screen_prices(symbol)
        select distinct symbol from changed where src in ('Alpaca','Massive')
        order by symbol on conflict(symbol) do update set revision=excluded.revision;
    end if;
    return null;
end $$;

create trigger screen_insert after insert on bars referencing new table as changed for each statement execute function revise_screen_prices();
create trigger screen_update after update on bars referencing old table as previous new table as changed for each statement execute function revise_screen_prices();
create trigger screen_delete after delete on bars referencing old table as changed for each statement execute function revise_screen_prices();
create trigger screen_clear after truncate on bars for each statement execute function revise_screen_prices();
