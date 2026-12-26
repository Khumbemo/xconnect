import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { AppState, Linking, Platform } from 'react-native';

import { confirm } from './say';
import { must, supabase } from './supabase';
import { t } from './words';

const TASK = 'xconnect-location';

// The phone reports its position only while the server says somebody is allowed
// to see it. The server answers every report with "keep going" or "stop".

async function report({ coords }: Location.LocationObject) {
  const { data: keepGoing, error } = await supabase.rpc('update_location', {
    new_lat: coords.latitude,
    new_lng: coords.longitude,
    new_accuracy: coords.accuracy,
  });
  if (!error && !keepGoing) await stop();
}

if (Platform.OS !== 'web') {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
    const last = data?.locations.at(-1);
    if (!error && last) await report(last);
  });
}

// Used where background tracking is unavailable: browsers and Expo Go.
let watcher: Location.LocationSubscription | undefined;

async function stop() {
  watcher?.remove();
  watcher = undefined;
  if (Platform.OS !== 'web' && (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false))) {
    await Location.stopLocationUpdatesAsync(TASK);
  }
}

async function start() {
  if (watcher) return;
  const options = { accuracy: Location.Accuracy.High, timeInterval: 10000, distanceInterval: 15 };
  if (Platform.OS !== 'web') {
    if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) return;
    try {
      return await Location.startLocationUpdatesAsync(TASK, {
        ...options,
        showsBackgroundLocationIndicator: true,
        pausesUpdatesAutomatically: false,
        foregroundService: {
          notificationTitle: t('XConnect is sharing your location'),
          notificationBody: t('Open the map to see who can view it or to stop.'),
          notificationColor: '#1B6FD0',
        },
      });
    } catch (e) {
      console.warn('Background location is unavailable, sharing only while the app is open.', e);
    }
  }
  watcher = await Location.watchPositionAsync(options, report);
}

async function sync() {
  if (AppState.currentState === 'background') return;
  if (!(await must(supabase.rpc('am_i_visible')))) return stop();
  if (!(await Location.getForegroundPermissionsAsync()).granted) return;
  await start();
  // Don't make a friend wait for the first movement.
  await report(await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
}

/** Starts or stops tracking to match who may currently see this user. One at a time. */
let queue = Promise.resolve();
export function syncTracking() {
  queue = queue.then(sync).catch((e) => console.warn('Location sync failed', e));
  return queue;
}

export const stopTracking = stop;

/** Asks for location access. Call before anything that shares a position. */
export async function allowLocation() {
  const { granted, canAskAgain } = await Location.requestForegroundPermissionsAsync();
  if (granted) return true;
  confirm(
    t('XConnect can’t see your location'),
    t('Your friends won’t be able to find you until you allow location access in settings.'),
    canAskAgain ? 'OK' : t('Open settings'),
    () => void (!canAskAgain && Platform.OS !== 'web' && Linking.openSettings()),
  );
  return false;
}

export function directionsTo(point: { lat: number; lng: number }) {
  return Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${point.lat},${point.lng}`);
}
