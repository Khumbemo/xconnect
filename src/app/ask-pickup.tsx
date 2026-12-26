import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FriendPicker } from '@/components/FriendPicker';
import { Button, Field, Heading, Sheet, Status } from '@/components/ui';
import { useFriends } from '@/lib/friends';
import { useLook } from '@/lib/look';
import { attempt } from '@/lib/say';
import { must, supabase } from '@/lib/supabase';
import { allowLocation, syncTracking } from '@/lib/tracking';

export default function AskPickup() {
  const { friends, loading, error } = useFriends();
  const [note, setNote] = useState('');
  const [chosen, setChosen] = useState<string[]>([]);
  const { t } = useLook();
  const { bottom } = useSafeAreaInsets();
  return (
    <Sheet>
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <Field
            label={t('Where to find you (optional)')}
            placeholder={t('By the main gate')}
            value={note}
            onChangeText={setNote}
            maxLength={200}
          />
        </View>
        <Heading>{t('Who can come?')}</Heading>
        <FriendPicker friends={friends} chosen={chosen} onChange={setChosen} />
        {!friends.length && (
          <Status
            loading={loading}
            error={error}
            title={t('No friends yet')}
            hint={t('Add a friend first, then you can ask them.')}
          />
        )}
      </ScrollView>
      <Button
        title={t('Ask for a pickup')}
        icon="hand-right"

        disabled={!chosen.length}
        style={{ margin: 16, marginTop: 8, marginBottom: Math.max(bottom, 16) }}
        onPress={() =>
          attempt(async () => {
            if (!(await allowLocation())) return;
            await must(supabase.rpc('request_pickup', { friends: chosen, pickup_note: note.trim(), is_sos: false }));
            router.back();
            await syncTracking();
          })
        }
      />
    </Sheet>
  );
}
