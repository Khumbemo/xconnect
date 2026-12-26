export type Person = { id: string; username: string; full_name: string; avatar_path: string | null };
export type Profile = Person & { bio: string };

export type Post = {
  id: string;
  author: Person;
  kind: 'update' | 'safe';
  body: string;
  image_path: string | null;
  created_at: string;
  reactions: { user_id: string; emoji: string }[];
  comments: { count: number }[];
};

export type Story = { id: string; author: Person; image_path: string; caption: string; created_at: string };

export type Chat = {
  id: string;
  title: string;
  is_group: boolean;
  other_id: string | null;
  avatar_path: string | null;
  last_body: string | null;
  last_at: string;
  last_mine: boolean | null;
  unread: number;
};

export type Message = {
  id: string;
  sender: string;
  body: string;
  image_path: string | null;
  created_at: string;
};

export type Position = { user_id: string; lat: number; lng: number; updated_at: string };

export type Pickup = {
  id: string;
  requester: Person;
  driver: Person | null;
  sos: boolean;
  note: string;
  status: 'waiting' | 'coming' | 'done' | 'cancelled';
  created_at: string;
};
