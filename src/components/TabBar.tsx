import type { MaterialTopTabBarProps } from 'expo-router/js-top-tabs';
import { useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { feel } from '@/lib/feel';
import { useLook } from '@/lib/look';
import { sos } from '@/lib/theme';
import type { Profile } from '@/lib/types';

import { Avatar, Icon, type IconName } from './ui';

const icons: Record<string, string> = { index: 'home', map: 'location', chats: 'chatbubble', friends: 'people' };
const HEIGHT = 60;
const EDGE = 7;

const useGap = () => Math.max(useSafeAreaInsets().bottom, 10) + 4;
/** The bar floats over the page. The end of a page needs this much room to come out from under it. */
export const useTabBarSpace = () => useGap() + HEIGHT + 16;

/** Your own picture is the way to your profile. */
export function TabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  position,
  profile,
  badges,
}: MaterialTopTabBarProps & { profile?: Profile; badges: Record<string, number | undefined> }) {
  const { color } = useLook();
  const bottom = useGap();
  const [width, setWidth] = useState(0);
  const step = (width - 2 * EDGE) / state.routes.length;
  return (
    <View
      accessibilityRole="tablist"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.bar, { bottom, backgroundColor: color.bar, borderColor: color.line }]}>
      {/* Follows the finger from tab to tab. */}
      {width > 0 && (
        <Animated.View
          style={[
            styles.spot,
            {
              width: step,
              backgroundColor: color.tint,
              transform: [{ translateX: Animated.multiply(position, step) }],
            },
          ]}
        />
      )}
      {state.routes.map((route, index) => {
        const { title } = descriptors[route.key].options;
        const badge = badges[route.name];
        const on = state.index === index;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            aria-selected={on}
            accessibilityLabel={badge ? `${title}, ${badge}` : title}
            style={styles.tab}
            onPress={() => {
              const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (on || event.defaultPrevented) return;
              feel();
              navigateToTab(route.key);
            }}>
            {route.name === 'you' ? (
              <View style={[styles.me, { borderColor: on ? color.brandText : 'transparent' }]}>
                <Avatar name={profile?.full_name ?? ''} path={profile?.avatar_path} size={27} />
              </View>
            ) : (
              <Icon
                name={(on ? icons[route.name] : `${icons[route.name]}-outline`) as IconName}
                color={on ? color.brandText : color.ink}
                size={26}
              />
            )}
            {!!badge && <View style={styles.dot} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: HEIGHT,
    flexDirection: 'row',
    paddingHorizontal: EDGE - StyleSheet.hairlineWidth,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: HEIGHT / 2,
    boxShadow: '0 6px 22px rgba(0, 0, 0, 0.22)',
  },
  spot: { position: 'absolute', left: EDGE, top: EDGE, bottom: EDGE, borderRadius: HEIGHT / 2 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  me: { padding: 1, borderWidth: 2, borderRadius: 18 },
  dot: {
    position: 'absolute',
    top: 14,
    left: '50%',
    marginLeft: 8,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: sos,
  },
});
