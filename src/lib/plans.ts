import { useLive } from './live';
import { useMyId } from './session';
import { must, supabase } from './supabase';
import type { Person } from './types';

export type Answer = 'waiting' | 'going' | 'maybe' | 'no';
export type Guest = { user_id: string; answer: Answer; remind_minutes: number | null; person: Person | null };
export type Plan = {
  id: string;
  title: string;
  place: string;
  lat: number | null;
  lng: number | null;
  starts_at: string;
  note: string;
  host: Person | null;
  /** Null once this user has left the chat. */
  chat: { id: string } | null;
  guests: Guest[];
  /** This user's own row in `guests`. */
  mine: Guest;
};

const person = 'id, username, full_name, avatar_path';

/** Plans this user hosts or is invited to, soonest first. They stay for six hours after the start. */
export function usePlans() {
  const me = useMyId();
  const { data, error, reload } = useLive(
    async () => {
      const rows = (await must(
        supabase
          .from('plans')
          .select(
            `id, title, place, lat, lng, starts_at, note, host:profiles!plans_host_fkey(${person}), chat:conversations(id),
            guests:plan_guests(user_id, answer, remind_minutes, person:profiles!plan_guests_user_id_fkey(${person}))`,
          )
          .gt('starts_at', new Date(Date.now() - 6 * 3600 * 1000).toISOString())
          .order('starts_at', { ascending: true }),
      )) as unknown as Omit<Plan, 'mine'>[];
      return rows.flatMap((plan) => {
        const mine = plan.guests.find((g) => g.user_id === me);
        return mine ? [{ ...plan, mine }] : [];
      });
    },
    ['plans', 'plan_guests'],
    [me],
  );
  return { plans: data, error, reload };
}
