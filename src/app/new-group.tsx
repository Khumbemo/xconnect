import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FriendPicker } from '@/components/FriendPicker';
import { Button, Field, Heading, Sheet } from '@/components/ui';
import { useFriends } from '@/lib/friends';
import { useLook } from '@/lib/look';
import { attempt } from '@/lib/say';
import { must, supabase } from '@/lib/supabase';

export default function NewGroup() {
  const { friends } = useFriends();
  const [title, setTitle] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const { t } = useLook();
  const { bottom } = useSafeAreaInsets();
  return (
    <Sheet>
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <Field label={t('Group name')} value={title} onChangeText={setTitle} maxLength={60} />
        </View>
        <Heading>{t('Who’s in it')}</Heading>
        <FriendPicker friends={friends} chosen={members} onChange={setMembers} />
      </ScrollView>
      <Button
        title={t('Create group')}

        disabled={!title.trim() || !members.length}
        style={{ margin: 16, marginTop: 8, marginBottom: Math.max(bottom, 16) }}
        onPress={() =>
          attempt(async () => {
            const id = await must(supabase.rpc('start_group', { group_title: title.trim(), members }));
            router.replace(`/chat/${id}`);
          })
        }
      />
    </Sheet>
  );
}
