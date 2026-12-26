import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { distance } from '@/lib/format';
import { useLook } from '@/lib/look';
import { attempt, confirm } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';
import { sos as red, white } from '@/lib/theme';
import { allowLocation, syncTracking } from '@/lib/tracking';
import type { Pickup } from '@/lib/types';

import { Avatar, Button, Icon, Press, Txt } from './ui';

type Point = { lat: number; lng: number };

/** A pickup: who, how far, and what to do next. */
export function PickupSign({
  pickup,
  theirs,
  mine,
  onChanged,
  onPress,
  compact,
}: {
  pickup: Pickup;
  /** Where the other person is, if known. */
  theirs?: Point;
  mine?: Point;
  onChanged: () => void;
  onPress?: () => void;
  compact?: boolean;
}) {
  const me = useMyId();
  const { color, t } = useLook();
  const { requester, driver, sos } = pickup;
  const iAsked = requester.id === me;
  const iDrive = driver?.id === me;

  const other = iAsked ? (driver ?? requester) : requester;

  const title = iAsked
    ? driver
      ? t('{name} is on the way', { name: driver.full_name })
      : sos
        ? t('SOS sent to your friends')
        : t('Waiting for someone to say yes')
    : iDrive
      ? t('Go to {name}', { name: requester.full_name })
      : `${requester.full_name} ${sos ? t('sent an SOS') : t('needs a pickup')}`;

  const facts = [
    theirs && mine && distance(mine, theirs),
    !iAsked && !theirs && t('Waiting for their location'),
    !iAsked && !iDrive && driver && t('{name} is on the way', { name: driver.full_name }),
    pickup.note && `“${pickup.note}”`,
  ].filter(Boolean);

  const call = (fn: string, args: object) => async () => {
    await attempt(() => must(supabase.rpc(fn, { pickup: pickup.id, ...args })));
    onChanged();
    await syncTracking();
  };

  // Only the compact sign is one big button. Wrapping the full sign in a
  // Pressable would hide its own buttons from screen readers.
  const text = sos ? white : color.onBrand;
  const Post = onPress ? Press : View;
  return (
    <Post onPress={onPress} style={[styles.post, { backgroundColor: sos ? red : color.brand }]}>
      <View style={styles.top}>
        <Avatar name={other.full_name} path={other.avatar_path} size={46} />
        <View style={{ flex: 1 }}>
          <Txt size="lead" weight="heavy" tone={text}>
            {title}
          </Txt>
          {facts.map((fact) => (
            <Txt key={String(fact)} tone={text}>
              {fact}
            </Txt>
          ))}
        </View>
        {compact && <Icon name="chevron-forward" size={22} color={text} />}
      </View>
      {!compact && (
        <View style={styles.actions}>
          {!iAsked && !driver && (
            <Button
              style={styles.action}
              title={t('On my way')}
              icon="car"
              look="accent"
              onPress={async () => {
                // They can still go if they'd rather not show where they are.
                await allowLocation();
                await call('take_pickup', {})();
              }}
            />
          )}
          {!iAsked && theirs && (
            <Button
              style={styles.action}
              title={t('Directions')}
              icon="navigate"
              look="onBrand"
              onPress={() => router.push({ pathname: '/directions', params: { friend: other.id } })}
            />
          )}
          {(iDrive || (iAsked && (driver || sos))) && (
            <Button
              style={styles.action}
              title={sos && !iDrive ? t('I’m safe now') : t('We’ve met up')}
              icon="checkmark"
              look={iDrive || sos ? 'onBrand' : 'accent'}
              onPress={call('end_pickup', { finished: true })}
            />
          )}
          {iDrive && (
            <Button
              style={styles.action}
              title={t('Can’t make it')}
              look="onBrand"
              onPress={call('end_pickup', { finished: false })}
            />
          )}
          {iAsked && !sos && (
            <Button
              style={styles.action}
              title={t('Cancel')}
              look="onBrand"
              onPress={() =>
                confirm(
                  t('Cancel this pickup?'),
                  t('Your friends will stop seeing where you are.'),
                  t('Cancel pickup'),
                  call('end_pickup', { finished: false }),
                )
              }
            />
          )}
        </View>
      )}
    </Post>
  );
}

const styles = StyleSheet.create({
  post: { borderRadius: 16, padding: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  action: { flexGrow: 1 },
});
