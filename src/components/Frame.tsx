import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLook } from '@/lib/look';

import { IconButton, Txt } from './ui';
import { XMark } from './XMark';

const BAR = 56;
/** Where a screen under a TopBar starts, for KeyboardAvoidingView. */
export const useBarHeight = () => useSafeAreaInsets().top + BAR;

export function TopBar({ title, right, back }: { title: ReactNode; right?: ReactNode; back?: boolean }) {
  const { color, t } = useLook();
  const { top } = useSafeAreaInsets();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        height: top + BAR,
        paddingTop: top,
        paddingLeft: back ? 7 : 16,
        paddingRight: 7,
        backgroundColor: color.bar,
      }}>
      {back && (
        <IconButton
          icon="chevron-back"
          label={t('Go back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        />
      )}
      <View style={{ flex: 1 }}>
        {typeof title === 'string' ? (
          <Txt
            accessibilityRole="header"
            weight="heavy"
            numberOfLines={1}
            style={{ fontSize: back ? 18 : 26, lineHeight: 32 }}>
            {title}
          </Txt>
        ) : (
          title
        )}
      </View>
      {right}
    </View>
  );
}

/** The logo at the top of Home. Screen readers say the name. */
export function Logo() {
  const { color } = useLook();
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="XConnect" style={{ alignSelf: 'flex-start' }}>
      <XMark size={34} tones={color.logo} />
    </View>
  );
}
