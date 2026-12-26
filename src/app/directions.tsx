import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Pin } from '@/components/map-html';
import { MapCanvas, type MapHandle } from '@/components/MapCanvas';
import { TurnArrow } from '@/components/TurnArrow';
import { Avatar, Button, Icon, Sheet, Status, Txt } from '@/components/ui';
import { clock, duration, length, metresBetween, type Point } from '@/lib/format';
import { useFriends } from '@/lib/friends';
import { useLive } from '@/lib/live';
import { useLook } from '@/lib/look';
import { useMyPosition } from '@/lib/places';
import { findRoute, locate, type Mode, type Route, type Spot, type Turn } from '@/lib/route';
import { must, supabase } from '@/lib/supabase';
import { white } from '@/lib/theme';
import { allowLocation, directionsTo } from '@/lib/tracking';
import type { Position } from '@/lib/types';
import type { Word } from '@/lib/words';

const turnWords: Record<number, Word> = {
  0: 'Go straight',
  45: 'Keep right',
  90: 'Turn right',
  135: 'Sharp right',
  180: 'Turn around',
  [-45]: 'Keep left',
  [-90]: 'Turn left',
  [-135]: 'Sharp left',
};

/** The way to a friend, who may be moving, or to the place of a plan. */
export default function Directions() {
  const { friend, name, lat, lng } = useLocalSearchParams<{ friend: string; name: string; lat: string; lng: string }>();
  const { t } = useLook();
  const { friends } = useFriends();
  const [allowed, setAllowed] = useState<boolean>();
  useEffect(() => {
    allowLocation().then(setAllowed);
  }, []);
  const { data: seen, error } = useLive(
    async () =>
      friend
        ? ((await must(
            supabase.from('locations').select('user_id, lat, lng, updated_at').eq('user_id', friend),
          )) as Position[])
        : [],
    ['locations', 'location_shares', 'pickups', 'friendships'],
    [friend],
  );
  const person = friends.find((f) => f.id === friend);
  const place = useMemo(() => ({ lat: Number(lat), lng: Number(lng) }), [lat, lng]);
  const to = friend ? seen?.[0] : place;

  if (!allowed || !to) {
    return (
      <Sheet>
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <Status
            loading={allowed === undefined || !seen}
            error={error}
            title={allowed ? t('Their location is off') : t('XConnect can’t see your location')}
            hint={allowed ? t('Ask them to share it, then try again.') : undefined}
          />
          <Button title={t('Go back')} look="quiet" style={{ alignSelf: 'center' }} onPress={() => router.back()} />
        </View>
      </Sheet>
    );
  }
  return (
    <Trip
      to={to}
      name={person?.full_name ?? name ?? ''}
      picture={person && <Avatar name={person.full_name} path={person.avatar_path} size={44} />}
    />
  );
}

