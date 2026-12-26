import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FriendPicker } from '@/components/FriendPicker';
import { Button, Heading, Sheet, Status } from '@/components/ui';
import { useFriends } from '@/lib/friends';
import { useLook } from '@/lib/look';
import { attempt } from '@/lib/say';
import { must, supabase } from '@/lib/supabase';
import { allowLocation, syncTracking } from '@/lib/tracking';

const lengths = [
  { label: '1 hour', hours: 1 },
  { label: '8 hours', hours: 8 },
  { label: 'Until I stop', hours: null },
] as const;

export default function ShareLocation() {
  const { friend } = useLocalSearchParams<{ friend?: string }>();
  const { friends, loading, error } = useFriends();
  const [chosen, setChosen] = useState<string[]>(friend ? [friend] : []);
  const [hours, setHours] = useState<number | null>(1);
  const { t } = useLook();
  const { bottom } = useSafeAreaInsets();
  return (
    <Sheet>
      <ScrollView>
        <Heading>{t('For how long')}</Heading>
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 4 }}>
          {lengths.map((length) => (
            <Button
              key={length.label}
              title={t(length.label)}
              look={length.hours === hours ? 'primary' : 'quiet'}
              style={{ flex: 1, paddingHorizontal: 4 }}
              onPress={() => setHours(length.hours)}
            />
          ))}
        </View>
        <Heading>{t('Who can see you')}</Heading>
        <FriendPicker friends={friends} chosen={chosen} onChange={setChosen} />
        {!friends.length && (
          <Status
            loading={loading}
            error={error}
            title={t('No friends yet')}
            hint={t('Add a friend first, then you can share with them.')}
          />
        )}
      </ScrollView>
      <Button
        title={t('Share my location')}
        icon="location"

        disabled={!chosen.length}
        style={{ margin: 16, marginTop: 8, marginBottom: Math.max(bottom, 16) }}
        onPress={() =>
          attempt(async () => {
            if (!(await allowLocation())) return;
            const expires_at = hours && new Date(Date.now() + hours * 3600 * 1000).toISOString();
            for (const viewer of chosen) {
              // Changing how long is an update. Only a new share notifies the friend.
              const changed = await must(
                supabase.from('location_shares').update({ expires_at }).eq('viewer', viewer).select('viewer'),
              );
              if (!changed.length) await must(supabase.from('location_shares').insert({ viewer, expires_at }));
            }
            router.back();
            await syncTracking();
          })
        }
      />
    </Sheet>
  );
}
