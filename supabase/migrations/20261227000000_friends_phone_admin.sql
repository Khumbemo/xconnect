------------------------------------------------------------------ one admin

-- One row: who runs the app, and whether new people can join. Nobody reaches it through the app itself.
create table private.app (
  only_row boolean primary key default true check (only_row),
  admin uuid references auth.users on delete set null,
  joining boolean not null default true
);
insert into private.app default values;

-- Only for the SQL editor: select private.make_admin('username');
create function private.make_admin(name text) returns text
language plpgsql security definer set search_path = '' as $$
declare person public.profiles;
begin
  select * into person from public.profiles where username = lower(trim(name));
  if not found then raise exception 'Nobody has the username %', name; end if;
  update private.app set admin = person.id where only_row;
  return person.full_name || ' is the admin now';
end $$;

create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select admin = auth.uid() from private.app), false)
$$;

create function private.only_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only the admin can do this'; end if;
end $$;

-- Who has an account. Nothing here about where people are or what they write to each other.
create function public.admin_members()
returns table (id uuid, username text, full_name text, avatar_path text, login text,
  joined timestamptz, last_seen timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.only_admin();
  return query
    select p.id, p.username, p.full_name, case when private.knows(p.id) then p.avatar_path end,
      coalesce(nullif(u.email, '')::text, '+' || u.phone), u.created_at, s.last_seen
    from public.profiles p join auth.users u on u.id = p.id left join public.presence s on s.user_id = p.id
    order by u.created_at desc;
end $$;

create function public.admin_remove(person uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.only_admin();
  if person = auth.uid() then raise exception 'You can’t remove yourself here'; end if;
  delete from auth.users where id = person;
end $$;

create function public.admin_set_joining(open boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.only_admin();
  update private.app set joining = open where only_row;
end $$;

-- The sign-up screen asks this before there is an account.
create function public.joining_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select joining from private.app
$$;

-- Of the posts the admin can see as a friend, any can be taken down.
create policy "admin deletes" on public.posts for delete to authenticated using (public.is_admin());

revoke all on private.app from public, anon, authenticated;
revoke execute on function private.make_admin(text), private.only_admin() from public, anon, authenticated;
revoke execute on function public.is_admin(), public.admin_members(), public.admin_remove(uuid),
  public.admin_set_joining(boolean), public.joining_open() from public, anon;
grant execute on function public.is_admin(), public.admin_members(), public.admin_remove(uuid),
  public.admin_set_joining(boolean), public.joining_open() to authenticated;
grant execute on function public.joining_open() to anon;

------------------------------------------------------------------ friends

-- Everyone who creates an account becomes friends with everyone already here.
-- It happens once, when the account is made: a friend somebody removes stays removed.

create or replace function private.on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not (select joining from private.app) then raise exception 'New people can’t join right now'; end if;
  -- One at a time, so that two people who join together don't miss each other.
  perform pg_advisory_xact_lock(hashtext('xconnect signup'));
  insert into public.profiles (id, username, full_name)
    values (new.id, new.raw_user_meta_data ->> 'username', new.raw_user_meta_data ->> 'full_name');
  insert into public.presence (user_id) values (new.id);
  insert into public.friendships (requester, addressee, accepted)
    select new.id, p.id, true from public.profiles p where p.id <> new.id;
  insert into public.notifications (user_id, actor, body, link)
    select p.id, new.id, 'joined XConnect. You are friends now', '/person/' || new.id
    from public.profiles p where p.id <> new.id;
  perform private.push(p.id, 'XConnect',
      (new.raw_user_meta_data ->> 'full_name') || ' joined XConnect. You are friends now', '/person/' || new.id)
    from public.profiles p where p.id <> new.id;
  return null;
end $$;
