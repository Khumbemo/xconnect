import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBarHeight } from '@/components/Frame';
import { FriendPicker } from '@/components/FriendPicker';
import { MonthGrid } from '@/components/MonthGrid';
import { TimeStrip } from '@/components/TimeStrip';
import { Button, Field, Heading, Sheet, Status } from '@/components/ui';
import { dateOf, dayKey } from '@/lib/days';
import { useFriends } from '@/lib/friends';
import { useLook } from '@/lib/look';
import { attempt } from '@/lib/say';
import { must, supabase } from '@/lib/supabase';

type Params = Partial<Record<'id' | 'title' | 'place' | 'lat' | 'lng' | 'starts_at' | 'note', string>>;

/** A new plan, or one of my own when it is opened with an id. */
export default function EditPlan() {
  const params = useLocalSearchParams<Params>();
  // Coming back from the map replaces the parameters, so keep the first ones.
  const [{ id, ...plan }] = useState(params);
  const { lat, lng } = params;
  const [start] = useState(() => {
    if (plan.starts_at) return new Date(plan.starts_at);
    const soon = new Date(Date.now() + 2 * 3600 * 1000);
    soon.setMinutes(0, 0, 0);
    return soon;
  });
  const [title, setTitle] = useState(plan.title ?? '');
  const [place, setPlace] = useState(plan.place ?? '');
  const [note, setNote] = useState(plan.note ?? '');
  const [day, setDay] = useState(dayKey(start));
  const [minutes, setMinutes] = useState(start.getHours() * 60 + (start.getMinutes() < 30 ? 0 : 30));
  const [invited, setInvited] = useState<string[]>([]);
  const { friends, loading, error } = useFriends();
  const { t } = useLook();
  const { bottom } = useSafeAreaInsets();
  const barHeight = useBarHeight();

  const save = () =>
    attempt(async () => {
      const when = dateOf(day);
      when.setHours(0, minutes);
      const details = {
        new_title: title.trim(),
        new_place: place.trim(),
        new_lat: lat ? Number(lat) : null,
        new_lng: lng ? Number(lng) : null,
        new_start: when.toISOString(),
        new_note: note.trim(),
      };
      if (id) {
        await must(supabase.rpc('change_plan', { plan: id, ...details }));
        router.back();
      } else {
        const made = await must(supabase.rpc('start_plan', { ...details, friends: invited }));
        router.replace(`/plan/${made}`);
      }
    });

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={barHeight} style={{ flex: 1 }}>
      <Sheet>
        <Stack.Screen options={{ title: id ? t('Change the plan') : t('New plan') }} />
        <ScrollView keyboardShouldPersistTaps="handled">
          <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 14 }}>
            <Field
              label={t('What are you doing?')}
              placeholder={t('Tea at the viewpoint')}
              value={title}
              onChangeText={setTitle}
              maxLength={60}
            />
            <Field
              label={t('Where')}
              placeholder={t('By the main gate')}
              value={place}
              onChangeText={setPlace}
              maxLength={100}
            />
            <Button
              title={lat ? t('On the map. Tap to move it') : t('Show it on the map')}
              icon={lat ? 'checkmark-circle' : 'location'}
              look="quiet"
              onPress={() => router.push({ pathname: '/pick-place', params: lat ? { lat, lng } : {} })}
            />
          </View>
          <Heading>{t('When')}</Heading>
          <MonthGrid day={day} onChange={setDay} />
          <TimeStrip minutes={minutes} onChange={setMinutes} />
          <View style={{ paddingHorizontal: 16, paddingTop: 20 }}>
            <Field label={t('Note (optional)')} value={note} onChangeText={setNote} maxLength={300} multiline />
          </View>
          {!id && (
            <>
              <Heading>{t('Invite friends')}</Heading>
              <FriendPicker friends={friends} chosen={invited} onChange={setInvited} />
              {!friends.length && (
                <Status
                  loading={loading}
                  error={error}
                  title={t('No friends yet')}
                  hint={t('Add a friend first, then you can invite them.')}
                />
              )}
            </>
          )}
        </ScrollView>
        <Button
          title={id ? t('Save changes') : invited.length ? t('Save and send invites') : t('Save plan')}
          disabled={!title.trim()}
          style={{ margin: 16, marginTop: 8, marginBottom: Math.max(bottom, 16) }}
          onPress={save}
        />
      </Sheet>
    </KeyboardAvoidingView>
  );
}
