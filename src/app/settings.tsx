import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LanguagePicker } from '@/components/LanguagePicker';
import { Button, Field, Heading, Icon, PersonRow, Sheet, Txt } from '@/components/ui';
import { Wallpaper } from '@/components/Wallpaper';
import { useAdmin } from '@/lib/admin';
import { feel } from '@/lib/feel';
import { useFriends } from '@/lib/friends';
import { useLive } from '@/lib/live';
import { useLook } from '@/lib/look';
import { attempt, confirm, say } from '@/lib/say';
import { signOut, useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';
import { type ThemeName, themes } from '@/lib/theme';
import type { Person } from '@/lib/types';
import { type WallpaperName, wallpapers } from '@/lib/wallpapers';
import { languages, translated, wordCount } from '@/lib/words';

export default function Settings() {
  const me = useMyId();
  const { color, t, theme, wallpaper, language, choose } = useLook();
  const { bottom } = useSafeAreaInsets();
  const [password, setPassword] = useState('');
  const { data: blocked, reload: reloadBlocked } = useLive(
    async () => (await must(supabase.rpc('my_blocks'))) as Person[],
    [],
  );
  const { friends, reload: reloadFriends } = useFriends();
  const admin = useAdmin();
  const done = translated(language);

  return (
    <Sheet>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: bottom + 32 }}>
        {admin && (
          <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
            <Button title={t('Admin')} icon="shield-checkmark" look="quiet" onPress={() => router.push('/admin')} />
          </View>
        )}
        <Heading>{t('Language')}</Heading>
        <LanguagePicker />
        {language !== 'en' && done < wordCount && (
          <Txt size="small" tone={color.muted} style={{ paddingHorizontal: 16 }}>
            {t('{done} of {all} labels are in {language} so far. The rest show in English.', {
              done,
              all: wordCount,
              language: languages[language],
            })}
          </Txt>
        )}

        <Heading>{t('Theme')}</Heading>
        <View accessibilityRole="radiogroup" style={styles.themes}>
          {(Object.keys(themes) as ThemeName[]).map((key) => (
            <Choice key={key} round label={themes[key].name} on={key === theme} onPress={() => choose({ theme: key })}>
              <View style={[styles.swatch, { backgroundColor: themes[key].bar, borderColor: color.line }]} />
            </Choice>
          ))}
        </View>

        <Heading>{t('Chat wallpaper')}</Heading>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.wallpapers}>
          {(Object.keys(wallpapers) as WallpaperName[]).map((key) => (
            <Choice
              key={key}
              label={wallpapers[key]}
              on={key === wallpaper}
              style={{ width: 106 }}
              onPress={() => choose({ wallpaper: key })}>
              <View style={[styles.paper, { borderColor: color.line }]}>
                <Wallpaper name={key} color={color} />
              </View>
            </Choice>
          ))}
        </ScrollView>

        {friends.length > 0 && <Heading>{t('Your friends')}</Heading>}
        {friends.map((person) => (
          <PersonRow key={person.id} person={person} detail={`@${person.username}`}>
            <Button
              small
              title={t('Remove')}
              look="danger"
              onPress={() =>
                confirm(
                  t('Remove {name}?', { name: person.full_name.split(' ')[0] }),
                  t('You’ll stop seeing each other’s posts and location.'),
                  t('Remove'),
                  () =>
                    attempt(async () => {
                      await must(supabase.rpc('remove_friend', { other: person.id }));
                      reloadFriends();
                    }),
                )
              }
            />
          </PersonRow>
        ))}

        <Heading>{t('Account')}</Heading>
        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          <Field
            label={t('New password')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
          />
          <Button
            title={t('Change password')}
            look="quiet"
            disabled={password.length < 8}
            onPress={() =>
              attempt(async () => {
                await must(supabase.auth.updateUser({ password }));
                setPassword('');
                say(t('Password changed'));
              })
            }
          />
          <Button title={t('Sign out')} look="quiet" onPress={() => attempt(signOut)} />
          <Button
            title={t('Delete my account')}
            look="danger"
            onPress={() =>
              confirm(
                t('Delete your account?'),
                t('Your posts, messages and friends are removed for good. This can’t be undone.'),
                t('Delete'),
                () =>
                  attempt(async () => {
                    await must(supabase.rpc('delete_account'));
                    await signOut();
                  }),
              )
            }
          />
        </View>

        {!!blocked?.length && <Heading>{t('Blocked')}</Heading>}
        {blocked?.map((person) => (
          <PersonRow key={person.id} person={person} detail={`@${person.username}`}>
            <Button
              small
              title={t('Unblock')}
              look="quiet"
              onPress={() =>
                attempt(async () => {
                  await must(supabase.from('blocks').delete().match({ blocker: me, blocked: person.id }));
                  reloadBlocked();
                })
              }
            />
          </PersonRow>
        ))}
      </ScrollView>
    </Sheet>
  );
}

function Choice({
  label,
  on,
  round,
  onPress,
  style,
  children,
}: {
  label: string;
  on: boolean;
  round?: boolean;
  style?: ViewStyle;
  onPress: () => void;
  children: ReactNode;
}) {
  const { color } = useLook();
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={on}
      accessibilityLabel={label}
      onPress={() => {
        feel();
        onPress();
      }}
      style={[styles.choice, style]}>
      <View style={[styles.ring, round && styles.round, { borderColor: on ? color.brandText : 'transparent' }]}>
        {children}
      </View>
      <View style={styles.name}>
        {on && (
          <Animated.View entering={ZoomIn.duration(180)}>
            <Icon name="checkmark-circle" size={17} color={color.brandText} />
          </Animated.View>
        )}
        <Txt weight={on ? 'semibold' : 'regular'} style={{ fontSize: 13, lineHeight: 18 }}>
          {label}
        </Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  themes: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, paddingHorizontal: 10, paddingTop: 8 },
  choice: { width: '33.33%', paddingHorizontal: 6, gap: 7 },
  ring: { borderWidth: 2, borderRadius: 20, padding: 3 },
  round: { alignSelf: 'center', borderRadius: 36 },
  swatch: { width: 60, height: 60, borderRadius: 30, borderWidth: 1 },
  name: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4 },
  wallpapers: { paddingHorizontal: 10, paddingTop: 8 },
  paper: { width: 84, height: 140, borderRadius: 15, borderWidth: 1, overflow: 'hidden' },
});
