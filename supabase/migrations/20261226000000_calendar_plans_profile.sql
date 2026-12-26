-- Run this after 20261225000000_init.sql.

create extension if not exists pg_cron with schema pg_catalog;

-- For notifications that nobody is there to send. As everywhere, `body` completes a
-- sentence that starts with the name of `from_user`. `on_phone` is what a locked phone shows.
create function private.tell(to_user uuid, from_user uuid, body text, link text, on_phone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.notifications (user_id, actor, body, link) values (to_user, from_user, body, link);
  perform private.push(to_user, 'XConnect', on_phone, link);
end $$;

------------------------------------------------------------------ hidden calendar

-- Each celebration has its own planning chat, and only the
-- people in that chat can see the date. The person it is for is never in it.

create table public.celebrations (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null unique references public.conversations on delete cascade,
  person uuid not null references public.profiles on delete cascade,
  creator uuid not null references public.profiles on delete cascade,
  occasion text not null check (char_length(occasion) between 1 and 40),
  day date not null,
  yearly boolean not null,
  check (person <> creator)
);

alter table public.celebrations enable row level security;
create policy "people planning it" on public.celebrations for select to authenticated
  using (person <> auth.uid() and private.is_member(conversation_id));
create policy "delete own" on public.celebrations for delete to authenticated
  using (creator = auth.uid());

-- Not added to the live updates on purpose: Supabase tells everybody about a
-- deleted row, and that alone could spoil a surprise.
revoke all on public.celebrations from anon, authenticated;
grant select, delete on public.celebrations to authenticated;

-- The next time it happens, or its only date. 29 February falls back to the 28th.
create function private.next_date(day date, yearly boolean, today date) returns date
language sql immutable set search_path = '' as $$
  select case when not yearly or day >= today then day else (
    select min(d) from (
      select (day + make_interval(years => (extract(year from today) - extract(year from day))::int + n))::date as d
      from generate_series(0, 1) n) dates
    where d >= today) end
$$;

-- Everyone planning gets the name, also those who are not friends with that person.
create function public.my_celebrations()
returns table (id uuid, conversation_id uuid, name text, occasion text, next_on date, mine boolean)
language sql stable security definer set search_path = '' as $$
  select * from (
    select c.id, c.conversation_id, p.full_name, c.occasion,
      private.next_date(c.day, c.yearly, (now() at time zone 'Asia/Kolkata')::date) as next_on,
      c.creator = auth.uid()
    from public.celebrations c join public.profiles p on p.id = c.person
    where c.person <> auth.uid() and private.is_member(c.conversation_id)) mine
  where next_on >= (now() at time zone 'Asia/Kolkata')::date
  order by next_on
$$;

-- A locked phone never shows who or what a celebration is about.
create function public.start_celebration(person uuid, occasion text, day date, yearly boolean, friends uuid[])
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c uuid;
  who text;
begin
  if person = any (friends) then raise exception 'The person it''s for can''t be told'; end if;
  if exists (select 1 from unnest(friends || person) f where not private.is_friend(f)) then
    raise exception 'You can only choose friends';
  end if;
  select full_name into who from public.profiles where id = person;
  insert into public.conversations (title, is_group) values (left(occasion || ' for ' || who, 60), true)
    returning id into c;
  insert into public.conversation_members (conversation_id, user_id)
    select c, f from unnest(friends || auth.uid()) f on conflict do nothing;
  insert into public.celebrations (conversation_id, person, creator, occasion, day, yearly)
    values (c, person, auth.uid(), occasion, day, yearly);
  perform private.tell(m.user_id, auth.uid(),
      'added ' || occasion || ' for ' || who || ' to the hidden calendar', '/chat/' || c,
      'You have something new in XConnect')
    from public.conversation_members m where m.conversation_id = c and m.user_id <> auth.uid();
  return c;
end $$;

-- A week before, the day before, and on the day.
create function private.remind_celebrations(today date) returns void
language sql security definer set search_path = '' as $$
  select private.tell(m.user_id, c.creator,
      'reminds you: ' || c.occasion || ' for ' || p.full_name || ' is '
        || case left_days when 0 then 'today' when 1 then 'tomorrow' else 'in ' || left_days || ' days' end,
      '/chat/' || c.conversation_id, 'You have something new in XConnect')
  from public.celebrations c
  cross join lateral (select private.next_date(c.day, c.yearly, today) - today as left_days) n
  join public.profiles p on p.id = c.person
  join public.conversation_members m on m.conversation_id = c.conversation_id
  where left_days in (0, 1, 7) and m.user_id <> c.person
$$;

revoke execute on function public.my_celebrations(),
  public.start_celebration(uuid, text, date, boolean, uuid[]) from public, anon;
grant execute on function public.my_celebrations(),
  public.start_celebration(uuid, text, date, boolean, uuid[]) to authenticated;
revoke execute on function private.next_date(date, boolean, date), private.tell(uuid, uuid, text, text, text),
  private.remind_celebrations(date) from public, anon, authenticated;

-- 9 in the morning in India.
select cron.schedule('celebrations', '30 3 * * *',
  $$select private.remind_celebrations((now() at time zone 'Asia/Kolkata')::date)$$);

------------------------------------------------------------------ plans

-- Going somewhere together: a host, a place, a time, and the friends they invite.
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  host uuid not null references public.profiles on delete cascade,
  conversation_id uuid unique references public.conversations on delete set null,
  title text not null check (char_length(title) between 1 and 60),
  place text not null default '' check (char_length(place) <= 100),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  starts_at timestamptz not null,
  note text not null default '' check (char_length(note) <= 300),
  check ((lat is null) = (lng is null))
);
create index plans_start on public.plans (starts_at);

