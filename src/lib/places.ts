import * as Location from 'expo-location';
import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import type { Pin } from '@/components/map-html';

import { useFriends } from './friends';
import { useLive } from './live';
import { useLook } from './look';
import { useMyId } from './session';
import { must, supabase } from './supabase';
import type { Pickup, Position } from './types';

/** This phone's own position. `closely` is for finding the way: exact, and every second. */
export function useMyPosition(closely = false) {
  const [point, setPoint] = useState<{ lat: number; lng: number; heading?: number }>();
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    let watch: Location.LocationSubscription | undefined;
    let left = false;
    (async () => {
      if (!(await Location.getForegroundPermissionsAsync()).granted || left) return;
      const options = closely
        ? { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 2 }
        : { accuracy: Location.Accuracy.Balanced, distanceInterval: 20 };
      watch = await Location.watchPositionAsync(options, ({ coords }) =>
        setPoint({
          lat: coords.latitude,
          lng: coords.longitude,
          // A phone that hardly moves doesn't know which way it is going.
          heading: coords.heading !== null && (coords.speed ?? 0) > 1 ? coords.heading : undefined,
        }),
      );
      if (left) watch.remove();
    })().catch((e) => console.warn('No position for this phone', e));
    return () => {
      left = true;
      watch?.remove();
    };
  }, [focused, closely]);
  return point;
}

/** Everybody this user may see on the map right now. */
export function usePlaces(pickups: Pickup[]) {
  const me = useMyId();
  const { t, language } = useLook();
  const mine = useMyPosition();
  const { friends } = useFriends();
  const { data: positions, reload } = useLive(
    async () =>
      (await must(supabase.from('locations').select('user_id, lat, lng, updated_at').neq('user_id', me))) as Position[],
    ['locations', 'location_shares', 'pickups', 'friendships'],
    [me],
  );

  // Shares also run out by themselves, which sends no update.
  useEffect(() => {
    const timer = setInterval(reload, 30000);
    return () => clearInterval(timer);
  }, [reload]);

  const seen = friends.flatMap((friend) => {
    const at = positions?.find((p) => p.user_id === friend.id);
    return at ? [{ friend, at }] : [];
  });

  const pins = useMemo<Pin[]>(() => {
    const look = (id: string) => {
      const pickup = pickups.find((p) => p.requester.id === id);
      return pickup ? (pickup.sos ? 'sos' : 'pickup') : 'friend';
    };
    return [
      ...(mine ? [{ id: me, name: t('You'), ...mine, look: 'me' as const }] : []),
      ...seen.map(({ friend, at }) => ({
        id: friend.id,
        name: friend.full_name.split(' ')[0],
        lat: at.lat,
        lng: at.lng,
        look: look(friend.id) as Pin['look'],
      })),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mine, positions, friends, pickups, me, language]);

  return { mine, seen, pins, positions, reload };
}
