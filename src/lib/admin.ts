import { useLive } from './live';
import { must, supabase } from './supabase';
import type { Person } from './types';

/** `login` is the email address or phone number of the account. */
export type Member = Person & { login: string; joined: string; last_seen: string | null };

/** Whether this is the one person who runs the app. The server decides, and checks it again for everything they do. */
export function useAdmin() {
  return useLive(async () => (await must(supabase.rpc('is_admin'))) as boolean, []).data === true;
}

export function useMembers() {
  return useLive(
    async () => ({
      members: (await must(supabase.rpc('admin_members'))) as Member[],
      joining: (await must(supabase.rpc('joining_open'))) as boolean,
    }),
    ['friendships'],
  );
}
