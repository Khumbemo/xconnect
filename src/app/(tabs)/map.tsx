import { router } from 'expo-router';
import { useEffect, useMemo, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MapCanvas, type MapHandle } from '@/components/MapCanvas';
import type { Pin } from '@/components/map-html';
import { PickupSign } from '@/components/PickupSign';
import { PlanRow } from '@/components/PlanRow';
import { QuickActions } from '@/components/QuickActions';
import { useTabBarSpace } from '@/components/TabBar';
import { Button, Heading, IconButton, PersonRow, Sheet, Txt } from '@/components/ui';
import { ago, clock, distance } from '@/lib/format';
import { useLive } from '@/lib/live';
import { useLook } from '@/lib/look';
import { usePickups } from '@/lib/pickup';
import { usePlaces } from '@/lib/places';
import { usePlans } from '@/lib/plans';
import { attempt } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';
import { allowLocation, syncTracking } from '@/lib/tracking';
import type { Person } from '@/lib/types';

const person = 'id, username, full_name, avatar_path';
type Share = { viewer: Person; expires_at: string | null };
type Request = { id: string; asker: Person };

export default function MapScreen() {
  const me = useMyId();
  const { color, t, theme, language } = useLook();
  const space = useTabBarSpace();
  const { top } = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const { pickups, reload: reloadPickups } = usePickups();
  const { mine, seen, pins, positions, reload: reloadPositions } = usePlaces(pickups);

  const { plans, reload: reloadPlans } = usePlans();
  const planPins = useMemo<Pin[]>(
    () =>
      (plans ?? []).flatMap((p) =>
        p.lat !== null && p.lng !== null && p.mine.answer !== 'no'
          ? [{ id: p.id, name: p.title, lat: p.lat, lng: p.lng, look: 'plan' }]
          : [],
      ),
    [plans],
  );
  const allPins = useMemo(() => [...pins, ...planPins], [pins, planPins]);

  const { data: shares, reload: reloadShares } = useLive(
    async () =>
      (await must(
        supabase
          .from('location_shares')
          .select(`expires_at, viewer:profiles!location_shares_viewer_fkey(${person})`)
          .eq('owner', me)
          .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`),
      )) as unknown as Share[],
    ['location_shares'],
    [me],
  );
  const { data: requests, reload: reloadRequests } = useLive(
    async () =>
      (await must(
        supabase
          .from('location_requests')
          .select(`id, asker:profiles!location_requests_asker_fkey(${person})`)
          .eq('target', me),
      )) as unknown as Request[],
    ['location_requests'],
    [me],
  );

  // Shares also run out by themselves, which sends no update.
  useEffect(() => {
    const timer = setInterval(reloadShares, 30000);
    return () => clearInterval(timer);
  }, [reloadShares]);

  const answer = (request: Request, hours: number | null) =>
    attempt(async () => {
      if (hours && !(await allowLocation())) return;
      await must(supabase.rpc('answer_location', { request: request.id, hours }));
      reloadRequests();
      reloadShares();
      await syncTracking();
    });

  const stopSharing = (share: Share) =>
    attempt(async () => {
      await must(supabase.from('location_shares').delete().match({ owner: me, viewer: share.viewer.id }));
      reloadShares();
      await syncTracking();
    });

  const iAsked = pickups.some((p) => p.requester.id === me);

  return (
    <View style={{ flex: 1, paddingTop: top, backgroundColor: color.bar }}>
      <View style={[styles.map, { backgroundColor: color.line }]}>
        <MapCanvas key={theme} ref={map} pins={allPins} />
      </View>
      <Sheet>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: pickups.length ? 16 : 0, paddingBottom: space }}>
          <View style={styles.top}>
            {pickups.map((pickup) => {
              const other = pickup.requester.id === me ? pickup.driver?.id : pickup.requester.id;
              return (
                <PickupSign
                  key={pickup.id}
                  pickup={pickup}
                  mine={mine}
                  theirs={positions?.find((p) => p.user_id === other)}
                  onChanged={() => {
                    reloadPickups();
                    reloadPositions();
                  }}
                />
              );
            })}
          </View>

          <QuickActions asked={iAsked} onChanged={reloadPickups} />

          {requests?.map((request) => (
            <PersonRow key={request.id} person={request.asker} detail={t('Wants to know where you are')}>
              <Button small title={t('Share 1 h')} onPress={() => answer(request, 1)} />
              <Button small title={t('No')} look="quiet" onPress={() => answer(request, null)} />
            </PersonRow>
          ))}

          <View style={styles.schedule}>
            <View style={{ flex: 1 }}>
              <Heading>{t('Schedule')}</Heading>
            </View>
            <Button small title={t('New plan')} icon="add" onPress={() => router.push('/edit-plan')} />
          </View>
          {plans?.map((plan) => (
            <PlanRow key={plan.id} plan={plan} onChanged={reloadPlans} />
          ))}
          {!plans?.length && (
            <Txt tone={color.muted} style={styles.note}>
              {t('Plan a visit or a day out, and invite your friends.')}
            </Txt>
          )}

          <Heading>{t('Friends you can see')}</Heading>
          {seen.map(({ friend, at }) => (
            <PersonRow
              key={friend.id}
              person={friend}
              detail={[mine && distance(mine, at), t('updated {when}', { when: ago(at.updated_at) })]
                .filter(Boolean)
                .join(', ')}
              onPress={() => map.current?.focus(friend.id)}>
              <IconButton
                icon="navigate"
                label={t('Directions')}
                tone={color.brandText}
                onPress={() => router.push({ pathname: '/directions', params: { friend: friend.id } })}
              />
            </PersonRow>
          ))}
          {!seen.length && (
            <Txt tone={color.muted} style={styles.note}>
              {t('Nobody is sharing with you right now. Open a friend from the Friends tab to ask where they are.')}
            </Txt>
          )}

          <Heading>{t('Who can see you')}</Heading>
          {shares?.map((share) => (
            <PersonRow
              key={share.viewer.id}
              person={share.viewer}
              detail={share.expires_at ? t('Until {time}', { time: clock(share.expires_at) }) : t('Until you stop')}>
              <Button small title={t('Stop')} look="danger" onPress={() => stopSharing(share)} />
            </PersonRow>
          ))}
          {!shares?.length && (
            <Txt tone={color.muted} style={styles.note}>
              {pickups.some((p) => [p.requester.id, p.driver?.id].includes(me))
                ? t('Only the people in your current pickup.')
                : t('Nobody. Your location is off.')}
            </Txt>
          )}
        </ScrollView>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: 16, paddingVertical: 2 },
  map: { height: '46%' },
  top: { paddingHorizontal: 16, gap: 10 },
  schedule: { flexDirection: 'row', alignItems: 'flex-end', paddingRight: 16 },
});
