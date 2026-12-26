-- XConnect database.
-- Every privacy rule is enforced here, not in the app: a modified app still
-- cannot read a stranger's posts, messages or location.

create extension if not exists pg_net with schema extensions;

-- Helpers live in a schema the API does not expose.
create schema private;
grant usage on schema private to authenticated;

------------------------------------------------------------------ tables

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  full_name text not null check (char_length(full_name) between 1 and 60),
  bio text not null default '' check (char_length(bio) <= 200),
  avatar_path text,
  created_at timestamptz not null default now()
);

create table public.presence (
  user_id uuid primary key references public.profiles on delete cascade,
  last_seen timestamptz not null default now()
);

create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles on delete cascade
);

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references public.profiles on delete cascade,
  addressee uuid not null references public.profiles on delete cascade,
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  check (requester <> addressee)
);
create unique index friendships_pair on public.friendships
  (least(requester, addressee), greatest(requester, addressee));

create table public.blocks (
  blocker uuid not null references public.profiles on delete cascade,
  blocked uuid not null references public.profiles on delete cascade,
  primary key (blocker, blocked)
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references public.profiles on delete cascade,
  kind text not null default 'update' check (kind in ('update', 'safe')),
  body text not null default '' check (char_length(body) <= 2000),
  image_path text,
  created_at timestamptz not null default now(),
  check (body <> '' or image_path is not null)
);
create index posts_created on public.posts (created_at desc);

