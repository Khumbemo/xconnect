import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';
if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error('Copy .env.example to .env and fill in your Supabase URL and key.');
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: {
    storage: Platform.OS === 'web' ? undefined : AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Unwraps a Supabase result: returns the data or throws the error. */
export async function must<R extends { data: unknown; error: { message: string } | null }>(query: PromiseLike<R>) {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return data as NonNullable<R['data']>;
}
