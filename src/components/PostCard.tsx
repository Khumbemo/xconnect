import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { memo, useId, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { feel } from '@/lib/feel';
import { themed, useLook } from '@/lib/look';
import { attempt, confirm } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';
import { white } from '@/lib/theme';
import type { Post } from '@/lib/types';

import { Avatar, IconButton, type IconName, Photo, Press, Txt } from './ui';

const emojis = ['❤️', '😂', '😮', '😢', '👍'];

/** `full` is for the page of one post, where the whole caption shows. */
type Props = { post: Post; when: string; onChanged: () => void; full?: boolean };

/** Drawn again only when something in it changed, so that a long feed keeps scrolling smoothly. */
export const PostCard = memo(
  Card,
  (a, b) => a.when === b.when && a.onChanged === b.onChanged && JSON.stringify(a.post) === JSON.stringify(b.post),
);

// How tall each photo turned out to be, so that a post keeps its place when it comes back.
const shapes = new Map<string, number>();

function Card({ post, when, onChanged, full }: Props) {
  const me = useMyId();
  const { color, t } = useLook();
  const styles = useStyles();
  const [choosing, setChoosing] = useState(false);
  const [loved, setLoved] = useState(false);
  const lastTap = useRef(0);
  const photo = post.image_path;
  const [shape, setShape] = useState(shapes.get(photo ?? '') ?? 0.75);
  const mine = post.reactions.find((r) => r.user_id === me);
  const used = emojis.filter((e) => post.reactions.some((r) => r.emoji === e));
  const comments = post.comments[0]?.count ?? 0;

  const react = (emoji: string) =>
    attempt(async () => {
      setChoosing(false);
      feel();
      const row = supabase.from('reactions');
      if (mine?.emoji === emoji) await must(row.delete().match({ post_id: post.id, user_id: me }));
      else if (mine) await must(row.update({ emoji }).match({ post_id: post.id, user_id: me }));
      else await must(row.insert({ post_id: post.id, emoji }));
      onChanged();
    });

  // Two quick taps love a photo. They never take a heart away.
  const tapPhoto = () => {
    const now = Date.now();
    const twice = now - lastTap.current < 300;
    lastTap.current = twice ? 0 : now;
    if (!twice) return;
    setLoved(true);
    setTimeout(() => setLoved(false), 650);
    if (mine?.emoji !== '❤️') react('❤️');
  };

  const remove = () =>
    confirm(t('Delete this post?'), t('Its comments and reactions go with it.'), t('Delete'), () =>
      attempt(async () => {
        await must(supabase.from('posts').delete().eq('id', post.id));
        onChanged();
      }),
    );

  const love = mine?.emoji === '❤️';
  const hearts = post.reactions.filter((r) => r.emoji === '❤️').length;
  const others = used.filter((e) => e !== '❤️');

  const over = !!photo; // the name and the buttons lie on the photo
  const tone = over ? white : color.ink;

  const header = (
    <View style={styles.top}>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(`/person/${post.author.id}`)}
        style={styles.author}>
        <Avatar name={post.author.full_name} path={post.author.avatar_path} size={38} />
        <View style={{ flex: 1 }}>
          <Txt weight="semibold" tone={tone} numberOfLines={1}>
            {post.author.full_name}
          </Txt>
          <Txt size="small" tone={over ? white : color.muted}>
            {when}
          </Txt>
        </View>
      </Pressable>
      {post.author.id === me && (
        <IconButton icon="ellipsis-horizontal" label={t('Delete post')} tone={tone} onPress={remove} />
      )}
    </View>
  );

  const actions = (
    <>
      <Action
        icon={love ? 'heart' : 'heart-outline'}
        tone={love ? heart : tone}
        label={t('Like')}
        on={love}
        count={hearts}
        over={over}
        onPress={() => react('❤️')}
      />
      <Action
        icon="chatbubble-outline"
        tone={tone}
        label={comments ? t(comments === 1 ? '{n} comment' : '{n} comments', { n: comments }) : t('Comment')}
        count={comments}
        over={over}
        onPress={() => router.push(`/post/${post.id}`)}
      />
      <Action
        icon="happy-outline"
        tone={tone}
        label={t('React')}
        count={post.reactions.length - hearts}
        emojis={others.join('')}
        over={over}
        onPress={() => setChoosing(!choosing)}
      />
    </>
  );

  const choices = choosing && (
    <View style={[styles.choices, over && styles.choicesOver]}>
      {emojis.map((emoji, i) => (
        <Animated.View key={emoji} entering={ZoomIn.delay(i * 25).duration(140)}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('React')} ${emoji}`}
            onPress={() => react(emoji)}
            style={[styles.emoji, mine?.emoji === emoji && { backgroundColor: color.tint }]}>
            <Txt style={{ fontSize: 24, lineHeight: 32 }}>{emoji}</Txt>
          </Pressable>
        </Animated.View>
      ))}
    </View>
  );

  if (!photo) {
    return (
      <View style={styles.plain}>
        {header}
        {post.kind === 'safe' ? (
          <View style={styles.safe}>
            <Ionicons name="home" size={22} color={color.brandText} />
            <Txt size="lead" weight="semibold">
              {t('Got home safe')}
            </Txt>
          </View>
        ) : (
          <Txt style={styles.words}>{post.body}</Txt>
        )}
        <View style={styles.actions}>{actions}</View>
        {choices}
      </View>
    );
  }

  return (
    <View style={{ paddingBottom: 10 }}>
      <View style={[styles.photo, { aspectRatio: shape }]}>
        <Pressable accessible={false} onPress={tapPhoto} style={StyleSheet.absoluteFill}>
          <Photo
            path={photo}
            style={{ flex: 1 }}
            label={t('Photo by {name}', { name: post.author.full_name })}
            onLoad={({ source }) => {
              // Tall photos stay tall and wide ones stay wide, within reason.
              const next = Math.min(1.2, Math.max(0.75, source.width / source.height || 0.75));
              shapes.set(photo, next);
              setShape(next);
            }}
          />
        </Pressable>
        <Shade />
        {header}
        <View style={{ flex: 1 }} pointerEvents="none" />
        <View style={styles.foot} pointerEvents="box-none">
          <Pressable
            accessibilityRole="button"
            disabled={full || !post.body}
            onPress={() => router.push(`/post/${post.id}`)}
            style={{ flex: 1 }}>
            {!full && !!post.body && (
              <Txt tone={white} numberOfLines={2}>
                {post.body}
              </Txt>
            )}
          </Pressable>
          <View style={styles.side}>{actions}</View>
        </View>
        {choices}
        {loved && (
          <Animated.View
            entering={ZoomIn.springify().damping(11).stiffness(260).mass(1)}
            exiting={FadeOut.duration(250)}
            style={styles.heart}
            pointerEvents="none">
            <Ionicons name="heart" size={96} color={white} />
          </Animated.View>
        )}
      </View>
      {full && !!post.body && <Txt style={[styles.words, { paddingTop: 12 }]}>{post.body}</Txt>}
    </View>
  );
}

/** Darkens the photo a little behind the white text and buttons. */
function Shade() {
  const id = useId().replace(/\W/g, '');
  return (
    <Svg width="100%" height="100%" preserveAspectRatio="none" style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={`${id}d`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#000" stopOpacity="0.5" />
          <Stop offset="0.24" stopColor="#000" stopOpacity="0" />
          <Stop offset="0.7" stopColor="#000" stopOpacity="0" />
          <Stop offset="1" stopColor="#000" stopOpacity="0.55" />
        </LinearGradient>
        <LinearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0.76" stopColor="#000" stopOpacity="0" />
          <Stop offset="1" stopColor="#000" stopOpacity="0.38" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id}d)`} />
      <Rect width="100%" height="100%" fill={`url(#${id}r)`} />
    </Svg>
  );
}

function Action({
  icon,
  tone,
  label,
  on,
  count,
  emojis,
  over,
  onPress,
}: {
  icon: IconName;
  tone: string;
  label: string;
  on?: boolean;
  count: number;
  emojis?: string;
  /** On a photo, with the number underneath. */
  over?: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-pressed={on}
      onPress={onPress}
      style={over ? styles.sideAction : styles.action}>
      <Ionicons name={icon} size={over ? 30 : 26} color={tone} />
      {count > 0 && (
        <Txt weight="semibold" tone={over ? white : undefined} style={over && { fontSize: 13, lineHeight: 17 }}>
          {emojis ? `${emojis} ${count}` : count}
        </Txt>
      )}
    </Press>
  );
}

const heart = '#FF3040';

const useStyles = themed((color) => ({
  plain: { paddingBottom: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: color.line },
  top: { flexDirection: 'row', alignItems: 'center', minHeight: 62, paddingLeft: 14, paddingRight: 7 },
  author: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  words: { paddingHorizontal: 16, paddingBottom: 4, fontSize: 17, lineHeight: 24 },
  safe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 16,
    backgroundColor: color.tint,
  },
  photo: { overflow: 'hidden', backgroundColor: color.ground },
  heart: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' },
  foot: { flexDirection: 'row', alignItems: 'flex-end', paddingLeft: 16, paddingBottom: 14, gap: 12 },
  side: { width: 60, alignItems: 'center', gap: 8, paddingRight: 4 },
  sideAction: { minWidth: 52, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', height: 50, paddingHorizontal: 9, gap: 6 },
  action: { flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 7, gap: 6 },
  choices: { flexDirection: 'row', paddingHorizontal: 9, paddingBottom: 6 },
  choicesOver: {
    position: 'absolute',
    right: 66,
    bottom: 12,
    padding: 4,
    borderRadius: 26,
    backgroundColor: color.surface,
  },
  emoji: { width: 46, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
}));
