import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MonthGrid } from '@/components/MonthGrid';
import { Button, Heading, IconButton, PersonRow, Sheet, Status, Txt } from '@/components/ui';
import { useCelebrations } from '@/lib/celebrations';
import { dayKey, daysLeft, longDay } from '@/lib/days';
import { useLook } from '@/lib/look';
import { attempt, confirm } from '@/lib/say';
import { must, supabase } from '@/lib/supabase';
import { translate } from '@/lib/words';

export default function Calendar() {
  const { color, t } = useLook();
  const { celebrations, error, reload } = useCelebrations();
  const [day, setDay] = useState(() => dayKey(new Date()));
  const { bottom } = useSafeAreaInsets();
  return (
    <Sheet>
      <ScrollView>
        <Txt tone={color.muted} style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
          {t('Nobody can see a celebration that’s for them.')}
        </Txt>
        <MonthGrid day={day} marked={celebrations?.map((c) => c.next_on)} onChange={setDay} />
        <Heading>{t('Coming up')}</Heading>
        {celebrations?.map((c) => (
          <PersonRow
            key={c.id}
            person={{ full_name: c.name, avatar_path: null }}
            detail={`${translate(c.occasion)}, ${longDay(c.next_on)}, ${daysLeft(c.next_on)}`}
            onPress={() => router.push(`/chat/${c.conversation_id}`)}>
            {c.mine && (
              <IconButton
                icon="trash-outline"
                label={t('Delete celebration')}
                tone={color.muted}
                onPress={() =>
                  confirm(t('Delete this celebration?'), t('The planning chat stays.'), t('Delete'), () =>
                    attempt(async () => {
                      await must(supabase.from('celebrations').delete().eq('id', c.id));
                      reload();
                    }),
                  )
                }
              />
            )}
          </PersonRow>
        ))}
        {!celebrations?.length && (
          <Status
            loading={!celebrations}
            error={error}
            title={t('Nothing planned yet')}
            hint={t('Pick a day and add a birthday or any other celebration.')}
          />
        )}
      </ScrollView>
      <Button
        title={t('Add a celebration')}
        icon="add"
        style={{ margin: 16, marginTop: 8, marginBottom: Math.max(bottom, 16) }}
        onPress={() => router.push({ pathname: '/new-celebration', params: { day } })}
      />
    </Sheet>
  );
}
