-- Run this after 20261227000000_friends_phone_admin.sql.

-- Messages are listed with the other notifications: one unread line per chat, the newest
-- message on top. What a message says stays in the chat.
create or replace function private.on_message() returns trigger
language plpgsql security definer set search_path = '' as $$
declare chat text := '/chat/' || new.conversation_id;
begin
  update public.conversation_members set last_read_at = new.created_at
    where conversation_id = new.conversation_id and user_id = new.sender;
  delete from public.notifications
    where link = chat and body = 'sent you a message' and read_at is null and user_id <> new.sender;
  insert into public.notifications (user_id, actor, body, link)
    select user_id, new.sender, 'sent you a message', chat from public.conversation_members
    where conversation_id = new.conversation_id and user_id <> new.sender;
  perform private.push(m.user_id, p.full_name, 'Sent you a message', chat)
    from public.conversation_members m, public.profiles p
    where m.conversation_id = new.conversation_id and m.user_id <> new.sender and p.id = new.sender;
  return null;
end $$;

-- Reading the chat also reads its notification.
create or replace function public.mark_read(conversation uuid) returns void
language sql security definer set search_path = '' as $$
  update public.conversation_members set last_read_at = now()
  where conversation_id = conversation and user_id = auth.uid();
  update public.notifications set read_at = now()
  where user_id = auth.uid() and link = '/chat/' || conversation and read_at is null;
$$;
