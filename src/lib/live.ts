import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { supabase } from './supabase';

type Change = { table: string; eventType: string; new: Record<string, any> };
type Listener = (change: Change | null) => void;
const listeners = new Set<Listener>();
const emit = (change: Change | null) => listeners.forEach((l) => l(change));

/** One connection for the whole app. Supabase only sends rows this user may read. */
export function startLive() {
  const channel = supabase
    .channel('live')
    .on('postgres_changes', { event: '*', schema: 'public' }, (p) => emit(p as unknown as Change))
    // The database feed goes live a few seconds after the channel says it is
    // subscribed, and on every reconnect. Anything missed until then is picked up
    // here: null means "anything may have changed".
    .on('system', {}, ({ status }) => status === 'ok' && emit(null))
    .subscribe();
  const app = AppState.addEventListener('change', (state) => state === 'active' && emit(null));
  return () => {
    app.remove();
    supabase.removeChannel(channel);
  };
}

export function onLive(listener: Listener) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Loads data, then reloads it when one of `tables` changes or the screen is reopened. */
export function useLive<T>(load: () => Promise<T>, tables: string[], deps: unknown[] = []) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string>();
  const latest = useRef(0);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => {
    const run = ++latest.current;
    try {
      const next = await load();
      if (run !== latest.current) return;
      setData(next);
      setError(undefined);
    } catch (e) {
      if (run === latest.current) setError(e instanceof Error ? e.message : String(e));
    }
  }, deps);

  // Not useFocusEffect: a screen that opens right after signing in can miss its
  // focus event, and would then wait for ever.
  const focused = useIsFocused();
  useEffect(() => {
    // The tab next to the open one is loaded too, so a swipe never arrives at an empty screen.
    if (focused || !latest.current) reload();
  }, [focused, reload]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onLive((change) => {
      if (change && !tables.includes(change.table)) return;
      clearTimeout(timer);
      timer = setTimeout(reload, 150); // several rows often change together
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload]);

  return { data, error, reload };
}