-- The host is in here too, for their own reminder.
create table public.plan_guests (
  plan_id uuid not null references public.plans on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  answer text not null default 'waiting' check (answer in ('waiting', 'going', 'maybe', 'no')),
  remind_minutes integer default 60 check (remind_minutes between 0 and 1440),  -- null: no reminder
  reminded boolean not null default false,
  primary key (plan_id, user_id)
);

-- Ends with the friendship, so somebody the host removed or blocked no longer
-- learns where the host is going to be.
create function private.in_plan(plan uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.plan_guests g join public.plans p on p.id = g.plan_id
    where p.id = plan and g.user_id = auth.uid() and (p.host = auth.uid() or private.is_friend(p.host)))
$$;

alter table public.plans enable row level security;
alter table public.plan_guests enable row level security;
create policy "invited" on public.plans for select to authenticated using (private.in_plan(id));
create policy "invited" on public.plan_guests for select to authenticated using (private.in_plan(plan_id));
revoke all on public.plans, public.plan_guests from anon, authenticated;
grant select on public.plans, public.plan_guests to authenticated;

create function public.invite_to_plan(plan uuid, friends uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.plans;
  f uuid;
begin
  select * into p from public.plans where id = plan and host = auth.uid();
  if p.id is null then raise exception 'Only the host can do this'; end if;
  foreach f in array friends loop
    if not private.is_friend(f) then raise exception 'You can only choose friends'; end if;
    insert into public.plan_guests (plan_id, user_id) values (plan, f) on conflict do nothing;
    if found then
      insert into public.conversation_members (conversation_id, user_id)
        select p.conversation_id, f where p.conversation_id is not null on conflict do nothing;
      perform private.notify(f, 'invited you to ' || p.title, '/plan/' || plan);
    end if;
  end loop;
end $$;

create function public.start_plan(new_title text, new_place text, new_lat double precision, new_lng double precision,
                                  new_start timestamptz, new_note text, friends uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c uuid;
  p uuid;
begin
  if new_start < now() then raise exception 'Pick a time that hasn''t passed'; end if;
  insert into public.conversations (title, is_group) values (new_title, true) returning id into c;
  insert into public.conversation_members (conversation_id, user_id) values (c, auth.uid());
  insert into public.plans (host, conversation_id, title, place, lat, lng, starts_at, note)
    values (auth.uid(), c, new_title, new_place, new_lat, new_lng, new_start, new_note) returning id into p;
  insert into public.plan_guests (plan_id, user_id, answer) values (p, auth.uid(), 'going');
  perform public.invite_to_plan(p, friends);
  return p;
end $$;

create function public.change_plan(plan uuid, new_title text, new_place text, new_lat double precision,
                                   new_lng double precision, new_start timestamptz, new_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare old public.plans;
begin
  if new_start < now() then raise exception 'Pick a time that hasn''t passed'; end if;
  select * into old from public.plans where id = plan and host = auth.uid() for update;
  if old.id is null then raise exception 'Only the host can do this'; end if;
  update public.plans set title = new_title, place = new_place, lat = new_lat, lng = new_lng,
    starts_at = new_start, note = new_note where id = plan;
  update public.conversations set title = new_title where id = old.conversation_id;
  if old.starts_at <> new_start then
    update public.plan_guests set reminded = false where plan_id = plan;
  end if;
  if (old.starts_at, old.place, old.lat, old.lng) is distinct from (new_start, new_place, new_lat, new_lng) then
    perform private.notify(g.user_id, 'changed the time or place of ' || new_title, '/plan/' || plan)
      from public.plan_guests g
      where g.plan_id = plan and g.answer <> 'no' and private.is_friend(g.user_id);
  end if;
end $$;

create function public.answer_plan(plan uuid, new_answer text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.in_plan(plan) or new_answer not in ('going', 'maybe', 'no') then
    raise exception 'This plan is gone';
  end if;
  update public.plan_guests g set answer = new_answer
    from public.plans p
    where p.id = plan and g.plan_id = plan and g.user_id = auth.uid() and p.host <> auth.uid() and g.answer <> new_answer;
  if found then
    perform private.notify(p.host,
        case new_answer when 'going' then 'is going to ' when 'maybe' then 'might come to ' else 'can''t come to ' end
          || p.title, '/plan/' || plan)
      from public.plans p where p.id = plan;
  end if;
end $$;

create function public.remind_me(plan uuid, minutes integer) returns void
language sql security definer set search_path = '' as $$
  update public.plan_guests set remind_minutes = minutes, reminded = false
  where plan_id = plan and user_id = auth.uid()
$$;

-- The chat stays, so people can still talk about it.
create function public.cancel_plan(plan uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.plans where id = plan and host = auth.uid()) then
    raise exception 'Only the host can do this';
  end if;
  perform private.notify(g.user_id, 'cancelled the plan ' || p.title, '/map')
    from public.plan_guests g join public.plans p on p.id = g.plan_id
    where p.id = plan and g.answer <> 'no' and private.is_friend(g.user_id);
  delete from public.plans where id = plan;
end $$;

create function private.remind_plans() returns void
language sql security definer set search_path = '' as $$
  with due as (
    update public.plan_guests g set reminded = true
    from public.plans p
    where p.id = g.plan_id and not g.reminded and g.answer <> 'no'
      and p.starts_at > now() and p.starts_at - make_interval(mins => g.remind_minutes) <= now()
      and (g.user_id = p.host or private.are_friends(p.host, g.user_id))
    returning g.user_id, p.host, p.id, p.title || ' is '
      || case when (p.starts_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date
           then 'today' else 'tomorrow' end
      || to_char(p.starts_at at time zone 'Asia/Kolkata', '" at "FMHH12:MI am') as what)
  select private.tell(user_id, host, 'reminds you: ' || what, '/plan/' || id, what) from due
$$;

revoke execute on function public.invite_to_plan(uuid, uuid[]),
  public.start_plan(text, text, double precision, double precision, timestamptz, text, uuid[]),
  public.change_plan(uuid, text, text, double precision, double precision, timestamptz, text),
  public.answer_plan(uuid, text), public.remind_me(uuid, integer), public.cancel_plan(uuid) from public, anon;
grant execute on function public.invite_to_plan(uuid, uuid[]),
  public.start_plan(text, text, double precision, double precision, timestamptz, text, uuid[]),
  public.change_plan(uuid, text, text, double precision, double precision, timestamptz, text),
  public.answer_plan(uuid, text), public.remind_me(uuid, integer), public.cancel_plan(uuid) to authenticated;
revoke execute on function private.in_plan(uuid), private.remind_plans() from public, anon, authenticated;
grant execute on function private.in_plan(uuid) to authenticated;

alter publication supabase_realtime add table public.plans, public.plan_guests;

-- Plans start on the hour or half hour, so every five minutes is on time.
select cron.schedule('plans', '*/5 * * * *', 'select private.remind_plans()');

------------------------------------------------------------------ personal details

-- Kept apart from profiles, which people in the same group and people with an
-- unanswered friend request can read too. These are for friends only.
create table public.profile_details (
  user_id uuid primary key default auth.uid() references public.profiles on delete cascade,
  designation text not null default '' check (char_length(designation) <= 60),
  workplace text not null default '' check (char_length(workplace) <= 60),
  education text not null default '' check (char_length(education) <= 80),
  lives_in text not null default '' check (char_length(lives_in) <= 60),
  hometown text not null default '' check (char_length(hometown) <= 60),
  birthday date check (extract(year from birthday) = 2000),  -- only day and month: the year is never asked
  blood_group text not null default '' check (blood_group in ('', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')),
  phone text not null default '' check (phone ~ '^[0-9+() -]{0,20}$'),
  emergency_name text not null default '' check (char_length(emergency_name) <= 60),
  emergency_phone text not null default '' check (emergency_phone ~ '^[0-9+() -]{0,20}$')
);
alter table public.profile_details enable row level security;
create policy "friends" on public.profile_details for select to authenticated
  using (user_id = auth.uid() or private.is_friend(user_id));
create policy "add own" on public.profile_details for insert to authenticated with check (user_id = auth.uid());
create policy "change own" on public.profile_details for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.profile_details from anon, authenticated;
grant select, insert, update on public.profile_details to authenticated;
