create table news_gaps(symbol text,first_day date,last_day date,primary key(symbol,first_day), check(first_day<=last_day));
create table news_checked(symbol text primary key, checked date not null);
insert into news_checked select item,(updated at time zone 'America/New_York')::date from jobs where src='Finnhub' and status='완료';
