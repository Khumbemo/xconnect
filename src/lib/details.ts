import { useLive } from './live';
import { must, supabase } from './supabase';

/** What somebody chose to fill in about themselves. Only friends can read it. */
export type Details = {
  designation: string;
  workplace: string;
  education: string;
  lives_in: string;
  hometown: string;
  /** A day in the year 2000: only the day and month count. */
  birthday: string | null;
  blood_group: string;
  phone: string;
  emergency_name: string;
  emergency_phone: string;
};

export const noDetails: Details = {
  designation: '',
  workplace: '',
  education: '',
  lives_in: '',
  hometown: '',
  birthday: null,
  blood_group: '',
  phone: '',
  emergency_name: '',
  emergency_phone: '',
};

const columns = Object.keys(noDetails).join(', ');

export async function loadDetails(id: string) {
  const row = (await must(
    supabase.from('profile_details').select(columns).eq('user_id', id).maybeSingle(),
  )) as unknown as Details | null;
  return row ?? noDetails;
}

/** Nobody chosen yet: nothing to load. */
export function useDetails(id?: string) {
  const { data } = useLive(async () => (id ? loadDetails(id) : undefined), ['friendships'], [id]);
  return data;
}
