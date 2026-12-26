import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FriendPicker } from '@/components/FriendPicker';
import { Button, Heading, Icon, IconButton, type IconName, PersonRow, Sheet, Status, Txt } from '@/components/ui';
import { clock } from '@/lib/format';
import { useFriends } from '@/lib/friends';
import { useLook } from '@/lib/look';
import { usePlans } from '@/lib/plans';
import { attempt, confirm } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';

const answers = { going: 'Going', maybe: 'Maybe', no: 'Can’t go' } as const;
const states = { ...answers, waiting: 'No answer yet' } as const;
const reminders = [
  { label: 'Off', minutes: null },
  { label: '30 min', minutes: 30 },
  { label: '1 hour', minutes: 60 },
  { label: '1 day', minutes: 1440 },
] as const;

export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMyId();
  const { color, t } = useLook();
  const { plans, error, reload } = usePlans();
  const { friends } = useFriends();
  const [inviting, setInviting] = useState<string[]>();
  const { bottom } = useSafeAreaInsets();

  const plan = plans?.find((p) => p.id === id);
  if (!plan)
    return (
      <Sheet>
        <Status
          loading={!plans}
          error={error}
          title={t('This plan is gone')}
          hint={t('It was cancelled, or it’s over.')}
        />
      </Sheet>
    );

  const hosting = plan.host?.id === me;
  const { lat, lng, chat } = plan;
  const others = friends.filter((f) => !plan.guests.some((g) => g.user_id === f.id));
  const call = (fn: string, args: object = {}) =>
    attempt(async () => {
      await must(supabase.rpc(fn, { plan: id, ...args }));
      reload();
    });

  return (
    <Sheet>
      <ScrollView contentContainerStyle={{ paddingBottom: Math.max(bottom, 16) }}>
        <View style={{ paddingHorizontal: 16, gap: 12 }}>
          <Txt weight="heavy" style={{ fontSize: 26, lineHeight: 32 }}>
            {plan.title}
          </Txt>
          <Fact icon="calendar">
            {`${new Date(plan.starts_at).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}, ${clock(plan.starts_at)}`}
          </Fact>
          {(!!plan.place || lat !== null) && <Fact icon="location">{plan.place || t('On the map')}</Fact>}
          <Fact icon="person">
            {hosting ? t('You’re the host') : t('Hosted by {name}', { name: plan.host?.full_name ?? t('Someone') })}
          </Fact>
          {!!plan.note && <Txt>{plan.note}</Txt>}
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
            {lat !== null && lng !== null && (
              <Button
                title={t('Directions')}
                icon="navigate"
                look="quiet"
                style={{ flex: 1 }}
                onPress={() =>
                  router.push({ pathname: '/directions', params: { name: plan.place || plan.title, lat, lng } })
                }
              />
            )}
            {chat && (
              <Button
                title={t('Group chat')}
                icon="chatbubble"
                look="quiet"
                style={{ flex: 1 }}
                onPress={() => router.push(`/chat/${chat.id}`)}
              />
            )}
          </View>
        </View>

        {!hosting && (
          <>
            <Heading>{t('Are you coming?')}</Heading>
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 4 }}>
              {(['going', 'maybe', 'no'] as const).map((answer) => (
                <Button
                  key={answer}
                  title={t(answers[answer])}
                  look={plan.mine.answer === answer ? 'primary' : 'quiet'}
                  style={{ flex: 1, paddingHorizontal: 4 }}
                  onPress={() => call('answer_plan', { new_answer: answer })}
                />
              ))}
            </View>
          </>
        )}

        {plan.mine.answer !== 'no' && (
          <>
            <Heading>{t('Remind me before')}</Heading>
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 4 }}>
              {reminders.map(({ label, minutes }) => (
                <Button
                  key={label}
                  title={t(label)}
                  look={plan.mine.remind_minutes === minutes ? 'primary' : 'quiet'}
                  style={{ flex: 1, paddingHorizontal: 4 }}
                  onPress={() => call('remind_me', { minutes })}
                />
              ))}
            </View>
          </>
        )}

        <Heading>{t('Who’s coming')}</Heading>
        {plan.guests.map((guest) => (
          <PersonRow
            key={guest.user_id}
            person={guest.person ?? { full_name: t('Someone'), avatar_path: null }}
            detail={guest.user_id === plan.host?.id ? t('Host') : t(states[guest.answer])}>
            {guest.answer === 'going' && <Icon name="checkmark-circle" size={24} color={color.brandText} />}
          </PersonRow>
        ))}

        {hosting && inviting && (
          <>
            <Heading>{t('Invite friends')}</Heading>
            <FriendPicker friends={others} chosen={inviting} onChange={setInviting} />
          </>
        )}
        {hosting && (
          <View style={{ gap: 10, padding: 16 }}>
            {others.length > 0 && (
              <Button
                title={inviting ? t('Send invites') : t('Invite friends')}
                icon="person-add"
                disabled={inviting?.length === 0}
                onPress={async () => {
                  if (!inviting) return setInviting([]);
                  if (await call('invite_to_plan', { friends: inviting })) setInviting(undefined);
                }}
              />
            )}
            <Button
              title={t('Change the plan')}
              icon="create"
              look="quiet"
              onPress={() => {
                const { title, place, note, starts_at } = plan;
                const at = lat === null ? {} : { lat: String(lat), lng: String(lng) };
                router.push({ pathname: '/edit-plan', params: { id, title, place, note, starts_at, ...at } });
              }}
            />
            <Button
              title={t('Cancel the plan')}
              look="danger"
              onPress={() =>
                confirm(
                  t('Cancel this plan?'),
                  t('Everyone who is coming gets told.'),
                  t('Cancel the plan'),
                  async () => {
                    if (await attempt(() => must(supabase.rpc('cancel_plan', { plan: id })))) router.back();
                  },
                )
              }
            />
          </View>
        )}
      </ScrollView>
    </Sheet>
  );
}

function Fact({ icon, children }: { icon: IconName; children: string }) {
  const { color } = useLook();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Icon name={icon} size={20} color={color.brandText} />
      <Txt style={{ flex: 1 }}>{children}</Txt>
    </View>
  );
}
