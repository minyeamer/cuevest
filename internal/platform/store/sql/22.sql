-- Keep backward paging independent of the latest successful daily poll.
create table news_history(symbol text primary key references stocks, through_day date not null);
create index news_recent on events(stamp desc,id desc) where src='Finnhub';
create table headline_ko(title text primary key, translation text not null);
