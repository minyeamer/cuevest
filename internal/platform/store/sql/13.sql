create table agenda(
 source text not null,day date not null,symbol text not null,
 title text not null,slot text not null,actual float8,estimate float8,
 primary key(source,day,symbol,title)
);
