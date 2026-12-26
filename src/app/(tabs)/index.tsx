import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useScrollToTop } from 'expo-router';
import { useCallback, useId, useRef, useState } from 'react';
import {
  BackHandler,
  FlatList,
  type FlatListInstance,
  Pressable,
  RefreshControl,
  ScrollView,
  ToastAndroid,
  View,
} from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';

import { PickupSign } from '@/components/PickupSign';
import { PostCard } from '@/components/PostCard';
import { useTabBarSpace } from '@/components/TabBar';
import { Avatar, Sheet, Status, Txt } from '@/components/ui';
import { ago } from '@/lib/format';
import { useLive } from '@/lib/live';
import { themed, useLook } from '@/lib/look';
import { pickPhoto, uploadPhoto } from '@/lib/photos';
import { usePickups } from '@/lib/pickup';
import { usePosts } from '@/lib/posts';
import { useMyProfile } from '@/lib/profile';
import { attempt } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';
import type { Story } from '@/lib/types';

export default function Home() {
  const { color, t } = useLook();
  const space = useTabBarSpace();
  const [limit, setLimit] = useState(30);
  const { data: posts, error, reload } = usePosts({ limit });
  const { pickups, reload: reloadPickups } = usePickups();
  const list = useRef<FlatListInstance>(null);
  const scrolled = useRef(0);
  const [refreshing, setRefreshing] = useState(false);
  useScrollToTop(list);

  // Going back from Home first returns to the top, then asks. It never closes the app by surprise.
  useFocusEffect(
    useCallback(() => {
      let asked = 0;
      const back = BackHandler.addEventListener('hardwareBackPress', () => {
        if (scrolled.current > 0) {
          list.current?.scrollToOffset({ offset: 0 });
          return true;
        }
        if (Date.now() - asked < 2500) return false;
        asked = Date.now();
        ToastAndroid.show(t('Go back once more to leave'), ToastAndroid.SHORT);
        return true;
      });
      return () => back.remove();
    }, [t]),
  );

  return (
    <Sheet>
      <FlatList
        ref={list}
        onScroll={(e) => {
          scrolled.current = e.nativeEvent.contentOffset.y;
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await Promise.all([reload(), reloadPickups()]);
              setRefreshing(false);
            }}
            tintColor={color.brandText}
            colors={[color.brandText]}
            progressBackgroundColor={color.surface}
          />
        }
        data={posts}
        keyExtractor={(post) => post.id}
        renderItem={({ item }) => <PostCard post={item} when={ago(item.created_at)} onChanged={reload} />}
        onEndReached={() => posts && posts.length === limit && setLimit(limit + 30)}
        // The next posts are ready well before the end is reached.
        onEndReachedThreshold={2}
        ListHeaderComponent={
          <>
            {/* An SOS shows here too. Other pickups are on the map only. */}
            {pickups
              .filter((pickup) => pickup.sos)
              .map((pickup) => (
                <View key={pickup.id} style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
                  <PickupSign pickup={pickup} compact onChanged={reloadPickups} onPress={() => router.push('/map')} />
                </View>
              ))}
            <Stories />
          </>
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: space }}
        ListEmptyComponent={
          <Status
            loading={!posts}
            error={error}
            title={t('Nothing here yet')}
            hint={t('Posts from you and your friends show up here. Add a friend from the Friends tab to get started.')}
          />
        }
      />
    </Sheet>
  );
}

function Stories() {
  const { color, t } = useLook();
  const styles = useStyles();
  const me = useMyId();
  const { profile } = useMyProfile();
  const { data, reload } = useLive(
    async () =>
      (await must(
        supabase
          .from('stories')
          .select(
            'id, image_path, caption, created_at, author:profiles!stories_author_fkey(id, username, full_name, avatar_path)',
          )
          .order('created_at', { ascending: false }),
      )) as unknown as Story[],
    ['stories', 'friendships'],
  );
  const people = [...new Map((data ?? []).map((s) => [s.author.id, s.author])).values()].sort(
    (a, b) => Number(b.id === me) - Number(a.id === me),
  );

  const add = () =>
    attempt(async () => {
      const photo = await pickPhoto('library');
      if (!photo) return;
      const image_path = await uploadPhoto(`stories/${me}`, photo);
      await must(supabase.from('stories').insert({ image_path }));
      reload();
    });

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 8, paddingTop: 6, paddingBottom: 12, gap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Add story')} onPress={add} style={styles.story}>
        <View style={{ padding: 6 }}>
          <Avatar name={profile?.full_name ?? ''} path={profile?.avatar_path} size={74} />
          <View style={styles.add}>
            <Ionicons name="add" size={17} color={color.onBrand} />
          </View>
        </View>
        <Txt numberOfLines={1} tone={color.muted} style={styles.name}>
          {t('Add story')}
        </Txt>
      </Pressable>
      {people.map((person) => (
        <Pressable
          key={person.id}
          accessibilityRole="button"
          accessibilityLabel={t('Story by {name}', { name: person.full_name })}
          onPress={() => router.push(`/story/${person.id}`)}
          style={styles.story}>
          <View style={{ padding: 6 }}>
            <Ring />
            <Avatar name={person.full_name} path={person.avatar_path} size={74} />
          </View>
          <Txt numberOfLines={1} style={styles.name}>
            {person.id === me ? t('You') : person.full_name.split(' ')[0]}
          </Txt>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/** From the colour of the theme to its accent. */
function Ring() {
  const { color } = useLook();
  const id = useId().replace(/\W/g, '');
  return (
    <Svg width={86} height={86} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <Stop offset="0.5" stopColor={color.accent} />
          <Stop offset="0.5" stopColor={color.brandText} />
        </LinearGradient>
      </Defs>
      <Circle cx={43} cy={43} r={41.5} fill="none" stroke={`url(#${id})`} strokeWidth={2.8} />
    </Svg>
  );
}

const useStyles = themed((color) => ({
  story: { width: 92, alignItems: 'center' },
  name: { fontSize: 13, lineHeight: 18 },
  add: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2.5,
    borderColor: color.surface,
    backgroundColor: color.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