create table public.reactions (
  post_id uuid not null references public.posts on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  emoji text not null check (emoji in ('❤️', '😂', '😮', '😢', '👍')),
  primary key (post_id, user_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  author uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index comments_post on public.comments (post_id, created_at);

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references public.profiles on delete cascade,
  image_path text not null,
  caption text not null default '' check (char_length(caption) <= 200),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  title text check (char_length(title) between 1 and 60),
  is_group boolean not null default false,
  -- 'smallerid:largerid' for one-to-one chats, so each pair has only one
  pair_key text unique,
  created_at timestamptz not null default now()
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations on delete cascade,
  sender uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null default '' check (char_length(body) <= 4000),
  image_path text,
  created_at timestamptz not null default now(),
  check (body <> '' or image_path is not null)
);
create index messages_conversation on public.messages (conversation_id, created_at desc);

-- Only the latest position is kept. There is no location history.
create table public.locations (
  user_id uuid primary key references public.profiles on delete cascade,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  accuracy real,
  updated_at timestamptz not null default now()
);

create table public.location_shares (
  owner uuid not null default auth.uid() references public.profiles on delete cascade,
  viewer uuid not null references public.profiles on delete cascade,
  expires_at timestamptz,  -- null: until the owner turns it off
  primary key (owner, viewer)
);

create table public.location_requests (
  id uuid primary key default gen_random_uuid(),
  asker uuid not null references public.profiles on delete cascade,
  target uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  unique (asker, target)
);

create table public.pickups (
  id uuid primary key default gen_random_uuid(),
  requester uuid not null references public.profiles on delete cascade,
  driver uuid references public.profiles on delete set null,
  sos boolean not null default false,
  note text not null default '' check (char_length(note) <= 200),
  status text not null default 'waiting'
    check (status in ('waiting', 'coming', 'done', 'cancelled')),
  created_at timestamptz not null default now()
);

create table public.pickup_targets (
  pickup_id uuid not null references public.pickups on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  primary key (pickup_id, user_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  actor uuid not null references public.profiles on delete cascade,
  body text not null,
  link text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, created_at desc);

------------------------------------------------------------------ who may see what

create function private.is_blocked(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocks
    where (blocker = auth.uid() and blocked = other)
       or (blocker = other and blocked = auth.uid()))
$$;

create function private.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships
    where accepted and ((requester = a and addressee = b) or (requester = b and addressee = a)))
$$;

create function private.is_friend(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.are_friends(auth.uid(), other)
$$;

create function private.is_member(conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = conversation and user_id = auth.uid())
$$;

-- One-to-one chats close when the friendship ends. Groups stay open.
create function private.can_send(conversation uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_member(conversation) and (
    (select is_group from public.conversations where id = conversation)
    or exists (
      select 1 from public.conversation_members
      where conversation_id = conversation and user_id <> auth.uid() and private.is_friend(user_id)))
$$;

create function private.knows(other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select other = auth.uid() or (not private.is_blocked(other) and (
    exists (
      select 1 from public.friendships
      where (requester = auth.uid() and addressee = other)
         or (requester = other and addressee = auth.uid()))
    or exists (
      select 1 from public.conversation_members mine
      join public.conversation_members theirs using (conversation_id)
      where mine.user_id = auth.uid() and theirs.user_id = other)))
$$;

create function private.in_pickup(pickup uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
      select 1 from public.pickups p where p.id = pickup and p.requester = auth.uid())
    or exists (
      select 1 from public.pickups p
      join public.pickup_targets t on t.pickup_id = p.id
      where p.id = pickup and t.user_id = auth.uid() and private.is_friend(p.requester))
$$;

-- The one rule for location. `viewer` may see `owner` only while they are
-- friends and one of these holds:
--   * owner is sharing with viewer and the share has not expired
--   * owner asked viewer for a pickup that is still open (once somebody is
--     coming, only that person; an SOS stays visible to everyone it went to)
--   * owner is on the way to pick viewer up
create function private.location_visible(owner_id uuid, viewer_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.are_friends(owner_id, viewer_id) and (
    exists (
      select 1 from public.location_shares s
      where s.owner = owner_id and s.viewer = viewer_id
        and (s.expires_at is null or s.expires_at > now()))
    or exists (
      select 1 from public.pickups p
      join public.pickup_targets t on t.pickup_id = p.id
      where p.requester = owner_id and t.user_id = viewer_id
        and p.status in ('waiting', 'coming')
        and p.created_at > now() - interval '12 hours'
        and (p.sos or p.driver is null or p.driver = viewer_id))
    or exists (
      select 1 from public.pickups p
      where p.driver = owner_id and p.requester = viewer_id
        and p.status = 'coming'
        and p.created_at > now() - interval '12 hours'))
$$;

create function private.can_see_location(owner_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.location_visible(owner_id, auth.uid())
$$;

------------------------------------------------------------------ row level security

alter table public.profiles enable row level security;
alter table public.presence enable row level security;
alter table public.push_tokens enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.posts enable row level security;
alter table public.reactions enable row level security;
alter table public.comments enable row level security;
alter table public.stories enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.locations enable row level security;
alter table public.location_shares enable row level security;
alter table public.location_requests enable row level security;
alter table public.pickups enable row level security;
alter table public.pickup_targets enable row level security;
alter table public.notifications enable row level security;

create policy "people you know" on public.profiles for select to authenticated
  using (private.knows(id));
create policy "edit own" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "friends" on public.presence for select to authenticated
  using (user_id = auth.uid() or private.is_friend(user_id));

create policy "own friendships" on public.friendships for select to authenticated
  using (auth.uid() in (requester, addressee));
create policy "own blocks" on public.blocks for select to authenticated
  using (blocker = auth.uid());
create policy "unblock" on public.blocks for delete to authenticated
  using (blocker = auth.uid());

create policy "friends' posts" on public.posts for select to authenticated
  using (author = auth.uid() or private.is_friend(author));
create policy "write own" on public.posts for insert to authenticated
  with check (author = auth.uid());
create policy "delete own" on public.posts for delete to authenticated
  using (author = auth.uid());

-- The inner select is itself filtered by the policy on posts.
create policy "on visible posts" on public.reactions for select to authenticated
  using (exists (select 1 from public.posts where id = post_id));
create policy "react" on public.reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.posts where id = post_id));
create policy "change reaction" on public.reactions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "remove reaction" on public.reactions for delete to authenticated
  using (user_id = auth.uid());

create policy "on visible posts" on public.comments for select to authenticated
  using (not private.is_blocked(author) and exists (select 1 from public.posts where id = post_id));
create policy "comment" on public.comments for insert to authenticated
  with check (author = auth.uid() and exists (select 1 from public.posts where id = post_id));
create policy "delete own or on own post" on public.comments for delete to authenticated
  using (author = auth.uid()
    or exists (select 1 from public.posts p where p.id = post_id and p.author = auth.uid()));

create policy "friends' live stories" on public.stories for select to authenticated
  using (expires_at > now() and (author = auth.uid() or private.is_friend(author)));
create policy "write own" on public.stories for insert to authenticated
  with check (author = auth.uid());
create policy "delete own" on public.stories for delete to authenticated
  using (author = auth.uid());

create policy "members" on public.conversations for select to authenticated
  using (private.is_member(id));
create policy "members" on public.conversation_members for select to authenticated
  using (private.is_member(conversation_id));
create policy "leave" on public.conversation_members for delete to authenticated
  using (user_id = auth.uid());

create policy "members" on public.messages for select to authenticated
  using (private.is_member(conversation_id));
create policy "send" on public.messages for insert to authenticated
  with check (sender = auth.uid() and private.can_send(conversation_id));
create policy "delete own" on public.messages for delete to authenticated
  using (sender = auth.uid());

create policy "while shared" on public.locations for select to authenticated
  using (user_id = auth.uid() or private.can_see_location(user_id));

create policy "both sides" on public.location_shares for select to authenticated
  using (auth.uid() in (owner, viewer));
create policy "share with friends" on public.location_shares for insert to authenticated
  with check (owner = auth.uid() and private.is_friend(viewer));
create policy "change own" on public.location_shares for update to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid() and private.is_friend(viewer));
create policy "stop own" on public.location_shares for delete to authenticated
  using (owner = auth.uid());

create policy "both sides" on public.location_requests for select to authenticated
  using (auth.uid() in (asker, target));

create policy "people in it" on public.pickups for select to authenticated
  using (private.in_pickup(id));
create policy "people in it" on public.pickup_targets for select to authenticated
  using (private.in_pickup(pickup_id));

create policy "own" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "mark read" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Supabase grants everything by default. Take it back and give only what the
-- policies above expect.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
revoke select on public.push_tokens from authenticated;
grant update (full_name, bio, avatar_path) on public.profiles to authenticated;
grant insert (kind, body, image_path) on public.posts to authenticated;
grant insert (post_id, emoji), update (emoji) on public.reactions to authenticated;
grant insert (post_id, body) on public.comments to authenticated;
grant insert (image_path, caption) on public.stories to authenticated;
grant insert (conversation_id, body, image_path) on public.messages to authenticated;
grant insert (viewer, expires_at), update (expires_at) on public.location_shares to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.posts, public.reactions, public.comments, public.stories, public.messages,
  public.conversation_members, public.location_shares, public.blocks to authenticated;

------------------------------------------------------------------ notifications

-- Sends through Expo's push service. Text stays generic: message contents are
-- never put in a push.
create function private.push(to_user uuid, title text, body text, link text) returns void
language plpgsql security definer set search_path = '' as $$
declare payload jsonb;
begin
  select jsonb_agg(jsonb_build_object(
      'to', token, 'title', title, 'body', push.body, 'sound', 'default', 'priority', 'high',
      'channelId', 'default', 'data', jsonb_build_object('link', link)))
    into payload from public.push_tokens where user_id = to_user;
  if payload is not null then
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := payload);
  end if;
end $$;

-- `body` completes a sentence that starts with the actor's name.
create function private.notify(to_user uuid, body text, link text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if to_user = auth.uid() then return; end if;
  insert into public.notifications (user_id, actor, body, link)
    values (to_user, auth.uid(), body, link);
  perform private.push(to_user, 'XConnect',
    (select full_name from public.profiles where id = auth.uid()) || ' ' || body, link);
end $$;

create function private.on_comment() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(p.author, 'commented on your post', '/post/' || p.id)
    from public.posts p where p.id = new.post_id;
  return null;
end $$;
create trigger on_comment after insert on public.comments
  for each row execute function private.on_comment();

create function private.on_reaction() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(p.author, 'reacted ' || new.emoji || ' to your post', '/post/' || p.id)
    from public.posts p where p.id = new.post_id;
  return null;
end $$;
create trigger on_reaction after insert on public.reactions
  for each row execute function private.on_reaction();

create function private.on_safe_post() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(
      case when requester = new.author then addressee else requester end,
      'got home safe', '/post/' || new.id)
    from public.friendships where accepted and new.author in (requester, addressee);
  return null;
end $$;
create trigger on_safe_post after insert on public.posts
  for each row when (new.kind = 'safe') execute function private.on_safe_post();

create function private.on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.conversation_members set last_read_at = new.created_at
    where conversation_id = new.conversation_id and user_id = new.sender;
  perform private.push(m.user_id, p.full_name, 'Sent you a message', '/chat/' || new.conversation_id)
    from public.conversation_members m, public.profiles p
    where m.conversation_id = new.conversation_id and m.user_id <> new.sender and p.id = new.sender;
  return null;
end $$;
create trigger on_message after insert on public.messages
  for each row execute function private.on_message();

create function private.on_share() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.notify(new.viewer, 'is sharing their location with you', '/map');
  return null;
end $$;
create trigger on_share after insert on public.location_shares
  for each row execute function private.on_share();

------------------------------------------------------------------ accounts

create function private.on_signup() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, full_name)
    values (new.id, new.raw_user_meta_data ->> 'username', new.raw_user_meta_data ->> 'full_name');
  insert into public.presence (user_id) values (new.id);
  return null;
end $$;
create trigger on_signup after insert on auth.users
  for each row execute function private.on_signup();

create function public.username_free(name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where username = name)
$$;

create function public.delete_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid()
$$;

create function public.touch_presence() returns void
language sql security definer set search_path = '' as $$
  update public.presence set last_seen = now() where user_id = auth.uid()
$$;

-- A phone belongs to whoever signed in on it last.
create function public.save_push_token(new_token text) returns void
language sql security definer set search_path = '' as $$
  insert into public.push_tokens (token, user_id) values (new_token, auth.uid())
  on conflict (token) do update set user_id = excluded.user_id
$$;

create function public.drop_push_token(old_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = old_token and user_id = auth.uid()
$$;

------------------------------------------------------------------ friends

-- Exact username only, so nobody can browse the member list. The photo stays
-- hidden until one of them sends a request.
create function public.find_person(name text)
returns table (id uuid, username text, full_name text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.full_name, null from public.profiles p
  where p.username = lower(name) and p.id <> auth.uid() and not private.is_blocked(p.id)
$$;

create function public.request_friend(other uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.is_blocked(other) then raise exception 'You can''t add this person'; end if;
  -- They already asked: treat this as a yes.
  update public.friendships set accepted = true
    where requester = other and addressee = auth.uid() and not accepted;
  if found then
    perform private.notify(other, 'accepted your friend request', '/person/' || auth.uid());
    return;
  end if;
  insert into public.friendships (requester, addressee) values (auth.uid(), other)
    on conflict do nothing;
  if found then perform private.notify(other, 'sent you a friend request', '/friends'); end if;
end $$;

create function public.accept_friend(other uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.friendships set accepted = true
    where requester = other and addressee = auth.uid() and not accepted;
  if found then
    perform private.notify(other, 'accepted your friend request', '/person/' || auth.uid());
  end if;
end $$;

-- Also cancels or declines a request. Clears shares so that becoming friends
-- again later never silently switches location back on.
create function public.remove_friend(other uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.friendships
    where (requester = auth.uid() and addressee = other) or (requester = other and addressee = auth.uid());
  delete from public.location_shares
    where (owner = auth.uid() and viewer = other) or (owner = other and viewer = auth.uid());
  delete from public.location_requests
    where (asker = auth.uid() and target = other) or (asker = other and target = auth.uid());
  update public.pickups set status = 'cancelled'
    where status = 'coming'
      and ((requester = auth.uid() and driver = other) or (requester = other and driver = auth.uid()));
  delete from public.pickup_targets t using public.pickups p
    where p.id = t.pickup_id and p.status in ('waiting', 'coming')
      and ((p.requester = auth.uid() and t.user_id = other) or (p.requester = other and t.user_id = auth.uid()));
end $$;

create function public.block_person(other uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.remove_friend(other);
  insert into public.blocks (blocker, blocked) values (auth.uid(), other) on conflict do nothing;
end $$;

-- Blocked profiles are hidden, so the unblock list needs its own way to read names.
create function public.my_blocks()
returns table (id uuid, username text, full_name text, avatar_path text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username, p.full_name, null from public.blocks b
  join public.profiles p on p.id = b.blocked where b.blocker = auth.uid()
$$;

------------------------------------------------------------------ chat

create function public.start_chat(other uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  k text := least(auth.uid(), other) || ':' || greatest(auth.uid(), other);
  c uuid;
begin
  if not private.is_friend(other) then raise exception 'You can only message friends'; end if;
  insert into public.conversations (pair_key) values (k) on conflict (pair_key) do nothing;
  select id into c from public.conversations where pair_key = k;
  insert into public.conversation_members (conversation_id, user_id)
    values (c, auth.uid()), (c, other) on conflict do nothing;
  return c;
end $$;

create function public.start_group(group_title text, members uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c uuid;
begin
  if exists (select 1 from unnest(members) m where not private.is_friend(m)) then
    raise exception 'You can only add friends to a group';
  end if;
  insert into public.conversations (title, is_group) values (group_title, true) returning id into c;
  insert into public.conversation_members (conversation_id, user_id)
    select c, m from unnest(members || auth.uid()) m on conflict do nothing;
  perform private.notify(m, 'added you to ' || group_title, '/chat/' || c) from unnest(members) m;
  return c;
end $$;

create function public.mark_read(conversation uuid) returns void
language sql security definer set search_path = '' as $$
  update public.conversation_members set last_read_at = now()
  where conversation_id = conversation and user_id = auth.uid()
$$;

create function public.my_chats()
returns table (id uuid, title text, is_group boolean, other_id uuid, avatar_path text,
               last_body text, last_at timestamptz, last_mine boolean, unread bigint)
language sql stable security definer set search_path = '' as $$
  select c.id,
    case when c.is_group then c.title else o.full_name end,
    c.is_group, o.id, o.avatar_path,
    case when l.body = '' then 'Photo' else l.body end,
    coalesce(l.created_at, c.created_at),
    l.sender = auth.uid(),
    (select count(*) from public.messages u
      where u.conversation_id = c.id and u.created_at > me.last_read_at and u.sender <> auth.uid())
  from public.conversation_members me
  join public.conversations c on c.id = me.conversation_id
  left join lateral (
    select p.id, p.full_name, p.avatar_path from public.conversation_members m
    join public.profiles p on p.id = m.user_id
    where not c.is_group and m.conversation_id = c.id and m.user_id <> auth.uid() limit 1) o on true
  left join lateral (
    select body, created_at, sender from public.messages
    where conversation_id = c.id order by created_at desc limit 1) l on true
  where me.user_id = auth.uid() and (c.is_group or o.id is not null)
  order by 7 desc
$$;

------------------------------------------------------------------ location and pickups

-- Called by the phone. Returns false, and forgets the position, as soon as
-- nobody is allowed to see it, which tells the phone to stop tracking.
create function public.update_location(new_lat double precision, new_lng double precision, new_accuracy real)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.am_i_visible() then
    delete from public.locations where user_id = auth.uid();
    return false;
  end if;
  insert into public.locations (user_id, lat, lng, accuracy)
    values (auth.uid(), new_lat, new_lng, new_accuracy)
  on conflict (user_id) do update
    set lat = excluded.lat, lng = excluded.lng, accuracy = excluded.accuracy, updated_at = now();
  return true;
end $$;

create function public.am_i_visible() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.accepted and auth.uid() in (f.requester, f.addressee)
      and private.location_visible(auth.uid(),
        case when f.requester = auth.uid() then f.addressee else f.requester end))
$$;

create function public.ask_location(other uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_friend(other) then raise exception 'You can only ask friends'; end if;
  insert into public.location_requests (asker, target) values (auth.uid(), other)
    on conflict do nothing;
  if found then perform private.notify(other, 'is asking where you are', '/map'); end if;
end $$;

-- hours null means decline. Declining is silent.
create function public.answer_location(request uuid, hours integer) returns void
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  delete from public.location_requests where id = request and target = auth.uid() returning asker into who;
  if who is null or hours is null then return; end if;
  if not private.is_friend(who) then return; end if;
  insert into public.location_shares (owner, viewer, expires_at)
    values (auth.uid(), who, now() + make_interval(hours => hours))
  -- never shorten a longer share that is already running
  on conflict (owner, viewer) do update
    set expires_at = case when location_shares.expires_at is null then null
                          else greatest(location_shares.expires_at, excluded.expires_at) end;
end $$;

create function public.request_pickup(friends uuid[], pickup_note text, is_sos boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare p uuid;
begin
  if coalesce(cardinality(friends), 0) = 0 then raise exception 'Choose at least one friend'; end if;
  if exists (select 1 from unnest(friends) f where not private.is_friend(f)) then
    raise exception 'You can only ask friends';
  end if;
  -- One open request at a time.
  update public.pickups set status = 'cancelled'
    where requester = auth.uid() and status in ('waiting', 'coming');
  insert into public.pickups (requester, note, sos) values (auth.uid(), pickup_note, is_sos)
    returning id into p;
  insert into public.pickup_targets (pickup_id, user_id)
    select p, f from unnest(friends) f on conflict do nothing;
  perform private.notify(t.user_id,
      case when is_sos then 'sent an SOS. Open the map to see where they are' else 'needs a pickup' end, '/map')
    from public.pickup_targets t where t.pickup_id = p;
  return p;
end $$;

create function public.take_pickup(pickup uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  update public.pickups set driver = auth.uid(), status = 'coming'
    where id = pickup and status = 'waiting' and requester <> auth.uid()
      and created_at > now() - interval '12 hours' and private.in_pickup(id)
    returning requester into who;
  if who is null then raise exception 'Someone else is already on the way, or this was cancelled'; end if;
  perform private.notify(who, 'is on the way to you', '/map');
end $$;

-- finished: picked up. Otherwise the requester cancels the request, or the
-- driver drops out and it goes back to waiting.
create function public.end_pickup(pickup uuid, finished boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.pickups;
begin
  select * into p from public.pickups
    where id = pickup and status in ('waiting', 'coming') and auth.uid() in (requester, driver) for update;
  if p.id is null then return; end if;
  if finished then
    update public.pickups set status = 'done' where id = p.id;
  elsif p.requester = auth.uid() then
    update public.pickups set status = 'cancelled' where id = p.id;
    if p.driver is not null then perform private.notify(p.driver, 'cancelled the pickup', '/map'); end if;
  else
    update public.pickups set status = 'waiting', driver = null where id = p.id;
    perform private.notify(p.requester, 'can''t make it. Your request is open again', '/map');
  end if;
end $$;

-- Functions are executable by everyone by default. Only username_free is
-- needed before signing in.
revoke execute on all functions in schema public, private from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.username_free(text) to anon;
revoke execute on all functions in schema private from authenticated;
grant execute on function private.is_blocked(uuid), private.is_friend(uuid), private.is_member(uuid),
  private.can_send(uuid), private.knows(uuid), private.in_pickup(uuid), private.can_see_location(uuid)
  to authenticated;

------------------------------------------------------------------ photos

-- Paths: avatars/<user>/…  posts/<user>/…  stories/<user>/…  chat/<conversation>/…
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('media', 'media', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

create policy "view photos" on storage.objects for select to authenticated
  using (bucket_id = 'media' and case (storage.foldername(name))[1]
    -- not "everyone": that would let a stranger list every member's photo
    when 'avatars' then private.knows(((storage.foldername(name))[2])::uuid)
    when 'posts' then ((storage.foldername(name))[2])::uuid = auth.uid()
      or private.is_friend(((storage.foldername(name))[2])::uuid)
    when 'stories' then ((storage.foldername(name))[2])::uuid = auth.uid()
      or exists (select 1 from public.stories s where s.image_path = name)
    when 'chat' then private.is_member(((storage.foldername(name))[2])::uuid)
    else false end);

create policy "add photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and case (storage.foldername(name))[1]
    when 'avatars' then ((storage.foldername(name))[2])::uuid = auth.uid()
    when 'posts' then ((storage.foldername(name))[2])::uuid = auth.uid()
    when 'stories' then ((storage.foldername(name))[2])::uuid = auth.uid()
    when 'chat' then private.is_member(((storage.foldername(name))[2])::uuid)
    else false end);

------------------------------------------------------------------ live updates

alter publication supabase_realtime add table
  public.friendships, public.posts, public.reactions, public.comments, public.stories,
  public.messages, public.conversation_members, public.locations, public.location_shares,
  public.location_requests, public.pickups, public.notifications;

-- "Typing" signals travel on a private channel named after the conversation.
create policy "chat members listen" on realtime.messages for select to authenticated
  using (realtime.topic() like 'chat:%' and private.is_member(substr(realtime.topic(), 6)::uuid));
create policy "chat members send" on realtime.messages for insert to authenticated
  with check (realtime.topic() like 'chat:%' and private.is_member(substr(realtime.topic(), 6)::uuid));
