create table events(id bigserial primary key,src text not null,ref text not null,symbol text references stocks,kind text,title text,stamp timestamptz,link text,unique(src,ref,symbol));
create table edits(id bigint primary key references events,symbol text references stocks,kind text,title text,stamp timestamptz,link text);
create view timeline as select e.id,e.src,coalesce(x.symbol,e.symbol) symbol,coalesce(x.kind,e.kind) kind,coalesce(x.title,e.title) title,
case when x.id is null then e.stamp else x.stamp end stamp,coalesce(x.link,e.link) link,x.id is not null edited from events e left join edits x using(id);
