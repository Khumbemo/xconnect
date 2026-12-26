import { router, useScrollToTop } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, type ScrollViewInstance, View } from 'react-native';

import { useTabBarSpace } from '@/components/TabBar';
import { Button, Field, Heading, PersonRow, Sheet, Status } from '@/components/ui';
import { ago } from '@/lib/format';
import { useFriends } from '@/lib/friends';
import { useLive } from '@/lib/live';
import { useLook } from '@/lib/look';
import { attempt } from '@/lib/say';
import { must, supabase } from '@/lib/supabase';
import type { Person } from '@/lib/types';

export default function Friends() {
  const { friends, received, sent, loading, error, reload } = useFriends();
  const { t } = useLook();
  const space = useTabBarSpace();
  const list = useRef<ScrollViewInstance>(null);
  useScrollToTop(list);
  const [name, setName] = useState('');
  const [found, setFound] = useState<Person>();
  const { data: seen, reload: reloadSeen } = useLive(
    async () => (await must(supabase.from('presence').select())) as { user_id: string; last_seen: string }[],
    ['friendships'],
  );
  useEffect(() => {
    const timer = setInterval(reloadSeen, 60000);
    return () => clearInterval(timer);
  }, [reloadSeen]);

  const search = () =>
    attempt(async () => {
      const handle = name.trim().replace(/^@/, '');
      if (!handle) return;
      const [person] = (await must(supabase.rpc('find_person', { name: handle }))) as Person[];
      setFound(person);
      if (!person)
        throw new Error(t('Nobody is called @{name}. Ask your friend for their exact username.', { name: handle }));
    });

  const run = (fn: string, person: Person) =>
    attempt(async () => {
      await must(supabase.rpc(fn, { other: person.id }));
      setFound(undefined);
      setName('');
      reload();
    });

  const status = (id: string) => {
    const at = seen?.find((s) => s.user_id === id)?.last_seen;
    if (!at) return {};
    const online = Date.now() - new Date(at).getTime() < 120000;
    return { online, detail: online ? t('Online') : t('Last seen {when}', { when: ago(at) }) };
  };

  const known = found && [...friends, ...received, ...sent].some((p) => p.id === found.id);

  return (
    <Sheet>
      <ScrollView ref={list} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: space }}>
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}>
          <View style={{ flex: 1 }}>
            <Field
              placeholder={t('Add by username')}
              value={name}
              onChangeText={setName}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={search}
            />
          </View>
          <Button title={t('Find')} onPress={search} />
        </View>
        {found && (
          <PersonRow person={found} detail={`@${found.username}`}>
            {known ? undefined : <Button small title={t('Add friend')} onPress={() => run('request_friend', found)} />}
          </PersonRow>
        )}

        {received.length > 0 && <Heading>{t('Friend requests')}</Heading>}
        {received.map((person) => (
          <PersonRow key={person.id} person={person} detail={`@${person.username}`}>
            <Button small title={t('Accept')} onPress={() => run('accept_friend', person)} />
            <Button small title={t('Decline')} look="quiet" onPress={() => run('remove_friend', person)} />
          </PersonRow>
        ))}

        {friends.length > 0 && <Heading>{t('Your friends')}</Heading>}
        {friends.map((person) => (
          <PersonRow
            key={person.id}
            person={person}
            {...status(person.id)}
            onPress={() => router.push(`/person/${person.id}`)}
          />
        ))}

        {sent.length > 0 && <Heading>{t('Waiting for an answer')}</Heading>}
        {sent.map((person) => (
          <PersonRow key={person.id} person={person} detail={`@${person.username}`}>
            <Button small title={t('Cancel')} look="quiet" onPress={() => run('remove_friend', person)} />
          </PersonRow>
        ))}

        {!friends.length && !received.length && !sent.length && (
          <Status
            loading={loading}
            error={error}
            title={t('Nobody else is here yet')}
            hint={t('Everyone who joins XConnect shows up here by themselves.')}
          />
        )}
      </ScrollView>
    </Sheet>
  );
}
