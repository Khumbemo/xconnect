import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { type StackNavigationProp, useCardAnimation } from 'expo-router/js-stack';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton, Photo, Sheet, Status, Txt } from '@/components/ui';
import { ago } from '@/lib/format';
import { useLive } from '@/lib/live';
import { useLook } from '@/lib/look';
import { attempt } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';
import { white } from '@/lib/theme';
import type { Story } from '@/lib/types';

const SECONDS = 6;

/** A story pulled down a quarter of the way closes, even when the finger rests before it lets go. */
function usePullToClose() {
  const navigation = useNavigation<StackNavigationProp<Record<string, undefined>>>();
  const { progress } = useCardAnimation().current;
  useEffect(() => {
    let open = 1;
    let timer: ReturnType<typeof setTimeout>;
    const id = progress.addListener(({ value }) => (open = value));
    const stop = navigation.addListener('gestureEnd', () => {
      // A quick flick, or a pull past the middle, has closed the story by then.
      if (open < 0.75) timer = setTimeout(() => navigation.isFocused() && router.back(), 40);
    });
    return () => {
      progress.removeListener(id);
      stop();
      clearTimeout(timer);
    };
  }, [navigation, progress]);
}

export default function StoryScreen() {
  usePullToClose();
  const { author } = useLocalSearchParams<{ author: string }>();
  const me = useMyId();
  const { t } = useLook();
  const { top } = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const { data: stories, error } = useLive(
    async () =>
      (await must(
        supabase
          .from('stories')
          .select(
            'id, image_path, caption, created_at, author:profiles!stories_author_fkey(id, username, full_name, avatar_path)',
          )
          .eq('author', author)
          .order('created_at'),
      )) as unknown as Story[],
    [],
    [author],
  );
  const count = stories?.length ?? 0;
  const story = stories?.[index];

  const next = () => (index + 1 < count ? setIndex(index + 1) : router.back());
  useEffect(() => {
    if (!story) return;
    const timer = setTimeout(next, SECONDS * 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story]);

  if (!story)
    return (
      <Sheet>
        <Status loading={!stories} error={error} title={t('This story has ended')} hint={t('Stories last 24 hours.')} />
      </Sheet>
    );
  return (
    <View style={{ flex: 1, backgroundColor: '#0E1013' }}>
      <StatusBar style="light" />
      <Photo
        path={story.image_path}
        contentFit="contain"
        style={StyleSheet.absoluteFill}
        label={t('Story by {name}', { name: story.author.full_name })}
      />
      <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('Previous')}
          style={{ flex: 1 }}
          onPress={() => setIndex(Math.max(0, index - 1))}
        />
        <Pressable accessibilityRole="button" accessibilityLabel={t('Next')} style={{ flex: 2 }} onPress={next} />
      </View>
      <View style={{ paddingTop: top + 8, paddingHorizontal: 12, gap: 8 }} pointerEvents="box-none">
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {stories.map((s, i) => (
            <View key={s.id} style={[styles.step, i <= index && { backgroundColor: white }]} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center' }} pointerEvents="box-none">
          <Txt weight="semibold" tone={white} style={{ flex: 1 }}>
            {story.author.full_name}, {ago(story.created_at)}
          </Txt>
          {author === me && (
            <IconButton
              icon="trash-outline"
              label={t('Delete story')}
              tone={white}
              onPress={() =>
                attempt(async () => {
                  await must(supabase.from('stories').delete().eq('id', story.id));
                  router.back();
                })
              }
            />
          )}
          <IconButton icon="close" label={t('Close')} tone={white} onPress={() => router.back()} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  step: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)' },
});
