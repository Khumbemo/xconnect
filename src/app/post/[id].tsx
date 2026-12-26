import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBarHeight } from '@/components/Frame';
import { PostCard } from '@/components/PostCard';
import { Avatar, Button, Field, IconButton, Sheet, Status, Txt } from '@/components/ui';
import { ago } from '@/lib/format';
import { useLive } from '@/lib/live';
import { useLook } from '@/lib/look';
import { usePosts } from '@/lib/posts';
import { attempt } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';
import type { Person } from '@/lib/types';

type Comment = { id: string; body: string; created_at: string; author: Person | null };

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMyId();
  const { color, t } = useLook();
  const headerHeight = useBarHeight();
  const { bottom } = useSafeAreaInsets();
  const [text, setText] = useState('');
  const { data: posts, error, reload } = usePosts({ id });
  const { data: comments, reload: reloadComments } = useLive(
    async () =>
      (await must(
        supabase
          .from('comments')
          .select('id, body, created_at, author:profiles!comments_author_fkey(id, username, full_name, avatar_path)')
          .eq('post_id', id)
          .order('created_at'),
      )) as unknown as Comment[],
    ['comments'],
    [id],
  );

  const post = posts?.[0];
  if (!post) {
    return (
      <Sheet>
        <Status
          loading={!posts}
          error={error}
          title={t('This post is gone')}
          hint={t('It was deleted, or you can no longer see it.')}
        />
      </Sheet>
    );
  }

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={{ flex: 1 }}>
      <Sheet>
        <FlatList
          data={comments}
          keyExtractor={(comment) => comment.id}
          ListHeaderComponent={<PostCard full post={post} when={ago(post.created_at)} onChanged={reload} />}
          renderItem={({ item }) => {
            // A friend of the author may be someone this user hasn't met.
            const name = item.author?.full_name ?? t('A friend of theirs');
            return (
              <View style={styles.comment}>
                <Avatar name={name} path={item.author?.avatar_path} size={34} />
                <View style={{ flex: 1 }}>
                  <Txt>
                    <Txt weight="semibold">{name}</Txt>
                    {` ${item.body}`}
                  </Txt>
                  <Txt size="small" tone={color.muted}>
                    {ago(item.created_at)}
                  </Txt>
                </View>
                {(item.author?.id === me || post.author.id === me) && (
                  <IconButton
                    icon="trash-outline"
                    label={t('Delete comment')}
                    tone={color.muted}
                    onPress={() =>
                      attempt(async () => {
                        await must(supabase.from('comments').delete().eq('id', item.id));
                        reloadComments();
                      })
                    }
                  />
                )}
              </View>
            );
          }}
        />
        <View style={[styles.bar, { borderTopColor: color.line, paddingBottom: Math.max(bottom, 8) }]}>
          <View style={{ flex: 1 }}>
            <Field
              placeholder={t('Write a comment')}
              value={text}
              onChangeText={setText}
              maxLength={1000}
              multiline
              rows={1}
              style={{ borderRadius: 22 }}
            />
          </View>
          <Button
            title={t('Send')}
            disabled={!text.trim()}
            onPress={() =>
              attempt(async () => {
                await must(supabase.from('comments').insert({ post_id: id, body: text.trim() }));
                setText('');
                reloadComments();
                reload();
              })
            }
          />
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  comment: { flexDirection: 'row', gap: 10, paddingLeft: 14, paddingRight: 6, paddingVertical: 8 },
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
