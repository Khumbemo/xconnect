import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { longDay } from '@/lib/days';
import { useDetails } from '@/lib/details';
import { useLook } from '@/lib/look';
import type { Post, Profile } from '@/lib/types';

import { Avatar, Icon, type IconName, Photo, Txt } from './ui';

export function ProfileHead({
  profile,
  counts,
  children,
}: {
  profile: Profile;
  counts: { label: string; n?: number }[];
  children?: ReactNode;
}) {
  const { color, t } = useLook();
  const [open, setOpen] = useState(false);
  const details = useDetails(profile.id);
  const work =
    details?.designation && details.workplace
      ? t('{designation} at {workplace}', { designation: details.designation, workplace: details.workplace })
      : details?.designation || details?.workplace;
  const facts: [IconName, string | null | undefined, string, string?][] = details
    ? [
        ['school', details.education, t('Education')],
        ['home', details.lives_in, t('Lives in')],
        ['map', details.hometown, t('From')],
        ['gift', details.birthday && longDay(details.birthday), t('Birthday')],
        ['call', details.phone, t('Phone'), details.phone],
        ['water', details.blood_group, t('Blood group')],
        [
          'medkit',
          [details.emergency_name, details.emergency_phone].filter(Boolean).join(', '),
          t('For emergencies'),
          details.emergency_phone,
        ],
      ]
    : [];
  const filled = facts.filter(([, value]) => value);
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 24 }}>
        <Avatar name={profile.full_name} path={profile.avatar_path} size={86} />
        {counts.map(({ label, n }) => (
          <View key={label}>
            <Txt size="lead" weight="heavy">
              {n ?? ' '}
            </Txt>
            <Txt>{label}</Txt>
          </View>
        ))}
      </View>
      <View>
        <Txt weight="semibold">{profile.full_name}</Txt>
        {!!work && <Txt tone={color.muted}>{work}</Txt>}
        {!!profile.bio && <Txt>{profile.bio}</Txt>}
        {filled.length > 0 && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Personal details')}
            aria-expanded={open}
            hitSlop={8}
            onPress={() => setOpen(!open)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 6 }}>
            <Txt weight="semibold" tone={color.brandText}>
              {t('Personal details')}
            </Txt>
            <Icon name={open ? 'chevron-up' : 'chevron-down'} size={16} color={color.brandText} />
          </Pressable>
        )}
      </View>
      {open &&
        filled.map(([icon, value, label, phone]) => (
          <Pressable
            key={label}
            accessibilityRole={phone ? 'button' : undefined}
            accessibilityLabel={phone ? `${t('Call')} ${value}` : undefined}
            disabled={!phone}
            onPress={() => Linking.openURL(`tel:${phone?.replace(/[^+\d]/g, '')}`)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icon name={icon} size={20} color={color.brandText} />
            <View style={{ flex: 1 }}>
              <Txt>{value}</Txt>
              <Txt size="small" tone={color.muted}>
                {label}
              </Txt>
            </View>
            {phone && (
              <Txt size="small" weight="semibold" tone={color.brandText}>
                {t('Call')}
              </Txt>
            )}
          </Pressable>
        ))}
      {children}
    </View>
  );
}

/** One square of the three-column grid on a profile. */
export function PostTile({ post }: { post: Post }) {
  const { color, t } = useLook();
  const text = post.kind === 'safe' ? t('Got home safe') : post.body;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text || t('Photo')}
      onPress={() => router.push(`/post/${post.id}`)}
      style={{ width: '33.333%', aspectRatio: 1, padding: 1 }}>
      {post.image_path ? (
        <Photo path={post.image_path} style={{ flex: 1, backgroundColor: color.ground }} />
      ) : (
        <View style={{ flex: 1, justifyContent: 'center', padding: 10, gap: 4, backgroundColor: color.ground }}>
          {post.kind === 'safe' && <Icon name="home" size={20} color={color.brandText} />}
          <Txt size="small" numberOfLines={4}>
            {text}
          </Txt>
        </View>
      )}
    </Pressable>
  );
}
