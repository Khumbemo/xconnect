import { router } from 'expo-router';
import { TopTabs } from 'expo-router/js-top-tabs';
import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';

import { Logo, TopBar } from '@/components/Frame';
import { TabBar } from '@/components/TabBar';
import { IconButton } from '@/components/ui';
import { useChats } from '@/lib/chats';
import { useFriends } from '@/lib/friends';
import { useLive } from '@/lib/live';
import { useLook } from '@/lib/look';
import { useMyProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

export default function TabsLayout() {
  const { t } = useLook();
  const { chats } = useChats();
  const { received } = useFriends();
  const { profile } = useMyProfile();

  const bars: Record<string, ReactNode> = {
    index: <TopBar title={<Logo />} right={<HomeButtons />} />,
    chats: <TopBar title={t('Chats')} />,
    friends: <TopBar title={t('Friends')} />,
    you: (
      <TopBar
        title={profile?.username ?? ''}
        right={<IconButton icon="settings-outline" label={t('Settings')} onPress={() => router.push('/settings')} />}
      />
    ),
  };

  return (
    <TopTabs
      tabBarPosition="bottom"
      tabBar={(props) => (
        <TabBar
          {...props}
          profile={profile}
          badges={{ chats: chats?.reduce((sum, chat) => sum + chat.unread, 0), friends: received.length }}
        />
      )}
      // A tap on a tab goes there at once. A swipe follows the finger.
      screenOptions={{ animationEnabled: false }}
      screenLayout={({ children, route }) => (
        <View style={{ flex: 1 }}>
          {bars[route.name]}
          <View style={{ flex: 1 }}>{children}</View>
        </View>
      )}>
      <TopTabs.Screen name="index" options={{ title: t('Home') }} />
      {/* On an iPhone a swipe over the map would move the map and the tab together. */}
      <TopTabs.Screen name="map" options={{ title: t('Map'), swipeEnabled: Platform.OS !== 'ios' }} />
      <TopTabs.Screen name="chats" options={{ title: t('Chats') }} />
      <TopTabs.Screen name="friends" options={{ title: t('Friends') }} />
      <TopTabs.Screen name="you" options={{ title: t('You') }} />
    </TopTabs>
  );
}

function HomeButtons() {
  const { t } = useLook();
  const { data: unread } = useLive(async () => {
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .is('read_at', null);
    return count ?? 0;
  }, ['notifications']);
  return (
    <View style={{ flexDirection: 'row' }}>
      <IconButton icon="add-circle-outline" label={t('New post')} onPress={() => router.push('/new-post')} />
      <IconButton
        icon="notifications-outline"
        label={t('Notifications')}
        badge={unread}
        onPress={() => router.push('/alerts')}
      />
    </View>
  );
}
