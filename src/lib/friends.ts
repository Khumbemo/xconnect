import { useLive } from './live';
import { useMyId } from './session';
import { must, supabase } from './supabase';
import type { Person } from './types';

const person = 'id, username, full_name, avatar_path';
type Row = { requester: Person; addressee: Person; accepted: boolean };

export function useFriends() {
  const me = useMyId();
  const { data, error, reload } = useLive(
    async () => {
      const rows = (await must(
        supabase.from('friendships').select(`accepted, requester:profiles!friendships_requester_fkey(${person}),
            addressee:profiles!friendships_addressee_fkey(${person})`),
      )) as unknown as Row[];
      const other = (r: Row) => (r.requester.id === me ? r.addressee : r.requester);
      return {
        friends: rows
          .filter((r) => r.accepted)
          .map(other)
          .sort((a, b) => a.full_name.localeCompare(b.full_name)),
        received: rows.filter((r) => !r.accepted && r.addressee.id === me).map(other),
        sent: rows.filter((r) => !r.accepted && r.requester.id === me).map(other),
      };
    },
    ['friendships'],
    [me],
  );
  return {
    friends: data?.friends ?? [],
    received: data?.received ?? [],
    sent: data?.sent ?? [],
    loading: !data,
    error,
    reload,
  };
}
