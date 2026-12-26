import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FriendPicker } from '@/components/FriendPicker';
import { MonthGrid } from '@/components/MonthGrid';
import { Button, Field, Heading, Sheet, Status, Txt } from '@/components/ui';
import { dayKey, nextBirthday } from '@/lib/days';
import { useDetails } from '@/lib/details';
import { useFriends } from '@/lib/friends';
import { useLook } from '@/lib/look';
import { attempt } from '@/lib/say';
import { must, supabase } from '@/lib/supabase';

const occasions = ['Birthday', 'Anniversary', 'Other'] as const;

export default function NewCelebration() {
  const params = useLocalSearchParams<{ day?: string }>();
  const { friends, loading, error } = useFriends();
  const [person, setPerson] = useState<string>();
  const [kind, setKind] = useState<(typeof occasions)[number]>('Birthday');
  const [other, setOther] = useState('');
  const [day, setDay] = useState(params.day ?? dayKey(new Date()));
  // Everyone is told unless they are taken off the list.
  const [left, setLeft] = useState<string[]>([]);
  const { color, t } = useLook();
  const { bottom } = useSafeAreaInsets();

  // Friends who filled in their birthday save us the search.
  const birthday = useDetails(person)?.birthday;
  const known = !!birthday && kind === 'Birthday';
  useEffect(() => {
    if (known) setDay(nextBirthday(birthday));
  }, [known, birthday]);

  const helpers = friends.filter((f) => f.id !== person);
  const told = helpers.map((f) => f.id).filter((id) => !left.includes(id));
  const occasion = kind === 'Other' ? other.trim() : kind;
  const name = friends.find((f) => f.id === person)?.full_name;

  return (
    <Sheet>
      <ScrollView keyboardShouldPersistTaps="handled">
        <Heading>{t('Who is it for?')}</Heading>
        <FriendPicker
          friends={friends}
          chosen={person ? [person] : []}
          onChange={(ids) => setPerson(ids.find((id) => id !== person))}
        />
        {!friends.length && (
          <Status
            loading={loading}
            error={error}
            title={t('No friends yet')}
            hint={t('Add a friend first, then you can plan for them.')}
          />
        )}
        <Heading>{t('What is it?')}</Heading>
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 4 }}>
          {occasions.map((name) => (
            <Button
              key={name}
              title={t(name)}
              look={name === kind ? 'primary' : 'quiet'}
              style={{ flex: 1, paddingHorizontal: 4 }}
              onPress={() => setKind(name)}
            />
          ))}
        </View>
        <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
          {kind === 'Other' ? (
            <Field label={t('Name of the celebration')} value={other} onChangeText={setOther} maxLength={40} />
          ) : (
            <Txt size="small" tone={color.muted}>
              {[known && t('The day comes from their profile.'), t('Comes back every year.')].filter(Boolean).join(' ')}
            </Txt>
          )}
        </View>
        <Heading>{t('When')}</Heading>
        <MonthGrid key={day.slice(0, 7)} day={day} onChange={setDay} />
        {name && helpers.length > 0 && (
          <>
            <Heading>{t('Who to tell')}</Heading>
            <Txt size="small" tone={color.muted} style={{ paddingHorizontal: 16, paddingBottom: 4 }}>
              {t(
                'They get a notification now, and reminders a week before, the day before and on the day. {name} is not told.',
                {
                  name,
                },
              )}
            </Txt>
            <FriendPicker
              friends={helpers}
              chosen={told}
              onChange={(ids) => setLeft(helpers.map((f) => f.id).filter((id) => !ids.includes(id)))}
            />
          </>
        )}
      </ScrollView>
      <Button
        title={t('Save and open the planning chat')}
        disabled={!person || !occasion}
        style={{ margin: 16, marginTop: 8, marginBottom: Math.max(bottom, 16) }}
        onPress={() =>
          attempt(async () => {
            const id = await must(
              supabase.rpc('start_celebration', { person, occasion, day, yearly: kind !== 'Other', friends: told }),
            );
            router.replace(`/chat/${id}`);
          })
        }
      />
    </Sheet>
  );
}
