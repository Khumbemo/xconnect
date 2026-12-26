import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { feel } from '@/lib/feel';
import { useFriends } from '@/lib/friends';
import { useLook } from '@/lib/look';
import { attempt, confirm, say } from '@/lib/say';
import { must, supabase } from '@/lib/supabase';
import { sos, white } from '@/lib/theme';
import { allowLocation, syncTracking } from '@/lib/tracking';

import { Icon, type IconName, Press, Txt } from './ui';

const HOLD = 1200;

/** The four things you do about where people are. */
export function QuickActions({
  asked,
  onChanged,
}: {
  /** My own pickup is open. */ asked: boolean;
  onChanged: () => void;
}) {
  const { color, t } = useLook();
  const { friends } = useFriends();

  const homeSafe = () =>
    confirm(
      t('Tell your friends you’re home?'),
      t('Everyone you’re friends with gets a notification.'),
      t('Tell them'),
      () =>
        attempt(async () => {
          await must(supabase.from('posts').insert({ kind: 'safe', body: 'Got home safe' }));
        }),
    );

  const sendSos = () =>
    attempt(async () => {
      if (!friends.length) throw new Error(t('Add a friend first. An SOS goes to your friends.'));
      // Send it even without location: friends should still know.
      await must(supabase.rpc('request_pickup', { friends: friends.map((f) => f.id), pickup_note: '', is_sos: true }));
      onChanged();
      if (await allowLocation()) await syncTracking();
    });

  // Fills up while it is held. Letting go early sends nothing.
  const held = useSharedValue(0);
  const fill = useAnimatedStyle(() => ({ height: `${held.value * 100}%` }));

  return (
    <View style={styles.row}>
      <Action
        icon="car"
        label={t('Pick me up')}
        bg={color.brand}
        fg={color.onBrand}
        disabled={asked}
        onPress={() => router.push('/ask-pickup')}
      />
      <Action
        icon="location"
        label={t('Share my location')}
        bg={color.tint}
        fg={color.brandText}
        onPress={() => router.push('/share-location')}
      />
      <Action icon="home" label={t('I’m home safe')} bg={color.tint} fg={color.brandText} onPress={homeSafe} />
      <Press
        accessibilityRole="button"
        accessibilityLabel={t('Hold for SOS')}
        accessibilityHint={t('Sends your location to all your friends')}
        disabled={asked}
        delayLongPress={HOLD}
        onLongPress={() => {
          feel('heavy');
          sendSos();
        }}
        onPress={() => say(t('Hold to send an SOS'), t('Keep holding for a second to alert all your friends.'))}
        onPressIn={() => {
          feel();
          held.value = withTiming(1, { duration: HOLD });
        }}
        onPressOut={() => {
          held.value = withTiming(0, { duration: 200 });
        }}
        style={[styles.action, asked && styles.off]}>
        <View style={[styles.tile, { backgroundColor: sos }]}>
          <Animated.View style={[styles.fill, fill]} />
          <Txt weight="heavy" tone={white}>
            SOS
          </Txt>
        </View>
        <Txt style={styles.label}>{t('Hold for SOS')}</Txt>
      </Press>
    </View>
  );
}

function Action({
  icon,
  label,
  bg,
  fg,
  disabled,
  onPress,
}: {
  icon: IconName;
  label: string;
  bg: string;
  fg: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[styles.action, disabled && styles.off]}>
      <View style={[styles.tile, { backgroundColor: bg }]}>
        <Icon name={icon} size={25} color={fg} />
      </View>
      <Txt style={styles.label}>{label}</Txt>
    </Press>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 16 },
  action: { flex: 1, alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  off: { opacity: 0.4 },
  tile: { width: 58, height: 58, borderRadius: 20, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  fill: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  label: { fontSize: 12, lineHeight: 15, textAlign: 'center' },
});
