import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { clock } from '@/lib/format';
import { useLook } from '@/lib/look';
import type { Plan } from '@/lib/plans';
import { attempt } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';

import { Button, Txt } from './ui';

/** A plan in the schedule, with its day like a leaf from a calendar. */
export function PlanRow({ plan, onChanged }: { plan: Plan; onChanged: () => void }) {
  const me = useMyId();
  const { color, t } = useLook();
  const date = new Date(plan.starts_at);
  const invited = plan.mine.answer === 'waiting';
  const going = plan.guests.filter((g) => g.answer === 'going').length;
  const state = invited
    ? t('{name} invites you', { name: plan.host?.full_name.split(' ')[0] ?? t('Someone') })
    : plan.mine.answer === 'no'
      ? t('You can’t go')
      : t('{n} going', { n: going });
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8 }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(`/plan/${plan.id}`)}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{
            width: 52,
            height: 52,
            borderRadius: 16,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: invited ? color.accent : color.tint,
          }}>
          <Txt
            weight="heavy"
            tone={invited ? color.onAccent : color.brandText}
            style={{ fontSize: 20, lineHeight: 23 }}>
            {date.getDate()}
          </Txt>
          <Txt
            weight="semibold"
            tone={invited ? color.onAccent : color.brandText}
            style={{ fontSize: 12, lineHeight: 15 }}>
            {date.toLocaleDateString([], { month: 'short' })}
          </Txt>
        </View>
        <View style={{ flex: 1 }}>
          <Txt weight="semibold" numberOfLines={1}>
            {plan.title}
          </Txt>
          <Txt size="small" tone={color.muted} numberOfLines={2}>
            {[clock(plan.starts_at), plan.place, state].filter(Boolean).join(', ')}
          </Txt>
        </View>
      </Pressable>
      {invited && plan.host?.id !== me && (
        <Button
          small
          title={t('Going')}
          onPress={() =>
            attempt(async () => {
              await must(supabase.rpc('answer_plan', { plan: plan.id, new_answer: 'going' }));
              onChanged();
            })
          }
        />
      )}
    </View>
  );
}
