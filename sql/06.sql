create table actions(symbol text,kind text,day date,details jsonb,primary key(symbol,kind,day,details));
create or replace view prices as select * from bars b where src='Alpaca' or
 (src='Massive' and not exists(select from bars a where a.symbol=b.symbol and a.src='Alpaca'));
