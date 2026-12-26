import { type Href, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList } from 'react-native';

import { PersonRow, Sheet, Status } from '@/components/ui';
import { ago } from '@/lib/format';
import { useLive } from '@/lib/live';
import { useLook } from '@/lib/look';
import { must, supabase } from '@/lib/supabase';
import type { Person } from '@/lib/types';
import { translateNotice } from '@/lib/words';

type Alert = { id: string; body: string; link: string; created_at: string; actor: Person | null };

export default function Alerts() {
  const { t } = useLook();
  const [limit, setLimit] = useState(50);
  const { data, error } = useLive(
    async () =>
      (await must(
        supabase
          .from('notifications')
          .select(
            'id, body, link, created_at, actor:profiles!notifications_actor_fkey(id, username, full_name, avatar_path)',
          )
          .order('created_at', { ascending: false })
          .limit(limit),
      )) as unknown as Alert[],
    ['notifications'],
    [limit],
  );

  // Opening the list counts as reading it.
  useFocusEffect(
    useCallback(
      () => () =>
        void supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null).then(),
      [],
    ),
  );

  return (
    <Sheet>
      <FlatList
        contentContainerStyle={{ paddingBottom: 24 }}
        data={data}
        keyExtractor={(alert) => alert.id}
        onEndReached={() => data?.length === limit && setLimit(limit + 50)}
        renderItem={({ item }) => (
          <PersonRow
            person={item.actor ?? { full_name: t('Someone'), avatar_path: null }}
            detail={`${translateNotice(item.body)}, ${ago(item.created_at)}`}
            onPress={() => router.push(item.link as Href)}
          />
        )}
        ListEmptyComponent={
          <Status
            loading={!data}
            error={error}
            title={t('No notifications')}
            hint={t('Messages, comments, pickups, plans and check-ins show up here.')}
          />
        }
      />
    </Sheet>
  );
}
