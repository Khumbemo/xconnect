import { useLive } from './live';
import { must, supabase } from './supabase';

export type Celebration = {
  id: string;
  conversation_id: string;
  name: string;
  occasion: string;
  /** A day, as in dayKey. */
  next_on: string;
  mine: boolean;
};

/** The hidden calendar. The server leaves out whatever is about the person asking. */
export function useCelebrations() {
  const { data, error, reload } = useLive(
    () => must(supabase.rpc('my_celebrations')) as Promise<Celebration[]>,
    ['conversation_members'],
  );
  return { celebrations: data, error, reload };
}
