import { Pressable, View } from 'react-native';

import { useLook } from '@/lib/look';
import { type Language, languages } from '@/lib/words';

import { Icon, Txt } from './ui';

/** Every language by its own name, so anybody can find theirs. */
export function LanguagePicker({ inline }: { inline?: boolean }) {
  const { color, language, choose } = useLook();
  return (
    <View accessibilityRole="radiogroup" style={inline && { flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
      {(Object.keys(languages) as Language[]).map((key) => {
        const on = key === language;
        return (
          <Pressable
            key={key}
            accessibilityRole="radio"
            aria-checked={on}
            accessibilityLabel={languages[key]}
            onPress={() => choose({ language: key })}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              minHeight: 44,
              paddingHorizontal: inline ? 8 : 16,
            }}>
            <Txt
              weight={inline && on ? 'semibold' : 'regular'}
              tone={color.ink}
              style={inline && !on && { opacity: 0.75 }}>
              {languages[key]}
            </Txt>
            {!inline && (
              <Icon
                name={on ? 'checkmark-circle' : 'ellipse-outline'}
                size={24}
                color={on ? color.brandText : color.muted}
              />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}
