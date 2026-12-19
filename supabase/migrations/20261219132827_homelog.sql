create schema if not exists private;
grant usage on schema private to authenticated;
create function private.today() returns date language sql stable set search_path='' as $$
 select (now() at time zone 'Europe/Kyiv')::date
$$;
create table public.homes(
 id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name)) between 2 and 100),
 created_by uuid not null default auth.uid() references auth.users
);
create index homes_creator on public.homes(created_by);
create table public.home_members(
 home_id uuid references public.homes on delete cascade, user_id uuid references auth.users on delete cascade,
 role text not null check(role in ('owner','member')), primary key(home_id,user_id)
);
create index member_homes on public.home_members(user_id,home_id);
create function private.belongs(h uuid, owner_only boolean default false) returns boolean
 language sql stable security definer set search_path='' as $$
 select exists(select from public.home_members where user_id=(select auth.uid()) and home_id=h and (not owner_only or role='owner'))
$$;
create function private.assign_owner() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.home_members values(new.id,new.created_by,'owner');
 return new;
end $$;
create trigger assign_owner after insert on public.homes for each row execute function private.assign_owner();
create table public.invites(
 id uuid primary key default gen_random_uuid(), home_id uuid not null references public.homes on delete cascade,
 token uuid unique not null default gen_random_uuid(), expires_at timestamptz not null default now()+interval '7 days'
);
create index invite_home on public.invites(home_id);
create function private.accept_invite(token uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare h uuid;
begin
 delete from public.invites i where i.token=$1 and expires_at>now() returning home_id into h;
 if h is null or auth.uid() is null or private.belongs(h) then raise exception 'invalid_invite'; end if;
 insert into public.home_members values(h,auth.uid(),'member');
 return h;
end $$;
create function public.accept_invite(token uuid) returns uuid language sql set search_path='' as $$
 select private.accept_invite($1)
$$;
revoke execute on function public.accept_invite(uuid) from public,anon;
grant execute on function public.accept_invite(uuid) to authenticated;
create table public.items(
 id uuid primary key default gen_random_uuid(),home_id uuid not null references public.homes on delete cascade,
 created_by uuid not null default auth.uid() references auth.users,
 name text not null check(length(trim(name)) between 2 and 100),
 category text not null check(length(trim(category)) between 1 and 100),room text not null check(length(trim(room)) between 1 and 100),
 brand text not null default '',model text not null default '',barcode text not null default '',
 purchased_on date not null check(purchased_on between '1900-01-01' and private.today()),
 price numeric(10,2) not null check(price between 0 and 10000000),
 warranty_months int not null check(warranty_months between 0 and 120)
);
create index item_home on public.items(home_id);
create index item_creator on public.items(created_by);
create table public.reminders(
 id uuid primary key default gen_random_uuid(), item_id uuid not null references public.items on delete cascade,
 title text not null check(length(trim(title)) between 2 and 100), due_on date not null ,
 repeat text not null default 'none' check(repeat in ('none','month','year')),done boolean not null default false
);
create function private.validate_due() returns trigger language plpgsql set search_path='' as $$
begin
 if new.due_on < private.today() then raise exception 'past_date' using errcode='23514'; end if;
 return new;
end $$;
create trigger check_date before insert or update of due_on on public.reminders for each row execute function private.validate_due();
create index reminder_date on public.reminders(due_on) where not done;
create table public.service_records(
 id uuid primary key default gen_random_uuid(),item_id uuid not null references public.items on delete cascade,
 description text not null check(length(trim(description)) between 1 and 100),performed_on date not null,
 cost numeric(10,2) not null check(cost between 0 and 10000000)
);
create table public.documents(
 id uuid primary key default gen_random_uuid(),item_id uuid not null references public.items on delete cascade,
 kind text not null check(kind in ('Чек','Талон','Інструкція','Фото')),file_path text unique not null
);
create table public.push_tokens(token text primary key,user_id uuid not null default auth.uid() references auth.users on delete cascade);
create index token_user on public.push_tokens(user_id);
create table public.file_cleanup(file_path text primary key);
create function private.enqueue_file() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.file_cleanup values(old.file_path) on conflict do nothing;
 return old;
end $$;
create trigger cleanup after delete on public.documents for each row execute function private.enqueue_file();

do $$ declare t text;
begin
 foreach t in array array['homes','home_members','invites','items','reminders','service_records','documents','push_tokens','file_cleanup'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 if t <> 'file_cleanup' then execute format('grant select,delete on public.%I to authenticated',t); end if;
 end loop;
 foreach t in array array['reminders','service_records','documents'] loop
 execute format('create index on public.%I(item_id)',t);
 execute format('create policy participant on public.%I for all to authenticated using (exists(select from public.items i where i.id=item_id)) with check(exists(select from public.items i where i.id=item_id))',t);
 end loop;
end $$;
grant insert(name),update(name) on public.homes to authenticated;
grant insert(home_id) on public.invites to authenticated;
grant insert(home_id,name,category,room,brand,model,barcode,purchased_on,price,warranty_months),
 update(name,category,room,brand,model,barcode,purchased_on,price,warranty_months) on public.items to authenticated;
grant insert(item_id,title,due_on,repeat),update(title,due_on,repeat,done) on public.reminders to authenticated;
grant insert(item_id,description,performed_on,cost),update(description,performed_on,cost) on public.service_records to authenticated;
grant insert(item_id,kind,file_path),update(kind) on public.documents to authenticated;
grant insert,update on public.push_tokens to authenticated;
create policy read_home on public.homes for select to authenticated using(created_by=(select auth.uid()) or private.belongs(id));
create policy add_home on public.homes for insert to authenticated with check(created_by=(select auth.uid()));
create policy edit_home on public.homes for update to authenticated using(private.belongs(id,true)) with check(private.belongs(id,true));
create policy delete_home on public.homes for delete to authenticated using(private.belongs(id,true));
create policy read_members on public.home_members for select to authenticated using(private.belongs(home_id));
create policy remove_member on public.home_members for delete to authenticated using(role='member' and private.belongs(home_id,true));
create policy manage_invites on public.invites for all to authenticated using(private.belongs(home_id,true)) with check(private.belongs(home_id,true));
create policy read_item on public.items for select to authenticated using(private.belongs(home_id));
create policy add_item on public.items for insert to authenticated with check(private.belongs(home_id) and created_by=(select auth.uid()));
create policy edit_item on public.items for update to authenticated using(private.belongs(home_id)) with check(private.belongs(home_id));
create policy remove_item on public.items for delete to authenticated using(private.belongs(home_id,true) or (created_by=(select auth.uid()) and private.belongs(home_id)));
create policy own_device on public.push_tokens for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('documents','documents',false,10485760,array['image/jpeg','image/png','application/pdf']);
create policy upload_document on storage.objects for insert to authenticated with check(
 bucket_id='documents' and name ~ '^[0-9a-f-]+/[0-9a-f-]+/[a-zA-Z0-9_-]+\.(jpeg|png|pdf)$'
 and exists(select from public.items i where i.id::text=split_part(objects.name,'/',2) and i.home_id::text=split_part(objects.name,'/',1))
);
create policy read_document on storage.objects for select to authenticated using(
 bucket_id='documents' and exists(select from public.documents d where d.file_path=objects.name)
);
create function private.verify_document() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select from public.items i join storage.objects o on o.name=new.file_path
 where i.id=new.item_id and private.belongs(i.home_id) and o.bucket_id='documents'
 and o.name like i.home_id::text||'/'||i.id::text||'/%' and (tg_op='UPDATE' or o.owner_id=auth.uid()::text)
 and (o.metadata->>'size')::bigint between 1 and 10485760
 and (o.metadata->>'mimetype' in ('image/jpeg','image/png') or (new.kind<>'Фото' and o.metadata->>'mimetype'='application/pdf'))
 and not exists(select from public.file_cleanup where file_path=new.file_path))
 then raise exception 'invalid_document'; end if;
 return new;
end $$;
create trigger check_file before insert or update of kind on public.documents for each row execute function private.verify_document();


-- Only the scheduled worker may read device addresses across households.
create function public.daily_notifications()
 returns table(token text,title text,body text)
 language sql stable security invoker set search_path='' as $$
 with events as (
 select i.home_id,'Обслуговування' as title,i.name||' · '||r.title as body
 from public.reminders r join public.items i on i.id=r.item_id
 where not r.done and r.due_on=private.today()
 union all
 select i.home_id,'Гарантія закінчується за 30 днів',i.name
 from public.items i where warranty_months>0
 and (purchased_on+make_interval(months=>warranty_months))::date=private.today()+30
 )
 select p.token,e.title,e.body from events e join public.home_members m using(home_id)
 join public.push_tokens p using(user_id) order by p.token,e.title,e.body
$$;
grant usage on schema private to service_role;
revoke all on function public.daily_notifications() from public,anon,authenticated;
grant execute on function public.daily_notifications() to service_role;

-- Recover uploads interrupted between the two Storage and PostgREST calls.
create function public.queue_orphans() returns void language sql security definer set search_path='' as $$
 insert into public.file_cleanup(file_path)
 select o.name from storage.objects o where o.bucket_id='documents'
 and o.created_at < now()-interval '1 day'
 and not exists(select from public.documents d where d.file_path=o.name)
 on conflict do nothing
$$;
revoke all on function public.queue_orphans() from public,anon,authenticated;
grant execute on function public.queue_orphans() to service_role;