function Trip({ to, name, picture }: { to: Point; name: string; picture: React.ReactNode }) {
  const { color, t, theme } = useLook();
  const { top, bottom } = useSafeAreaInsets();
  const map = useRef<MapHandle>(null);
  const mine = useMyPosition(true);
  const [mode, setMode] = useState<Mode>('car');
  const [route, setRoute] = useState<Route>();
  const [spot, setSpot] = useState<Spot>();
  const [failed, setFailed] = useState<Word>();
  const [going, setGoing] = useState(false);
  const [free, setFree] = useState(false);

  // Asks for a way at the start, and for a new one when the traveller leaves the road or the friend moves on.
  const asked = useRef<{ mode: Mode; to: Point; at: number }>(undefined);
  // The trip may begin far from any road, so being off the road only counts after moving.
  const [from, setFrom] = useState<Point>();
  const lost = going && !!mine && !!from && !!spot && spot.off > 60 && metresBetween(from, mine) > 60;
  useEffect(() => {
    if (!mine || failed) return;
    const old = asked.current;
    if (old?.mode === mode) {
      const moved = metresBetween(old.to, to) > 100;
      if (!(lost || moved) || Date.now() - old.at < 10000) return;
    }
    const now = { mode, to, at: Date.now() };
    asked.current = now;
    findRoute(mine, to, mode)
      .catch((e) => {
        console.warn('No route', e);
        return null;
      })
      .then((found) => {
        if (asked.current !== now) return;
        if (found) {
          setRoute(found);
          setFrom(mine);
          setSpot(undefined);
        } else if (old?.mode === mode) {
          // Without a signal the old way is better than none. It asks again soon.
          asked.current = { ...old, at: now.at };
        } else {
          setFailed(
            found === null
              ? 'The way could not be loaded. Check your internet connection.'
              : 'No road on the map leads there.',
          );
        }
      });
  }, [mine, to, mode, lost, failed]);

  useEffect(() => {
    if (route && mine) setSpot((last) => locate(route, mine, last));
  }, [route, mine]);

  // On the road the arrow follows the road. Off it, it shows where the phone really is.
  const at = useMemo(() => {
    if (!spot || !mine) return;
    const { lat, lng, bearing } = spot.off < 40 ? spot : { ...mine, bearing: mine.heading ?? spot.bearing };
    return { lat, lng, bearing, index: spot.index };
  }, [spot, mine]);
  useEffect(() => {
    if (going && at) map.current?.drive({ ...at, follow: !free });
  }, [going, at, free]);

  const pins = useMemo<Pin[]>(
    () => [
      ...(mine && !going ? [{ id: 'me', name: t('You'), lat: mine.lat, lng: mine.lng, look: 'me' as const }] : []),
      { id: 'to', name: name.split(' ')[0], lat: to.lat, lng: to.lng, look: picture ? 'friend' : 'plan' },
    ],
    [mine, going, to, name, picture, t],
  );

  const left = route && Math.max(0, route.metres - (spot?.at ?? 0));
  const seconds = route && (route.seconds * left!) / route.metres;
  const there = !!mine && (metresBetween(mine, to) < 35 || (!!route && !!spot && spot.off < 40 && left! < 25));
  const ahead = route?.turns.filter((turn) => turn.kind !== 'depart' && turn.at > (spot?.at ?? 0) + 5) ?? [];

  const choose = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    setRoute(undefined);
    setSpot(undefined);
    setFailed(undefined);
  };

  return (
    <View style={{ flex: 1, backgroundColor: color.surface }}>
      <StatusBar style={(going ? color.onBrand === white : color.dark) ? 'light' : 'dark'} />
      <View style={{ flex: 1 }}>
        <MapCanvas key={theme} ref={map} pins={pins} route={route?.line} onFree={() => setFree(true)} />
        {going ? (
          <Banner there={there} lost={lost} ahead={ahead} from={spot?.at ?? 0} top={top} name={name} />
        ) : (
          <Round
            icon="chevron-back"
            label={t('Go back')}
            style={{ top: top + 10, left: 12 }}
            onPress={() => router.back()}
          />
        )}
        {going && free && (
          <Round
            icon="navigate"
            label={t('Back to where I am')}
            style={{ right: 12, bottom: 16 }}
            onPress={() => setFree(false)}
          />
        )}
      </View>

      <View style={[styles.panel, { paddingBottom: Math.max(bottom, 10) + 8, borderTopColor: color.line }]}>
        {!going && (
          <View style={styles.row}>
            {picture ?? <Icon name="location" size={28} color={color.brandText} />}
            <Txt size="lead" weight="heavy" numberOfLines={1} style={{ flex: 1 }}>
              {name}
            </Txt>
            <View accessibilityRole="radiogroup" style={[styles.modes, { backgroundColor: color.ground }]}>
              {(
                [
                  ['car', 'car', 'Drive'],
                  ['foot', 'walk', 'Walk'],
                ] as const
              ).map(([key, icon, label]) => (
                <Pressable
                  key={key}
                  accessibilityRole="radio"
                  aria-checked={mode === key}
                  accessibilityLabel={t(label)}
                  onPress={() => choose(key)}
                  style={[styles.mode, mode === key && { backgroundColor: color.brand }]}>
                  <Icon name={icon} size={21} color={mode === key ? color.onBrand : color.ink} />
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {failed ? (
          <>
            <Txt>{t(failed)}</Txt>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button
                title={t('Try again')}
                style={{ flex: 1 }}
                onPress={() => {
                  asked.current = undefined;
                  setFailed(undefined);
                }}
              />
              <Button title="Google Maps" look="quiet" style={{ flex: 1 }} onPress={() => directionsTo(to)} />
            </View>
          </>
        ) : (
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Txt weight="heavy" style={{ fontSize: 26, lineHeight: 32 }}>
                {there ? t('You’re there') : route ? duration(seconds!) : t('Finding the way…')}
              </Txt>
              {route && !there && (
                <Txt tone={color.muted}>
                  {t('{distance}, there at {time}', {
                    distance: length(left!),
                    time: clock(new Date(Date.now() + seconds! * 1000).toISOString()),
                  })}
                </Txt>
              )}
            </View>
            {going ? (
              <Button
                title={there ? t('Done') : t('End')}
                look={there ? 'primary' : 'danger'}
                onPress={() => router.back()}
              />
            ) : (
              <Button title={t('Start')} icon="navigate" disabled={!route || there} onPress={() => setGoing(true)} />
            )}
          </View>
        )}
      </View>
      {going && <Awake />}
    </View>
  );
}

/** The screen stays on while somebody follows it. */
function Awake() {
  useKeepAwake();
  return null;
}

function Banner({
  ahead,
  from,
  there,
  lost,
  top,
  name,
}: {
  ahead: Turn[];
  from: number;
  there: boolean;
  lost: boolean;
  top: number;
  name: string;
}) {
  const { color, t } = useLook();
  const [turn, then] = ahead;
  const say = (it: Turn) =>
    it.kind === 'arrive'
      ? t('You arrive')
      : it.kind === 'roundabout'
        ? t('Roundabout, exit {n}', { n: it.exit ?? 1 })
        : t(turnWords[it.angle]);
  const words = there ? t('You’re there') : lost ? t('Finding a new way…') : turn && say(turn);
  if (!words) return null;
  const road = there || turn?.kind === 'arrive' ? name : turn?.road;
  const plain = there || lost;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.banner, { paddingTop: top + 14, backgroundColor: color.brand }]}>
      <View style={[styles.row, { gap: 16 }]}>
        {!plain && <TurnArrow turn={turn} size={52} tone={color.onBrand} />}
        <View style={{ flex: 1 }}>
          {!plain && (
            <Txt weight="sign" tone={color.onBrand} style={{ fontSize: 30, lineHeight: 36 }}>
              {length(turn.at - from)}
            </Txt>
          )}
          <Txt size="title" weight="heavy" tone={color.onBrand}>
            {words}
          </Txt>
          {!!road && !lost && (
            <Txt tone={color.onBrand} numberOfLines={1}>
              {road}
            </Txt>
          )}
        </View>
      </View>
      {!plain && then && then.at - turn.at < 150 && (
        <View style={[styles.row, { gap: 8 }]}>
          <Txt weight="semibold" tone={color.onBrand}>
            {t('Then')}
          </Txt>
          <TurnArrow turn={then} size={22} tone={color.onBrand} />
        </View>
      )}
    </View>
  );
}

function Round({
  icon,
  label,
  style,
  onPress,
}: {
  icon: 'chevron-back' | 'navigate';
  label: string;
  style: { top?: number; left?: number; right?: number; bottom?: number };
  onPress: () => void;
}) {
  const { color } = useLook();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.round, style, { backgroundColor: color.bar }]}>
      <Icon name={icon} size={24} color={icon === 'navigate' ? color.brandText : color.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  panel: { paddingHorizontal: 16, paddingTop: 14, gap: 14, borderTopWidth: StyleSheet.hairlineWidth },
  modes: { flexDirection: 'row', borderRadius: 22, padding: 3 },
  mode: { width: 48, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 6,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  round: {
    position: 'absolute',
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 2px 10px rgba(0, 0, 0, 0.25)',
  },
});
