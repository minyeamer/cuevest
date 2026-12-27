create table bars(symbol text,day date,src text,o float8,h float8,l float8,c float8,v float8,primary key(symbol,day,src),check(l>0 and l<=least(o,c) and h>=greatest(o,c) and v>=0));
create index by_day on bars(day);
create table jobs(src text,item text,status text,updated timestamptz default now(),due timestamptz default now(),primary key(src,item));
create view prices as select * from bars b where src='Alpaca' or not exists(select from bars a where a.symbol=b.symbol and a.src='Alpaca');
