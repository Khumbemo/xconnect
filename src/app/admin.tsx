import { router } from 'expo-router';
import { ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Heading, PersonRow, Sheet, Status, Txt } from '@/components/ui';
import { type Member, useMembers } from '@/lib/admin';
import { ago } from '@/lib/format';
import { useLook } from '@/lib/look';
import { usePosts } from '@/lib/posts';
import { attempt, confirm } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';
import { white } from '@/lib/theme';
import type { Post } from '@/lib/types';

const within = (iso: string | null, minutes: number) => !!iso && Date.now() - new Date(iso).getTime() < minutes * 60000;

/** For the one person who runs the app. Everybody else gets a refusal from the server. */
export default function Admin() {
  const me = useMyId();
  const { color, t } = useLook();
  const { bottom } = useSafeAreaInsets();
  const { data, error, reload } = useMembers();
  const { data: posts, reload: reloadPosts } = usePosts({ limit: 20 });

  if (!data) {
    return (
      <Sheet>
        <Status loading error={error} title="" />
      </Sheet>
    );
  }
  const { members, joining } = data;

  const removeMember = ({ id, full_name }: Member) =>
    confirm(
      t('Remove {name} from XConnect?', { name: full_name }),
      t('Their account, posts and messages are deleted for good. To keep them from joining again, close joining too.'),
      t('Remove'),
      () =>
        attempt(async () => {
          await must(supabase.rpc('admin_remove', { person: id }));
          reload();
          reloadPosts();
        }),
    );

  const removePost = (post: Post) =>
    confirm(t('Delete this post?'), t('Its comments and reactions go with it.'), t('Delete'), () =>
      attempt(async () => {
        await must(supabase.from('posts').delete().eq('id', post.id));
        reloadPosts();
      }),
    );

  return (
    <Sheet>
      <ScrollView contentContainerStyle={{ paddingBottom: bottom + 32 }}>
        <View style={styles.counts}>
          {(
            [
              ['Members', members.length],
              ['Online', members.filter((m) => within(m.last_seen, 2)).length],
              ['New this week', members.filter((m) => within(m.joined, 7 * 24 * 60)).length],
            ] as const
          ).map(([label, n]) => (
            <View key={label} style={[styles.count, { backgroundColor: color.ground }]}>
              <Txt weight="heavy" style={{ fontSize: 26, lineHeight: 32 }}>
                {n}
              </Txt>
              <Txt tone={color.muted} numberOfLines={1} style={{ fontSize: 12, lineHeight: 17 }}>
                {t(label)}
              </Txt>
            </View>
          ))}
        </View>

        <View style={styles.joining}>
          <View style={{ flex: 1 }}>
            <Txt weight="semibold">{t('New people can join')}</Txt>
            <Txt size="small" tone={color.muted}>
              {t('Whoever joins becomes everyone’s friend.')}
            </Txt>
          </View>
          <Switch
            accessibilityLabel={t('New people can join')}
            value={joining}
            trackColor={{ true: color.brand, false: color.line }}
            thumbColor={joining ? color.onBrand : white}
            {...{ activeThumbColor: color.onBrand }} // the same, in a browser
            onValueChange={(open) => {
              attempt(async () => {
                await must(supabase.rpc('admin_set_joining', { open }));
                reload();
              });
            }}
          />
        </View>

        <Heading>{t('Members')}</Heading>
        {members.map((member) => (
          <PersonRow
            key={member.id}
            person={member}
            online={within(member.last_seen, 2)}
            detail={`${member.login}\n${t('Joined {when}', { when: ago(member.joined) })}`}>
            {member.id === me ? (
              <Txt tone={color.muted}>{t('You')}</Txt>
            ) : (
              <Button small title={t('Remove')} look="danger" onPress={() => removeMember(member)} />
            )}
          </PersonRow>
        ))}

        {!!posts?.length && <Heading>{t('Latest posts')}</Heading>}
        {posts?.map((post) => (
          <PersonRow
            key={post.id}
            person={post.author}
            detail={`${ago(post.created_at)}\n${post.body || t('Photo')}`}
            onPress={() => router.push(`/post/${post.id}`)}>
            <Button small title={t('Delete')} look="danger" onPress={() => removePost(post)} />
          </PersonRow>
        ))}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  counts: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 8 },
  count: { flex: 1, borderRadius: 16, paddingVertical: 14, paddingHorizontal: 10 },
  joining: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 20 },
});
