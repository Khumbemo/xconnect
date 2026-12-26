import * as Notifications from 'expo-notifications';
import { type Href, router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { onLive } from '@/lib/live';
import { useLook } from '@/lib/look';
import { supabase } from '@/lib/supabase';
import { translateNotice, t as translate } from '@/lib/words';

import { Txt } from './ui';

type Notice = { id: string; text: string; link: string };

/** Shows new notifications while the app is open, and opens the ones tapped outside it. */
export function Banner() {
  const [notice, setNotice] = useState<Notice>();
  const { color } = useLook();
  const { top } = useSafeAreaInsets();
  const path = usePathname();
  const open = useRef(path);
  useEffect(() => {
    open.current = path;
  }, [path]);

  useEffect(
    () =>
      onLive(async (change) => {
        if (change?.table !== 'notifications' || change.eventType !== 'INSERT') return;
        const { id, actor, body, link } = change.new;
        // A message in the chat that is open is already on the screen.
        if (body === 'sent you a message' && link === open.current) return;
        const { data } = await supabase.from('profiles').select('full_name').eq('id', actor).maybeSingle();
        // A first friend request comes from somebody we can already see, so a name is normal.
        setNotice({ id, text: `${data?.full_name ?? translate('Someone')} ${translateNotice(body)}`, link });
      }),
    [],
  );

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(undefined), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const follow = (response: Notifications.NotificationResponse | null) => {
      const link = response?.notification.request.content.data?.link;
      if (typeof link === 'string') router.push(link as Href);
    };
    follow(Notifications.getLastNotificationResponse());
    Notifications.clearLastNotificationResponse();
    const sub = Notifications.addNotificationResponseReceivedListener(follow);
    return () => sub.remove();
  }, []);

  // The empty wrapper stays, so the last notice can slide away.
  return (
    <View style={styles.wrap} pointerEvents="box-none">
      {notice && (
        <Animated.View
          key={notice.id}
          entering={FadeInUp.duration(220)}
          exiting={FadeOutUp.duration(180)}
          style={[styles.place, { top: top + 8 }]}>
          <Pressable
            accessibilityRole="alert"
            onPress={() => {
              setNotice(undefined);
              router.push(notice.link as Href);
            }}
            style={[styles.banner, { backgroundColor: color.ink }]}>
            <Txt weight="semibold" tone={color.surface}>
              {notice.text}
            </Txt>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, top: 0 },
  place: { position: 'absolute', left: 10, right: 10 },
  banner: { padding: 16, borderRadius: 14 },
});
