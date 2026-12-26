import { useLive } from './live';
import { useMyId } from './session';
import { must, supabase } from './supabase';
import type { Profile } from './types';

export function useMyProfile() {
  const me = useMyId();
  const { data, error, reload } = useLive(
    async () => (await must(supabase.from('profiles').select().eq('id', me).single())) as Profile,
    [],
    [me],
  );
  return { profile: data, error, reload };
}
