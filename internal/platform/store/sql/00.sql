create table if not exists migrations(name text primary key, applied timestamptz default now());
