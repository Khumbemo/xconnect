import { useLive } from './live';
import { must, supabase } from './supabase';
import type { Chat } from './types';

export function useChats() {
  const { data, error } = useLive(
    () => must(supabase.rpc('my_chats')) as Promise<Chat[]>,
    ['messages', 'conversation_members'],
  );
  return { chats: data, error };
}
