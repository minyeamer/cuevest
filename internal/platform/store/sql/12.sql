create table notes(
 id bigserial primary key, symbol text not null references stocks,
 title text not null check(char_length(title) between 1 and 180),
 content text not null, published timestamptz, updated timestamptz not null default now(),
 revision integer not null default 1
);
create index notes_symbol on notes(symbol,updated desc);
create table illustrations(id uuid primary key, mime text not null, data bytea not null);
