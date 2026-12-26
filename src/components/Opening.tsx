import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { createContext, type ReactNode, type RefObject, useContext, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, type ViewInstance } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  type SharedValue,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { G, Path, Rect } from 'react-native-svg';

import { useSession } from '@/lib/session';
import { useLook } from '@/lib/look';
import { type Colors, font, themes } from '@/lib/theme';

import { link } from './XMark';

// The phone shows its own opening screen before the theme is known. It has this colour, from app.json.
const first = themes.sky.bar;

const SIZE = 126; // the logo in assets/splash-icon.png is this big too
const LENGTH = 88; // of each half of a link
const LIFT = 34; // makes room for the name
const LEAVE = 520;

type Stage = {
  /** From 0 to 1 while the opening makes way for the app. */
  leave: SharedValue<number>;
  /** The logo on the sign-in screen, where the moving one comes to rest. */
  landing: RefObject<ViewInstance | null>;
  done: boolean;
};
const Context = createContext<Stage | null>(null);
export const useOpening = () => useContext(Context)!;

/** Plays once, over the app, each time the app starts. The app loads underneath meanwhile. */
export function Opening({ children }: { children: ReactNode }) {
  const leave = useSharedValue(0);
  const landing = useRef<ViewInstance>(null);
  const [done, setDone] = useState(false);
  return (
    <Context value={{ leave, landing, done }}>
      {children}
      {!done && <Play onDone={() => setDone(true)} />}
    </Context>
  );
}

function Play({ onDone }: { onDone: () => void }) {
  const { leave, landing } = useOpening();
  const { color } = useLook();
  const { bar, dark, ink } = color;
  const signedIn = !!useSession();
  const screen = useRef<ViewInstance>(null);
  const [leaving, setLeaving] = useState(false);
  const tone = useSharedValue(0);
  const drawn = useSharedValue(0);
  const held = useSharedValue(1);
  const name = useSharedValue(0);
  const to = useSharedValue({ y: -LIFT, scale: 1 });

  useEffect(() => {
    tone.value = withTiming(1, { duration: 150 });
    drawn.value = withDelay(120, withTiming(1, { duration: 700, easing: Easing.bezier(0.6, 0, 0.2, 1) }));
    held.value = withDelay(720, withSequence(withTiming(1.06, { duration: 110 }), withTiming(1, { duration: 220 })));
    name.value = withDelay(760, withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) }));
    const go = setTimeout(() => {
      const start = () => {
        setLeaving(true);
        leave.value = withTiming(1, { duration: LEAVE, easing: Easing.bezier(0.3, 0, 0.1, 1) });
      };
      if (!landing.current || !screen.current) return start();
      screen.current.measureInWindow((_x, top, _w, height) =>
        landing.current?.measureInWindow((_lx, y, _lw, size) => {
          to.value = { y: y + size / 2 - (top + height / 2), scale: size / SIZE };
          start();
        }),
      );
    }, 1550);
    const end = setTimeout(onDone, 1550 + LEAVE + 60);
    return () => {
      clearTimeout(go);
      clearTimeout(end);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const page = useAnimatedStyle(() => ({
    opacity: signedIn ? 1 - leave.value : 1,
    backgroundColor: leaving && !signedIn ? 'transparent' : interpolateColor(tone.value, [0, 1], [first, bar]),
  }));
  const logo = useAnimatedStyle(() => ({
    transform: [
      { translateY: -LIFT * name.value * (1 - leave.value) + to.value.y * leave.value },
      { scale: held.value * (1 + (to.value.scale - 1) * leave.value) },
    ],
  }));
  const word = useAnimatedStyle(() => ({
    opacity: name.value,
    transform: [{ translateY: 10 * (1 - name.value) }],
  }));

  return (
    <Animated.View
      ref={screen}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents={leaving ? 'none' : 'auto'}
      // The native opening screen goes away once this one, which looks the same, is there.
      onLayout={() => requestAnimationFrame(() => SplashScreen.hideAsync())}
      style={[styles.page, page]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Animated.View style={logo}>
        <Links drawn={drawn} color={color} />
        <Animated.View style={[styles.word, word]}>
          <Text allowFontScaling={false} style={[nameUnder(SIZE), { color: ink }]}>
            XConnect
          </Text>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** One closed link, and a second one that threads itself through. */
function Links({ drawn, color }: { drawn: SharedValue<number>; color: Colors }) {
  const [one, two] = color.logo;
  const thread = useAnimatedProps(() => ({ strokeDashoffset: LENGTH * (1 - drawn.value) }));
  // Runs just ahead of the thread and opens the first link where the second passes over it.
  const gap = useAnimatedProps(() => ({
    strokeDashoffset: Math.max(0, LENGTH * (1 - drawn.value) - (drawn.value > 0 ? 3 : 0)),
  }));
  return (
    <Svg width={SIZE} height={SIZE} viewBox="-42 -42 84 84" fill="none">
      <Rect x={-43} y={-17} width={86} height={34} rx={17} transform="rotate(45)" stroke={one} strokeWidth={12} />
      <G transform="rotate(-45)">
        <AnimatedPath
          d={link}
          animatedProps={gap}
          strokeDasharray={[LENGTH, LENGTH]}
          stroke={color.bar}
          strokeWidth={18}
        />
        <AnimatedPath
          d={link}
          animatedProps={thread}
          strokeDasharray={[LENGTH, LENGTH]}
          stroke={two}
          strokeWidth={12}
        />
      </G>
    </Svg>
  );
}

/** The name under the logo, for a logo of any size. */
export const nameUnder = (size: number) => ({
  ...font.sign,
  marginTop: size * 0.12,
  fontSize: size * 0.4,
  lineHeight: size * 0.5,
  letterSpacing: size * -0.0095,
});

const styles = StyleSheet.create({
  page: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  word: { position: 'absolute', top: SIZE, left: -100, right: -100, alignItems: 'center' },
});
