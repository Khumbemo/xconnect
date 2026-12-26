-- Privacy checks. Runs in one transaction and leaves nothing behind.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/privacy.sql
\set QUIET 1
begin;
create schema test_x;

create function test_x.become(who uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', who::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', who, 'role', 'authenticated')::text, true);
end $$;
create function test_x.ok(passed boolean, label text) returns void language plpgsql as $$
begin
  if passed is not true then raise exception 'FAILED: %', label; end if;
  raise notice 'ok  %', label;
end $$;
create function test_x.denied(statement text, label text) returns void language plpgsql as $$
begin
  begin execute statement;
  exception when others then raise notice 'ok  %', label; return; end;
  raise exception 'FAILED (was allowed): %', label;
end $$;
grant usage on schema test_x to anon, authenticated;

-- a = Asha, d = Dev, m = Mira (friends of Asha), x = stranger
\set a '''00000000-0000-4000-8000-00000000000a'''
\set d '''00000000-0000-4000-8000-00000000000d'''
\set m '''00000000-0000-4000-8000-00000000000c'''
\set x '''00000000-0000-4000-8000-00000000000f'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:a, 'a@test.dev', '{"username":"asha_t","full_name":"Asha"}'),
  (:d, 'd@test.dev', '{"username":"dev_t","full_name":"Dev"}'),
  (:m, 'm@test.dev', '{"username":"mira_t","full_name":"Mira"}'),
  (:x, 'x@test.dev', '{"username":"stranger_t","full_name":"Stranger"}');

-- joining
select test_x.ok((select count(*) = 6 from friendships
    where accepted and requester in (:a, :d, :m, :x) and addressee in (:a, :d, :m, :x)),
  'everyone who joins is friends with everyone already here');
select test_x.ok((select count(*) = 3 from notifications
    where user_id = :a and actor in (:d, :m, :x) and body like 'joined XConnect%'), 'and the others are told');
set local role authenticated;
select test_x.become(:a);
select remove_friend(:x);
select test_x.ok(not private.is_friend(:x), 'a friend can be removed');
reset role;
update auth.users set last_sign_in_at = now() where id = :x;
insert into auth.users (id, phone, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000ee', '910000000001', '{"username":"phone_t","full_name":"Phone"}');
select test_x.ok(not private.are_friends(:a, :x), 'and stays removed when they sign in again or somebody else joins');
select test_x.ok(private.are_friends(:a, '00000000-0000-4000-8000-0000000000ee'), 'joining with a phone number works the same');
delete from auth.users where id = '00000000-0000-4000-8000-0000000000ee';
-- the admin
select test_x.ok(not is_admin(), 'nobody is the admin until the SQL editor says so');
set local role authenticated;
select test_x.become(:a);
select test_x.denied($$select private.make_admin('asha_t')$$, 'nobody can make themselves the admin');
select test_x.denied($$select * from private.app$$, 'or read who it is');
select test_x.denied($$update private.app set joining = false$$, 'or change it');
reset role;
select private.make_admin('Asha_T');
select test_x.denied($$select private.make_admin('nobody_t')$$, 'a wrong username makes nobody the admin');
select test_x.denied($$insert into private.app (only_row) values (false)$$, 'there can only be one admin');
insert into posts (id, author, body) values ('00000000-0000-4000-8000-0000000000e1', :d, 'one'), ('00000000-0000-4000-8000-0000000000e2', :x, 'two');
set local role authenticated;
select test_x.become(:d);
select test_x.ok(not is_admin(), 'somebody else is not the admin');
select test_x.denied($$select * from admin_members()$$, 'they can’t list the members');
select test_x.denied($$select admin_remove('00000000-0000-4000-8000-00000000000c')$$, 'they can’t remove anybody');
select test_x.denied($$select admin_set_joining(false)$$, 'they can’t close joining');
delete from posts where id = '00000000-0000-4000-8000-0000000000e2';
select test_x.ok((select count(*) = 1 from posts where id = '00000000-0000-4000-8000-0000000000e2'), 'they can’t delete a post of somebody else');
select test_x.become(:a);
select test_x.ok(is_admin(), 'the admin is');
select test_x.ok((select count(*) = 4 from admin_members() where id in (:a, :d, :m, :x)), 'and lists every member, friend or not');
select test_x.ok((select login = 'd@test.dev' from admin_members() where id = :d), 'with how they sign in');
delete from posts where id in ('00000000-0000-4000-8000-0000000000e1', '00000000-0000-4000-8000-0000000000e2');
select test_x.denied('select admin_remove(' || quote_literal(:a) || ')', 'the admin can’t remove themselves by mistake');
select admin_set_joining(false);
select test_x.ok((select count(*) = 0 from locations) and (select count(*) = 0 from messages), 'being the admin shows no location or message');
reset role;
select test_x.ok((select count(*) = 0 from posts where id = '00000000-0000-4000-8000-0000000000e1'), 'the admin deletes a post');
select test_x.ok((select count(*) = 1 from posts where id = '00000000-0000-4000-8000-0000000000e2'), 'but not one of somebody who is not a friend');
set local role anon;
select test_x.denied('select admin_members()', 'signed out: no list');
select test_x.denied('select is_admin()', 'signed out: not even the question');
select test_x.ok(not joining_open(), 'signed out: joining is closed');
reset role;
select test_x.denied($$insert into auth.users (id, phone, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000ef', '910000000002', '{"username":"late_t","full_name":"Late"}')$$, 'nobody can join while it is closed');
set local role authenticated;
select test_x.become(:a);
select admin_set_joining(true);
reset role;
insert into auth.users (id, phone, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000ef', '910000000002', '{"username":"late_t","full_name":"Late"}');
set local role authenticated;
select admin_remove('00000000-0000-4000-8000-0000000000ef');
reset role;
select test_x.ok((select count(*) = 0 from profiles where username = 'late_t'), 'the admin removes an account');
delete from posts; update private.app set admin = null;
-- The rest is about people who choose their friends one by one.
delete from friendships; delete from notifications;

set local role authenticated;

-- friends
select test_x.become(:a);
select request_friend(:d), request_friend(:m);
select test_x.ok(not private.is_friend(:d), 'a request alone does not make a friendship');
select test_x.denied($$update friendships set accepted = true$$, 'cannot accept your own request directly');
select accept_friend(:d);
select test_x.ok(not private.is_friend(:d), 'cannot accept your own request through the function');
select test_x.become(:d); select accept_friend(:a);
select test_x.become(:m); select accept_friend(:a);
select test_x.ok(private.is_friend(:a), 'accepting makes a friendship');
select test_x.become(:x);
select test_x.ok((select count(*) = 1 from profiles), 'a stranger can only read their own profile');
select test_x.ok((select count(*) = 1 from find_person('ASHA_T')), 'exact username search works');
select test_x.ok((select count(*) = 0 from find_person('asha')), 'partial username finds nobody');
select test_x.ok((select count(*) = 0 from friendships), 'a stranger cannot see who is friends with whom');

-- personal details
select test_x.become(:a);
insert into profile_details (designation, phone) values ('Teacher', '+91 1');
insert into profile_details (user_id, designation, birthday) values (:a, 'Head teacher', '2000-02-29')
  on conflict (user_id) do update set user_id = excluded.user_id, designation = excluded.designation, birthday = excluded.birthday;
select test_x.denied($$update profile_details set birthday = '1998-02-28'$$, 'a year of birth is never kept');
select test_x.denied($$insert into profile_details (user_id, phone) values ('00000000-0000-4000-8000-00000000000d', '1')$$, 'cannot fill in somebody else''s details');
select test_x.become(:d);
select test_x.ok((select designation = 'Head teacher' and phone = '+91 1' from profile_details), 'a friend sees the personal details');
update profile_details set phone = '666';
select test_x.ok((select phone = '+91 1' from profile_details), 'a friend cannot change them');
select test_x.become(:x);
select request_friend(:a);
select test_x.ok((select count(*) = 1 from profiles where id = :a) and (select count(*) = 0 from profile_details), 'a request alone shows the profile, not the personal details');
select remove_friend(:a);

-- posts
select test_x.become(:a);
insert into posts (body) values ('hello');
insert into stories (image_path) values ('stories/x/1.jpg');
select test_x.denied($$insert into posts (author, body) values ('00000000-0000-4000-8000-00000000000d', 'fake')$$, 'cannot post as someone else');
select test_x.become(:d);
select test_x.ok((select count(*) = 1 from posts), 'a friend sees the post');
select test_x.ok((select count(*) = 1 from stories), 'a friend sees the story');
insert into comments (post_id, body) select id, 'hi' from posts;
insert into reactions (post_id, emoji) select id, '❤️' from posts;
delete from posts;
select test_x.ok((select count(*) = 1 from posts), 'a friend cannot delete the post');
select test_x.become(:x);
select test_x.ok((select count(*) = 0 from posts), 'a stranger sees no posts');
select test_x.ok((select count(*) = 0 from stories), 'a stranger sees no stories');
select test_x.ok((select count(*) = 0 from comments), 'a stranger sees no comments');
select test_x.become(:a);
select test_x.ok((select count(*) = 5 from notifications), 'Asha is told about 2 accepts, a request, a comment and a reaction');
select test_x.denied($$select * from push_tokens$$, 'push tokens cannot be read');

-- chat
select set_config('test.chat', start_chat(:d)::text, true);
insert into messages (conversation_id, body) values (current_setting('test.chat')::uuid, 'secret');
insert into messages (conversation_id, body) values (current_setting('test.chat')::uuid, 'secret two');
-- now() does not move inside a transaction, so backdate the read marker
reset role;
update public.conversation_members set last_read_at = now() - interval '1 minute' where user_id = :d;
set local role authenticated;
select test_x.become(:d);
select test_x.ok((select unread = 2 and title = 'Asha' from my_chats()), 'Dev has two unread messages from Asha');
select test_x.ok((select count(*) = 1 from notifications where body = 'sent you a message' and actor = :a and read_at is null), 'and one line about them in the notifications');
select mark_read(current_setting('test.chat')::uuid);
select test_x.ok((select unread = 0 from my_chats()) and not exists (select 1 from notifications where body = 'sent you a message' and read_at is null), 'reading the chat reads the notification');
select test_x.ok(start_chat(:a) = current_setting('test.chat')::uuid, 'both people open the same chat');
select test_x.become(:m);
select test_x.ok((select count(*) = 0 from messages), 'another friend cannot read the chat');
select test_x.ok(not exists (select 1 from notifications where body = 'sent you a message'), 'and is not told about it');
select test_x.denied($$insert into messages (conversation_id, body) values (current_setting('test.chat')::uuid, 'x')$$, 'another friend cannot write in the chat');
select test_x.denied($$select start_chat('00000000-0000-4000-8000-00000000000d')$$, 'cannot message somebody who is not a friend');
select test_x.denied($$select start_group('g', array['00000000-0000-4000-8000-00000000000d'::uuid])$$, 'cannot add a non-friend to a group');

-- hidden calendar: Asha plans for Dev with Mira
select test_x.become(:a);
select test_x.denied($$select start_celebration('00000000-0000-4000-8000-00000000000d', 'Birthday', current_date, true, array['00000000-0000-4000-8000-00000000000d'::uuid])$$, 'the person it is for cannot be told');
select test_x.denied($$select start_celebration('00000000-0000-4000-8000-00000000000f', 'Birthday', current_date, true, '{}')$$, 'cannot plan for a stranger');
select test_x.denied($$select start_celebration('00000000-0000-4000-8000-00000000000d', 'Birthday', current_date, true, array['00000000-0000-4000-8000-00000000000f'::uuid])$$, 'cannot tell a stranger');
select set_config('test.plan', start_celebration(:d, 'Birthday', date '2024-02-29', true, array[:m]::uuid[])::text, true);
insert into messages (conversation_id, body) values (current_setting('test.plan')::uuid, 'cake?');
reset role;
select test_x.ok(private.next_date('2024-02-29', true, '2027-01-01') = '2027-02-28'
  and private.next_date('2024-02-29', true, '2027-03-01') = '2028-02-29'
  and private.next_date('2026-12-30', true, '2027-01-02') = '2027-12-30'
  and private.next_date('2026-12-30', false, '2027-01-02') = '2026-12-30', 'yearly dates come round again');
select private.remind_celebrations('2027-02-21'), private.remind_celebrations('2027-02-24'),
  private.remind_celebrations('2027-02-27'), private.remind_celebrations('2027-02-28');
set local role authenticated;
select test_x.become(:m);
select test_x.ok((select name = 'Dev' and not mine from my_celebrations()), 'Mira sees the celebration');
select test_x.ok((select count(*) = 1 from messages), 'Mira is in the planning chat');
select test_x.ok((select array_agg(body order by body) = array['added Birthday for Dev to the hidden calendar', 'reminds you: Birthday for Dev is in 7 days',
  'reminds you: Birthday for Dev is today', 'reminds you: Birthday for Dev is tomorrow'] collate "C"
  from (select body collate "C" as body from notifications where body like '%Birthday%') n), 'Mira is told, then reminded three times');
delete from celebrations;
select test_x.ok((select count(*) = 1 from celebrations), 'Mira cannot delete it');
select test_x.become(:d);
select test_x.ok((select count(*) = 0 from celebrations) and (select count(*) = 0 from my_celebrations()), 'Dev sees no celebration');
select test_x.ok(not exists (select 1 from conversations where id = current_setting('test.plan')::uuid)
  and not exists (select 1 from messages where conversation_id = current_setting('test.plan')::uuid)
  and not exists (select 1 from conversation_members where conversation_id = current_setting('test.plan')::uuid)
  and not exists (select 1 from my_chats() where id = current_setting('test.plan')::uuid), 'Dev sees no planning chat');
select test_x.ok(not exists (select 1 from notifications where body like '%Birthday%'), 'Dev is told nothing');
select test_x.denied($$insert into conversation_members (conversation_id, user_id) values (current_setting('test.plan')::uuid, '00000000-0000-4000-8000-00000000000d')$$, 'Dev cannot join the planning chat');
select test_x.denied($$select private.remind_celebrations(current_date)$$, 'the app cannot send reminders');
select test_x.become(:a);
delete from celebrations;
select test_x.ok((select count(*) = 0 from celebrations), 'Asha can delete it');

-- plans: Asha hosts, first Dev is invited, later Mira
select test_x.become(:a);
select test_x.denied($$select start_plan('Tea', '', null, null, now() - interval '1 hour', '', '{}')$$, 'a plan cannot start in the past');
select test_x.denied($$select start_plan('Tea', '', null, null, now() + interval '1 hour', '', array['00000000-0000-4000-8000-00000000000f'::uuid])$$, 'cannot invite a stranger');
select set_config('test.outing', start_plan('Tea', 'Viewpoint', 25.6, 94.1, now() + interval '30 minutes', '', array[:d]::uuid[])::text, true);
select test_x.become(:m);
select test_x.ok((select count(*) = 0 from plans) and (select count(*) = 0 from plan_guests), 'a friend who was not invited sees no plan');
select test_x.denied($$select answer_plan(current_setting('test.outing')::uuid, 'going')$$, 'and cannot say they are going');
select test_x.become(:d);
select test_x.ok((select title = 'Tea' from plans) and exists (select 1 from notifications where body = 'invited you to Tea'), 'Dev is invited and sees the plan');
select test_x.denied($$select invite_to_plan(current_setting('test.outing')::uuid, '{}')$$, 'a guest cannot invite');
select test_x.denied($$select cancel_plan(current_setting('test.outing')::uuid)$$, 'a guest cannot cancel');
select test_x.denied($$select change_plan(current_setting('test.outing')::uuid, 'x', '', null, null, now() + interval '1 day', '')$$, 'a guest cannot change it');
select test_x.denied($$update plan_guests set answer = 'no'$$, 'nobody can answer for somebody else');
select answer_plan(current_setting('test.outing')::uuid, 'going');
select test_x.become(:a);
select test_x.ok(exists (select 1 from notifications where body = 'is going to Tea'), 'the host hears that Dev is going');
select invite_to_plan(current_setting('test.outing')::uuid, array[:d, :m]::uuid[]);
select test_x.become(:m);
select test_x.ok((select count(*) = 3 from plan_guests), 'Mira is invited later and sees who else is');
select answer_plan(current_setting('test.outing')::uuid, 'no');
reset role; select private.remind_plans(), private.remind_plans(); set local role authenticated;
select test_x.ok(not exists (select 1 from notifications where body like 'reminds you: Tea%'), 'no reminder for somebody who is not coming');
select test_x.become(:d);
select test_x.ok((select count(*) = 1 from notifications where body like 'reminds you: Tea is to% at %'), 'Dev is reminded once');
select test_x.ok((select count(*) = 1 from notifications where body = 'invited you to Tea'), 'and was invited once');
select remind_me(current_setting('test.outing')::uuid, null);
select test_x.become(:a);
select change_plan(current_setting('test.outing')::uuid, 'Tea', 'Viewpoint', 25.6, 94.1, now() + interval '50 minutes', '');
reset role; select private.remind_plans(); set local role authenticated;
select test_x.ok((select count(*) = 2 from notifications where body like 'reminds you: Tea%'), 'a new time brings a new reminder');
select test_x.become(:d);
select test_x.ok((select count(*) = 1 from notifications where body like 'reminds you: Tea%')
  and exists (select 1 from notifications where body = 'changed the time or place of Tea'), 'Dev switched reminders off, but hears about the change');

-- location: sharing
select test_x.become(:a);
select test_x.ok(not update_location(10, 20, 5), 'the phone is told to stop when nobody may look');
select test_x.ok((select count(*) = 0 from locations), 'and nothing is stored');
insert into location_shares (viewer, expires_at) values (:d, now() + interval '1 hour');
select test_x.denied($$insert into location_shares (viewer) values ('00000000-0000-4000-8000-00000000000f')$$, 'cannot share with a stranger');
select test_x.ok(update_location(10, 20, 5), 'the phone keeps going while shared');
select test_x.become(:d);
select test_x.ok((select lat = 10 from locations where user_id = :a), 'the chosen friend sees the location');
select test_x.denied($$insert into location_shares (owner, viewer) values ('00000000-0000-4000-8000-00000000000a', '00000000-0000-4000-8000-00000000000d')$$, 'cannot switch on someone else''s sharing');
update location_shares set expires_at = null;
select test_x.ok((select expires_at is not null from location_shares), 'the viewer cannot extend a share');
select test_x.become(:m);
select test_x.ok((select count(*) = 0 from locations), 'a friend who was not chosen sees nothing');
select test_x.become(:a);
update location_shares set expires_at = now() - interval '1 second';
select test_x.become(:d);
select test_x.ok((select count(*) = 0 from locations), 'an expired share shows nothing');
select test_x.become(:a);
select test_x.ok(not update_location(11, 21, 5), 'the phone stops after expiry');
delete from location_shares;

-- location: asking
select test_x.become(:d); select ask_location(:a);
select test_x.ok((select count(*) = 0 from location_shares), 'asking alone shares nothing');
select answer_location(id, 1) from location_requests;
select test_x.ok((select count(*) = 0 from location_shares), 'cannot answer your own request');
select test_x.become(:a); select answer_location(id, 1) from location_requests;
select test_x.ok((select viewer = :d from location_shares), 'answering starts a share');
delete from location_shares;

-- pickup
select set_config('test.pickup', request_pickup(array[:d, :m]::uuid[], 'At the station', false)::text, true);
select test_x.ok(update_location(12, 22, 5), 'asking for a pickup turns the location on');
select test_x.become(:x);
select test_x.ok((select count(*) = 0 from pickups) and (select count(*) = 0 from locations), 'a stranger sees no pickup');
select test_x.denied($$select take_pickup(current_setting('test.pickup')::uuid)$$, 'a stranger cannot take it');
select test_x.become(:m);
select test_x.ok((select count(*) = 1 from locations), 'everyone asked sees where Asha is while waiting');
select test_x.become(:d);
select take_pickup(current_setting('test.pickup')::uuid);
select test_x.ok(update_location(13, 23, 5), 'the driver''s location turns on');
select test_x.ok((select count(*) = 1 from locations where user_id = :a), 'the driver sees Asha');
select test_x.become(:m);
select test_x.ok((select count(*) = 0 from locations), 'once Dev is coming, Mira no longer sees Asha');
select test_x.denied($$select take_pickup(current_setting('test.pickup')::uuid)$$, 'only one person can take it');
select test_x.become(:a);
select test_x.ok((select lat = 13 from locations where user_id = :d), 'Asha sees Dev approaching');
select test_x.become(:d); select end_pickup(current_setting('test.pickup')::uuid, false);
select test_x.ok((select status = 'waiting' and driver is null from pickups), 'dropping out reopens the request');
select take_pickup(current_setting('test.pickup')::uuid);
select end_pickup(current_setting('test.pickup')::uuid, true);
select test_x.ok((select count(*) = 0 from locations where user_id = :a), 'after pickup, Dev no longer sees Asha');
select test_x.become(:a);
select test_x.ok((select count(*) = 0 from locations where user_id = :d), 'after pickup, Asha no longer sees Dev');

-- SOS
select set_config('test.pickup', request_pickup(array[:d, :m]::uuid[], '', true)::text, true);
select update_location(14, 24, 5);
select test_x.become(:d); select take_pickup(current_setting('test.pickup')::uuid);
select test_x.become(:m);
select test_x.ok((select count(*) = 1 from locations where user_id = :a), 'an SOS stays visible to everyone it went to');

-- unfriending and blocking
select test_x.become(:a);
insert into location_shares (viewer) values (:m);
select remove_friend(:m);
select test_x.become(:m);
select test_x.ok((select count(*) = 0 from locations), 'an ex-friend sees no location, even during an SOS');
select test_x.ok((select count(*) = 0 from posts where author = :a), 'an ex-friend sees no posts');
select test_x.ok((select count(*) = 0 from profile_details), 'an ex-friend sees no personal details');
select test_x.ok((select count(*) = 0 from plans) and (select count(*) = 0 from plan_guests), 'an ex-friend sees no plans');
select request_friend(:a); select test_x.become(:a); select accept_friend(:m);
select test_x.ok((select count(*) = 0 from location_shares), 'becoming friends again does not bring the old share back');
select block_person(:d);
select test_x.become(:d);
select test_x.ok((select count(*) = 0 from find_person('asha_t')), 'a blocked person cannot find you');
select test_x.denied($$select request_friend('00000000-0000-4000-8000-00000000000a')$$, 'a blocked person cannot request you');
select test_x.ok((select count(*) = 0 from locations where user_id = :a), 'a blocked person sees no location');
select test_x.ok((select count(*) = 0 from plans), 'a blocked person sees no plans');
select test_x.denied($$insert into messages (conversation_id, body) values (current_setting('test.chat')::uuid, 'x')$$, 'a blocked person cannot message you');

-- photos
select test_x.become(:a);
insert into storage.objects (bucket_id, name) values
  ('media', 'posts/' || :a || '/1.jpg'), ('media', 'avatars/' || :a || '/1.jpg');
select test_x.denied($$insert into storage.objects (bucket_id, name) values ('media', 'posts/00000000-0000-4000-8000-00000000000d/1.jpg')$$, 'cannot upload into someone else''s folder');
select test_x.become(:m);
select test_x.ok((select count(*) = 1 from storage.objects where bucket_id = 'media' and name like 'posts/' || :a || '/%'), 'a friend can open the photo');
select test_x.ok((select count(*) = 1 from storage.objects where bucket_id = 'media' and name like 'avatars/' || :a || '/%'), 'a friend can open the profile photo');
select test_x.become(:x);
select test_x.ok((select count(*) = 0 from storage.objects where bucket_id = 'media'), 'a stranger can open or list no photos at all, profile photos included');

-- signed out
reset role; set local role anon;
select test_x.denied($$select * from public.profiles$$, 'signed-out visitors can read nothing');
select test_x.denied($$select public.find_person('asha_t')$$, 'signed-out visitors cannot search');

reset role;
select test_x.become(:a);
set local role authenticated;
select delete_account();
reset role;
select test_x.ok(not exists (select 1 from public.profiles where id = :a), 'deleting an account removes everything');
rollback;
