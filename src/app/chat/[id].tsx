import type { RealtimeChannel } from '@supabase/supabase-js';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBarHeight } from '@/components/Frame';
import { Wallpaper } from '@/components/Wallpaper';
import { Avatar, Field, IconButton, Photo, Press, Sheet, Status, Txt } from '@/components/ui';
import { ago, clock } from '@/lib/format';
import { useLive } from '@/lib/live';
import { themed, useLook } from '@/lib/look';
import { pickPhoto, uploadPhoto } from '@/lib/photos';
import { attempt, confirm } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';
import type { Message, Person } from '@/lib/types';

type Details = {
  title: string | null;
  is_group: boolean;
  members: { last_read_at: string; user_id: string; person: Person | null }[];
};

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMyId();
  const { color, t, wallpaper } = useLook();
  const styles = useStyles();
  const [opened] = useState(Date.now);
  const headerHeight = useBarHeight();
  const { bottom } = useSafeAreaInsets();
  const [limit, setLimit] = useState(50);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  const {
    data: messages,
    error,
    reload,
  } = useLive(
    async () =>
      (await must(
        supabase
          .from('messages')
          .select('id, sender, body, image_path, created_at')
          .eq('conversation_id', id)
          .order('created_at', { ascending: false })
          .limit(limit),
      )) as Message[],
    ['messages'],
    [id, limit],
  );
  const { data: details } = useLive(
    async () =>
      (await must(
        supabase
          .from('conversations')
          .select(
            `title, is_group, members:conversation_members(last_read_at, user_id,
            person:profiles!conversation_members_user_id_fkey(id, username, full_name, avatar_path))`,
          )
          .eq('id', id)
          .single(),
      )) as unknown as Details,
    ['conversation_members'],
    [id],
  );

  const others = details?.members.filter((m) => m.user_id !== me) ?? [];
  const nameOf = (userId: string) =>
    others.find((m) => m.user_id === userId)?.person?.full_name.split(' ')[0] ?? t('Someone');
  const name = details
    ? details.is_group
      ? (details.title ?? '')
      : (others[0]?.person?.full_name ?? t('Someone'))
    : '';
  const newest = messages?.[0];
  const { typing, sendTyping } = useTyping(id, me, newest);

  useEffect(() => {
    if (newest && newest.sender !== me) supabase.rpc('mark_read', { conversation: id }).then();
  }, [newest, me, id]);

  const send = (message: { body?: string; image_path?: string }) =>
    must(supabase.from('messages').insert({ conversation_id: id, ...message })).then(reload);

  const seenBy = newest?.sender === me ? others.filter((m) => m.last_read_at >= newest.created_at) : [];

  if (error && !messages)
    return (
      <Sheet>
        <Status error={error} title="" />
      </Sheet>
    );
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: name,
          headerTitle: () =>
            !!name && (
              <View
                accessible
                accessibilityRole="header"
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar name={name} path={details?.is_group ? null : others[0]?.person?.avatar_path} size={32} />
                <Txt weight="semibold" numberOfLines={1} style={{ flex: 1, fontSize: 16 }}>
                  {name}
                </Txt>
              </View>
            ),
          headerRight: () =>
            details?.is_group && (
              <IconButton
                icon="exit-outline"
                label={t('Leave group')}
                onPress={() =>
                  confirm(t('Leave this group?'), t('You won’t get its messages any more.'), t('Leave'), () =>
                    attempt(async () => {
                      await must(
                        supabase.from('conversation_members').delete().match({ conversation_id: id, user_id: me }),
                      );
                      router.back();
                    }),
                  )
                }
              />
            ),
        }}
      />
      <Sheet>
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <Wallpaper name={wallpaper} color={color} />
          <FlatList
            inverted
            data={messages}
            keyExtractor={(message) => message.id}
            contentContainerStyle={{ padding: 12, gap: 4 }}
            onEndReached={() => messages && messages.length === limit && setLimit(limit + 50)}
            ListHeaderComponent={
              typing.length || seenBy.length ? (
                <Txt
                  size="small"
                  tone={color.ink}
                  style={{ paddingHorizontal: 6, textAlign: typing.length ? 'left' : 'right' }}>
                  {typing.length
                    ? t('{names} typing…', { names: typing.map(nameOf).join(', ') })
                    : details?.is_group
                      ? t('Seen by {names}', { names: seenBy.map((m) => nameOf(m.user_id)).join(', ') })
                      : t('Seen')}
                </Txt>
              ) : undefined
            }
            renderItem={({ item, index }) => {
              const mine = item.sender === me;
              const before = messages?.[index + 1];
              const pause = !before || Date.parse(item.created_at) - Date.parse(before.created_at) > 30 * 60000;
              return (
                <Animated.View entering={Date.parse(item.created_at) > opened ? FadeInDown.duration(220) : undefined}>
                  {pause && (
                    <Txt size="small" tone={color.ink} style={{ textAlign: 'center', paddingVertical: 10 }}>
                      {Date.now() - Date.parse(item.created_at) < 86400000
                        ? clock(item.created_at)
                        : ago(item.created_at)}
                    </Txt>
                  )}
                  <Pressable
                    onLongPress={() =>
                      mine &&
                      confirm(t('Delete this message?'), t('It’s removed for everyone in the chat.'), t('Delete'), () =>
                        attempt(async () => {
                          await must(supabase.from('messages').delete().eq('id', item.id));
                          reload();
                        }),
                      )
                    }
                    style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                    {!mine && details?.is_group && (
                      <Txt size="small" weight="semibold" tone={color.brandText}>
                        {nameOf(item.sender)}
                      </Txt>
                    )}
                    {item.image_path && <Photo path={item.image_path} style={styles.photo} />}
                    {!!item.body && <Txt tone={mine ? color.onBrand : color.ink}>{item.body}</Txt>}
                  </Pressable>
                </Animated.View>
              );
            }}
          />
        </View>
        <View style={[styles.bar, { paddingBottom: Math.max(bottom, 8) }]}>
          <IconButton
            icon="image-outline"
            label={t('Send a photo')}
            onPress={() =>
              attempt(async () => {
                const photo = await pickPhoto('library');
                if (photo) await send({ image_path: await uploadPhoto(`chat/${id}`, photo) });
              })
            }
          />
          <View style={{ flex: 1 }}>
            <Field
              placeholder={t('Message')}
              value={text}
              multiline
              rows={1}
              style={{ borderRadius: 23 }}
              maxLength={4000}
              onChangeText={(next) => {
                setText(next);
                sendTyping();
              }}
            />
          </View>
          <Press
            accessibilityRole="button"
            accessibilityLabel={t('Send')}
            disabled={!text.trim() || sending}
            onPress={async () => {
              setSending(true);
              setText('');
              const sent = await attempt(() => send({ body: text.trim() }));
              if (!sent) setText((typed) => text + typed);
              setSending(false);
            }}
            style={styles.send}>
            <Txt weight="semibold" tone={text.trim() && !sending ? color.brandText : color.muted}>
              {t('Send')}
            </Txt>
          </Press>
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

