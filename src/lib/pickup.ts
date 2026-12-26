import { useLive } from './live';
import { useMyId } from './session';
import { must, supabase } from './supabase';
import type { Pickup } from './types';

const person = 'id, username, full_name, avatar_path';

/** Open pickups this user is part of: their own first, then SOS, then newest. */
export function usePickups() {
  const me = useMyId();
  const { data, reload } = useLive(
    async () => {
      const rows = (await must(
        supabase
          .from('pickups')
          .select(
            `id, sos, note, status, created_at,
            requester:profiles!pickups_requester_fkey(${person}), driver:profiles!pickups_driver_fkey(${person})`,
          )
          .in('status', ['waiting', 'coming'])
          .gt('created_at', new Date(Date.now() - 12 * 3600 * 1000).toISOString())
          .order('created_at', { ascending: false }),
      )) as unknown as Pickup[];
      const rank = (p: Pickup) => (p.requester.id === me ? 0 : p.driver?.id === me ? 1 : p.sos ? 2 : 3);
      return (
        rows
          .filter((p) => p.requester)
          // Somebody else is on the way, so there is nothing left for me to do.
          .filter((p) => p.sos || p.status === 'waiting' || [p.requester.id, p.driver?.id].includes(me))
          .sort((a, b) => rank(a) - rank(b))
      );
    },
    ['pickups'],
    [me],
  );
  return { pickups: data ?? [], reload };
}
