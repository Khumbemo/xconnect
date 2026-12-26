import { useRef } from 'react';
import { ScrollView, type ScrollViewInstance } from 'react-native';

import { useLook } from '@/lib/look';

import { Press, Txt } from './ui';

const WIDTH = 88;
const GAP = 8;

/** Every half hour of a day, in minutes after midnight. */
export function TimeStrip({ minutes, onChange }: { minutes: number; onChange: (minutes: number) => void }) {
  const { color } = useLook();
  const strip = useRef<ScrollViewInstance>(null);
  return (
    <ScrollView
      ref={strip}
      horizontal
      showsHorizontalScrollIndicator={false}
      onLayout={() => strip.current?.scrollTo({ x: (minutes / 30 - 1) * (WIDTH + GAP), animated: false })}
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4, gap: GAP }}>
      {Array.from({ length: 48 }, (_, i) => i * 30).map((at) => (
        <Press
          key={at}
          accessibilityRole="button"
          aria-selected={at === minutes}
          onPress={() => onChange(at)}
          style={{
            width: WIDTH,
            height: 44,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: at === minutes ? color.brand : color.ground,
          }}>
          <Txt weight="semibold" tone={at === minutes ? color.onBrand : color.ink} style={{ fontSize: 14 }}>
            {new Date(2026, 0, 1, 0, at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
          </Txt>
        </Press>
      ))}
    </ScrollView>
  );
}
