import { useLive } from './live';
import { must, supabase } from './supabase';
import type { Post } from './types';

const fields = `id, kind, body, image_path, created_at,
  author:profiles!posts_author_fkey(id, username, full_name, avatar_path),
  reactions(user_id, emoji), comments(count)`;

/** Newest first. Pass an author for one person's posts, or an id for a single post. */
export function usePosts({ author, id, limit = 30 }: { author?: string; id?: string; limit?: number }) {
  return useLive(
    async () => {
      let query = supabase.from('posts').select(fields).order('created_at', { ascending: false }).limit(limit);
      if (author) query = query.eq('author', author);
      if (id) query = query.eq('id', id);
      return (await must(query)) as unknown as Post[];
    },
    ['posts', 'reactions', 'comments', 'friendships'],
    [author, id, limit],
  );
}
