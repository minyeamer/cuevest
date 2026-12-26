create table stocks(symbol text primary key,name text not null,sector text default '',industry text default '',cik text default '');
create table membership(idx text,symbol text references stocks,observed timestamptz default now(),ended timestamptz,effective date,primary key(idx,symbol,observed));
create unique index active on membership(idx,symbol) where ended is null;
create table overrides(symbol text references stocks,peer text references stocks,enabled boolean not null,primary key(symbol,peer),check(symbol<>peer));
insert into stocks values
('TSM','Taiwan Semiconductor Manufacturing','Information Technology','Semiconductors','0001046179'),
('NVO','Novo Nordisk','Health Care','Pharmaceuticals','0000353278'),
('BABA','Alibaba','Consumer Discretionary','Broadline Retail','0001577552');
create view universe as
select s.*,coalesce(string_agg(m.idx,',' order by m.idx),'') indices from stocks s left join membership m on m.symbol=s.symbol and m.ended is null
group by s.symbol having count(m.idx)>0 or s.symbol in ('TSM','NVO','BABA') or exists(select from overrides o where o.peer=s.symbol and enabled);
create view peers as
select a.symbol,b.symbol peer from universe a join universe b on a.industry=b.industry and a.industry<>'' and a.symbol<>b.symbol and (a.cik='' or a.cik<>b.cik)
where not exists(select from overrides o where o.symbol=a.symbol and o.peer=b.symbol)
union select symbol,peer from overrides where enabled;
