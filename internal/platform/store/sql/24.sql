-- Keep the feed validator transactional, including backfills and corrections.
create table news_revision (
    scope text primary key,
    token uuid not null default gen_random_uuid()
);
insert into news_revision(scope) values ('feed'), ('translations');

create function invalidate_news() returns trigger language plpgsql as $$
begin
    if tg_level = 'STATEMENT' and tg_op <> 'TRUNCATE' then
        if not exists (select from changed) then return null; end if;
        if tg_table_name = 'bars' then
            if tg_op = 'UPDATE' then
                if not exists (
                    select from changed n full join previous o using(symbol,day,src)
                    where (n.src is null or o.src is null or n.c is distinct from o.c)
                      and coalesce(n.src,o.src) in ('Alpaca','Massive')
                ) then return null; end if;
            elsif not exists (select from changed where src in ('Alpaca','Massive')) then
                return null;
            end if;
        end if;
    end if;
    update news_revision set token = gen_random_uuid()
    where scope = case when tg_table_name = 'headline_ko' then 'translations' else 'feed' end;
    return null;
end $$;

-- Statement triggers avoid one revision write per bar during bulk imports.
do $$
declare t text;
begin
    foreach t in array array['bars','stocks','membership','overrides','watched','edits','headline_ko'] loop
        execute format('create trigger news_insert after insert on %I referencing new table as changed for each statement execute function invalidate_news()', t);
        execute format('create trigger news_delete after delete on %I referencing old table as changed for each statement execute function invalidate_news()', t);
        execute format('create trigger news_update after update on %I referencing old table as previous new table as changed for each statement execute function invalidate_news()', t);
        execute format('create trigger news_clear after truncate on %I for each statement execute function invalidate_news()', t);
    end loop;
end $$;
create trigger news_insert after insert on events for each row when (new.src='Finnhub') execute function invalidate_news();
create trigger news_delete after delete on events for each row when (old.src='Finnhub') execute function invalidate_news();
create trigger news_update after update on events for each row when (old.src='Finnhub' or new.src='Finnhub') execute function invalidate_news();
create trigger news_clear after truncate on events for each statement execute function invalidate_news();
