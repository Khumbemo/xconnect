import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { dayKey, longDay } from '@/lib/days';
import { useLook } from '@/lib/look';

import { IconButton, Txt } from './ui';

/** One month at a time, from today on. */
export function MonthGrid({
  day,
  marked = [],
  onChange,
}: {
  day: string;
  marked?: string[];
  onChange: (day: string) => void;
}) {
  const { color, t } = useLook();
  const now = new Date();
  const today = dayKey(now);
  const [year, month] = day.split('-').map(Number);
  // Months from this one, starting at the month of the chosen day.
  const [ahead, setAhead] = useState((year - now.getFullYear()) * 12 + month - 1 - now.getMonth());
  const first = new Date(now.getFullYear(), now.getMonth() + ahead, 1);
  const days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array<null>(first.getDay()).fill(null),
    ...Array.from({ length: days }, (_, i) => new Date(first.getFullYear(), first.getMonth(), i + 1)),
  ];

  return (
    <View style={{ paddingHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: -9 }}>
        <Txt weight="heavy" size="lead" style={{ flex: 1 }}>
          {first.toLocaleDateString([], { month: 'long', year: 'numeric' })}
        </Txt>
        {ahead > 0 && <IconButton icon="chevron-back" label={t('Month before')} onPress={() => setAhead(ahead - 1)} />}
        <IconButton icon="chevron-forward" label={t('Next month')} onPress={() => setAhead(ahead + 1)} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {Array.from({ length: 7 }, (_, i) => (
          <Txt key={i} size="small" tone={color.muted} style={{ width: `${100 / 7}%`, textAlign: 'center' }}>
            {/* 1 February 2026 was a Sunday */}
            {new Date(2026, 1, 1 + i).toLocaleDateString([], { weekday: 'narrow' })}
          </Txt>
        ))}
        {cells.map((date, i) => {
          const key = date && dayKey(date);
          const chosen = key === day;
          const past = !!key && key < today;
          return (
            <View key={i} style={{ width: `${100 / 7}%`, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              {date && key && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={longDay(key)}
                  aria-selected={chosen}
                  disabled={past}
                  onPress={() => onChange(key)}
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: chosen ? color.brand : marked.includes(key) ? color.accent : 'transparent',
                  }}>
                  <Txt
                    weight={chosen || key === today || marked.includes(key) ? 'heavy' : 'regular'}
                    tone={
                      chosen
                        ? color.onBrand
                        : marked.includes(key)
                          ? color.onAccent
                          : key === today
                            ? color.brandText
                            : past
                              ? color.muted
                              : color.ink
                    }
                    style={past && { opacity: 0.55 }}>
                    {date.getDate()}
                  </Txt>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}
