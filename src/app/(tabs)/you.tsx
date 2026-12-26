import { router, useScrollToTop } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, type FlatListInstance, View } from 'react-native';

import { PostTile, ProfileHead } from '@/components/Profile';
import { useTabBarSpace } from '@/components/TabBar';
import { Button, Sheet, Status } from '@/components/ui';
import { useFriends } from '@/lib/friends';
import { useLook } from '@/lib/look';
import { usePosts } from '@/lib/posts';
import { useMyProfile } from '@/lib/profile';
import { useMyId } from '@/lib/session';

export default function You() {
  const me = useMyId();
  const { t } = useLook();
  const space = useTabBarSpace();
  const list = useRef<FlatListInstance>(null);
  useScrollToTop(list);
  const [limit, setLimit] = useState(60);
  const { profile, error } = useMyProfile();
  const { data: posts } = usePosts({ author: me, limit });
  const { friends } = useFriends();

  if (!profile) {
    return (
      <Sheet>
        <Status loading error={error} title="" />
      </Sheet>
    );
  }
  return (
    <Sheet>
      <FlatList
        ref={list}
        data={posts}
        numColumns={3}
        contentContainerStyle={{ paddingBottom: space }}
        keyExtractor={(post) => post.id}
        renderItem={({ item }) => <PostTile post={item} />}
        onEndReached={() => posts && posts.length === limit && setLimit(limit + 60)}
        ListHeaderComponent={
          <ProfileHead
            profile={profile}
            counts={[
              { label: t('Posts'), n: posts?.length },
              { label: t('Friends'), n: friends.length },
            ]}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                title={t('Edit profile')}
                look="quiet"
                small
                style={{ flex: 1 }}
                onPress={() => router.push('/edit-profile')}
              />
              <Button
                title={t('New post')}
                look="quiet"
                small
                style={{ flex: 1 }}
                onPress={() => router.push('/new-post')}
              />
            </View>
          </ProfileHead>
        }
        ListEmptyComponent={<Status loading={!posts} title={t('No posts yet')} />}
      />
    </Sheet>
  );
}
