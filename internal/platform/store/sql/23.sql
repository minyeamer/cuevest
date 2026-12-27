create table screening_metrics (
 symbol text primary key,
 metrics jsonb not null,
 fetched timestamptz not null default now()
);
