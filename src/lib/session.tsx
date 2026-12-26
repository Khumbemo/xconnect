import type { Session } from '@supabase/supabase-js';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { onLive, startLive } from './live';
import { registerPush, unregisterPush } from './push';
import { supabase } from './supabase';
import { stopTracking, syncTracking } from './tracking';

const Context = createContext<Session | null | undefined>(undefined);

/** undefined while loading, null when signed out. */
export const useSession = () => useContext(Context);

/** The signed-in user's id. Only for screens behind sign-in. */
export const useMyId = () => useContext(Context)?.user.id ?? '';

const affectsTracking = ['location_shares', 'pickups', 'friendships'];

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  useEffect(() => {
    if (!userId) return;
    registerPush();
    const stopLive = startLive();
    const stopListening = onLive((change) => {
      if (!change || affectsTracking.includes(change.table)) syncTracking();
    });
    const beat = async () => {
      if (AppState.currentState === 'background') return;
      await supabase.rpc('touch_presence');
      // The admin may have removed this account. The sign-in on this phone would outlive it for up to an hour.
      const { data } = await supabase.from('profiles').select('id').eq('id', userId);
      if (data?.length === 0) signOut();
    };
    beat();
    const heartbeat = setInterval(beat, 60000);
    return () => {
      stopLive();
      stopListening();
      clearInterval(heartbeat);
    };
  }, [userId]);

  return <Context.Provider value={session}>{children}</Context.Provider>;
}

export async function signOut() {
  await unregisterPush();
  await stopTracking();
  await supabase.auth.signOut({ scope: 'local' });
}
