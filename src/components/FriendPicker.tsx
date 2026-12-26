import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';

import { useLook } from '@/lib/look';
import type { Person } from '@/lib/types';

import { PersonRow } from './ui';

export function FriendPicker({
  friends,
  chosen,
  onChange,
}: {
  friends: Person[];
  chosen: string[];
  onChange: (ids: string[]) => void;
}) {
  const { color } = useLook();
  return friends.map((friend) => {
    const on = chosen.includes(friend.id);
    const toggle = () => onChange(on ? chosen.filter((id) => id !== friend.id) : [...chosen, friend.id]);
    return (
      <PersonRow key={friend.id} person={friend} detail={`@${friend.username}`} onPress={toggle}>
        <Pressable
          accessibilityRole="checkbox"
          aria-checked={on}
          accessibilityLabel={friend.full_name}
          onPress={toggle}
          hitSlop={8}>
          <Ionicons
            name={on ? 'checkmark-circle' : 'ellipse-outline'}
            size={28}
            color={on ? color.brandText : color.muted}
          />
        </Pressable>
      </PersonRow>
    );
  });
}