/** Who is typing right now. Signals only reach members of the chat and are never stored. */
function useTyping(chat: string, me: string, newest?: Message) {
  const [typing, setTyping] = useState<string[]>([]);
  const channel = useRef<RealtimeChannel>(undefined);
  const lastSent = useRef(0);

  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const drop = (who: string) => setTyping((now) => now.filter((id) => id !== who));
    const current = supabase
      .channel(`chat:${chat}`, { config: { private: true } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        const who = payload.who as string;
        setTyping((now) => (now.includes(who) ? now : [...now, who]));
        clearTimeout(timers.get(who));
        timers.set(
          who,
          setTimeout(() => drop(who), 4000),
        );
      })
      .subscribe();
    channel.current = current;
    return () => {
      timers.forEach(clearTimeout);
      supabase.removeChannel(current);
    };
  }, [chat]);

  // Their message has arrived, so they are done typing it.
  useEffect(() => {
    if (newest) setTyping((now) => now.filter((id) => id !== newest.sender));
  }, [newest]);

  const sendTyping = () => {
    if (Date.now() - lastSent.current < 2000) return;
    lastSent.current = Date.now();
    if (channel.current?.state === 'joined') {
      channel.current.send({ type: 'broadcast', event: 'typing', payload: { who: me } });
    }
  };
  return { typing, sendTyping };
}

const useStyles = themed((color) => ({
  bubble: { maxWidth: '78%', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 9, gap: 2 },
  mine: { alignSelf: 'flex-end', backgroundColor: color.brand },
  theirs: { alignSelf: 'flex-start', backgroundColor: color.dark ? color.ground : color.surface },
  photo: { width: 220, height: 220, borderRadius: 14, backgroundColor: color.line },
  bar: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 6, paddingTop: 8 },
  send: { height: 46, paddingHorizontal: 12, justifyContent: 'center' },
}));
