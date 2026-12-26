import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';

import { PostTile, ProfileHead } from '@/components/Profile';
import { Button, IconButton, Sheet, Status } from '@/components/ui';
import { useFriends } from '@/lib/friends';
import { useLive } from '@/lib/live';
import { useLook } from '@/lib/look';
import { usePosts } from '@/lib/posts';
import { attempt, confirm, say } from '@/lib/say';
import { must, supabase } from '@/lib/supabase';
import type { Profile } from '@/lib/types';

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { friends } = useFriends();
  const { t } = useLook();
  const [more, setMore] = useState(false);
  const [limit, setLimit] = useState(60);
  const { data: posts } = usePosts({ author: id, limit });
  const { data: profile, error } = useLive(
    async () => (await must(supabase.from('profiles').select().eq('id', id))) as Profile[],
    [],
    [id],
  );

  const person = profile?.[0];
  if (!person) {
    return (
      <Sheet>
        <Status
          loading={!profile}
          error={error}
          title={t('This person isn’t available')}
          hint={t('You may no longer be friends.')}
        />
      </Sheet>
    );
  }
  const isFriend = friends.some((f) => f.id === id);
  const first = person.full_name.split(' ')[0];

  const leave = (fn: string) => () =>
    attempt(async () => {
      await must(supabase.rpc(fn, { other: id }));
      router.back();
    });

  return (
    <Sheet>
      <Stack.Screen
        options={{
          title: person.username,
          headerRight: () =>
            isFriend && (
              <IconButton icon="ellipsis-horizontal" label={t('More')} onPress={() => setMore((open) => !open)} />
            ),
        }}
      />
      <FlatList
        data={posts}
        numColumns={3}
        keyExtractor={(post) => post.id}
        renderItem={({ item }) => <PostTile post={item} />}
        onEndReached={() => posts && posts.length === limit && setLimit(limit + 60)}
        ListHeaderComponent={
          <ProfileHead profile={person} counts={[{ label: t('Posts'), n: posts?.length }]}>
            {isFriend && (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button
                    title={t('Message')}
                    small
                    style={{ flex: 1 }}
                    onPress={() =>
                      attempt(async () => {
                        const chat = await must(supabase.rpc('start_chat', { other: id }));
                        router.push(`/chat/${chat}`);
                      })
                    }
                  />
                  <Button
                    title={t('Ask where they are')}
                    look="quiet"
                    small
                    style={{ flex: 1.3 }}
                    onPress={() =>
                      attempt(async () => {
                        await must(supabase.rpc('ask_location', { other: id }));
                        say(t('Asked {name}', { name: first }), t('If they share, you’ll see them on the map.'));
                      })
                    }
                  />
                </View>
                <Button
                  title={t('Share my location with {name}', { name: first })}
                  look="quiet"
                  small
                  onPress={() => router.push({ pathname: '/share-location', params: { friend: id } })}
                />
                {more && (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Button
                      title={t('Remove friend')}
                      look="danger"
                      small
                      style={{ flex: 1 }}
                      onPress={() =>
                        confirm(
                          t('Remove {name}?', { name: first }),
                          t('You’ll stop seeing each other’s posts and location.'),
                          t('Remove'),
                          leave('remove_friend'),
                        )
                      }
                    />
                    <Button
                      title={t('Block')}
                      look="danger"
                      small
                      style={{ flex: 1 }}
                      onPress={() =>
                        confirm(
                          t('Block {name}?', { name: first }),
                          t('They won’t be able to find you or send you requests. They aren’t told.'),
                          t('Block'),
                          leave('block_person'),
                        )
                      }
                    />
                  </View>
                )}
              </View>
            )}
          </ProfileHead>
        }
        ListEmptyComponent={
          <Status
            loading={!posts}
            title={t('No posts yet')}
            hint={t('When {name} posts, it shows up here.', { name: first })}
          />
        }
      />
    </Sheet>
  );
}
