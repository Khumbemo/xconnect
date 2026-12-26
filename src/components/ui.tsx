import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { type ComponentProps, type ReactNode, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  type StyleProp,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  type TextProps,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { themed, useLook } from '@/lib/look';
import { useSession } from '@/lib/session';
import { SUPABASE_KEY, SUPABASE_URL } from '@/lib/supabase';
import { type Colors, font, sos, white } from '@/lib/theme';
import type { Person } from '@/lib/types';

export const Icon = Ionicons;
export type IconName = ComponentProps<typeof Ionicons>['name'];

const sizes = { small: 13.5, body: 15.5, lead: 17, title: 20, sign: 24 };

export function Txt({
  size = 'body',
  weight = 'regular',
  tone,
  style,
  ...rest
}: TextProps & { size?: keyof typeof sizes; weight?: keyof typeof font; tone?: string }) {
  const { color } = useLook();
  const fontSize = sizes[size];
  return (
    <Text
      style={[font[weight], { fontSize, lineHeight: Math.round(fontSize * 1.35), color: tone ?? color.ink }, style]}
      {...rest}
    />
  );
}

/** The page of a screen. */
export function Sheet({ children }: { children: ReactNode }) {
  const { color } = useLook();
  return <View style={{ flex: 1, backgroundColor: color.surface }}>{children}</View>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A Pressable that gives a little under the finger. */
export function Press({
  style,
  onPressIn,
  onPressOut,
  ...rest
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  const held = useSharedValue(0);
  const give = useAnimatedStyle(() => ({ transform: [{ scale: 1 - held.value * 0.03 }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        held.value = withTiming(1, { duration: 90 });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        held.value = withSpring(0, { damping: 14, stiffness: 300, mass: 1 });
        onPressOut?.(e);
      }}
      style={[style, give]}
    />
  );
}

const looks = {
  primary: (c: Colors) => ({ bg: c.brand, fg: c.onBrand }),
  quiet: (c: Colors) => ({ bg: c.ground, fg: c.ink }),
  accent: (c: Colors) => ({ bg: c.accent, fg: c.onAccent }),
  onBrand: (c: Colors) => ({ bg: 'transparent', fg: c.onBrand, border: c.onBrand }),
  danger: (c: Colors) => ({ bg: c.ground, fg: c.danger }),
};

export function Button({
  title,
  icon,
  look = 'primary',
  small,
  onPress,
  disabled,
  style,
}: {
  title: string;
  icon?: IconName;
  look?: keyof typeof looks;
  /** For the end of a row. */
  small?: boolean;
  onPress: () => unknown;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { color } = useLook();
  const styles = useStyles();
  const [busy, setBusy] = useState(false);
  const { bg, fg, border = bg }: { bg: string; fg: string; border?: string } = looks[look](color);
  return (
    <Press
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled || busy}
      onPress={async () => {
        setBusy(true);
        try {
          await onPress();
        } finally {
          setBusy(false);
        }
      }}
      hitSlop={small ? 6 : undefined}
      style={[
        styles.button,
        small && styles.smallButton,
        { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.5 : busy ? 0.75 : 1 },
        style,
      ]}>
      {icon && <Ionicons name={icon} size={18} color={fg} />}
      <Txt weight="semibold" tone={fg} style={{ flexShrink: 1, textAlign: 'center', fontSize: small ? 14 : 15 }}>
        {title}
      </Txt>
    </Press>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  tone,
  badge,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  tone?: string;
  badge?: number;
}) {
  const { color } = useLook();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.iconButton}>
      <Ionicons name={icon} size={26} color={tone ?? color.ink} />
      {!!badge && <Badge count={badge} />}
    </Pressable>
  );
}

export function Badge({ count }: { count: number }) {
  const styles = useStyles();
  return (
    <View style={styles.badge}>
      <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
    </View>
  );
}

export function Field({ label, style, ...rest }: TextInputProps & { label?: string }) {
  const { color } = useLook();
  const styles = useStyles();
  return (
    <View style={{ gap: 6 }}>
      {label && (
        <Txt size="small" tone={color.muted}>
          {label}
        </Txt>
      )}
      <TextInput
        accessibilityLabel={label ?? rest.placeholder}
        placeholderTextColor={color.muted}
        style={[styles.field, style]}
        {...rest}
      />
    </View>
  );
}

/** A private photo. Friends-only access is checked by the server on every download. */
export function Photo({
  path,
  style,
  contentFit = 'cover',
  label,
  onLoad,
}: {
  path: string;
  style?: ComponentProps<typeof Image>['style'];
  contentFit?: 'cover' | 'contain';
  label?: string;
  onLoad?: ComponentProps<typeof Image>['onLoad'];
}) {
  const session = useSession();
  const { t } = useLook();
  return (
    <Image
      accessibilityLabel={label ?? t('Photo')}
      style={style}
      contentFit={contentFit}
      onLoad={onLoad}
      transition={150}
      source={{
        uri: `${SUPABASE_URL}/storage/v1/object/authenticated/media/${path}`,
        headers: { Authorization: `Bearer ${session?.access_token}`, apikey: SUPABASE_KEY },
        cacheKey: path,
      }}
    />
  );
}

// Each friend keeps one colour everywhere, so they are easy to spot.
const faces = [
  ['#FFD9C7', '#8A2F0B'],
  ['#CFE8FF', '#0B4A86'],
  ['#E3D8FF', '#4B2BA0'],
  ['#FFE39A', '#6B4700'],
  ['#C5EDF5', '#0B5063'],
  ['#FFD1E3', '#8E1650'],
];
const faceOf = (name: string) =>
  faces[[...name].reduce((sum, letter) => sum + letter.codePointAt(0)!, 0) % faces.length];

export function Avatar({
  name,
  path,
  size = 48,
  online,
}: {
  name: string;
  path?: string | null;
  size?: number;
  online?: boolean;
}) {
  const { color } = useLook();
  const round = { width: size, height: size, borderRadius: size / 2 };
  const [bg, fg] = faceOf(name);
  return (
    <View style={round}>
      {path ? (
        <Photo path={path} style={[round, { backgroundColor: color.line }]} label={name} />
      ) : (
        <View style={[round, { backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={{ ...font.semibold, fontSize: size * 0.42, color: fg }}>{name.charAt(0).toUpperCase()}</Text>
        </View>
      )}
      {online && (
        <View
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: 15,
            height: 15,
            borderRadius: 8,
            borderWidth: 3,
            borderColor: color.surface,
            backgroundColor: '#1FB573',
          }}
        />
      )}
    </View>
  );
}

export function PersonRow({
  person,
  detail,
  online,
  strong,
  onPress,
  children,
}: {
  person: Pick<Person, 'full_name' | 'avatar_path'>;
  detail?: string;
  online?: boolean;
  /** Something in it is new. */
  strong?: boolean;
  onPress?: () => void;
  children?: ReactNode;
}) {
  const { color } = useLook();
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole={onPress ? 'button' : undefined}
        disabled={!onPress}
        onPress={onPress}
        style={styles.rowMain}>
        <Avatar name={person.full_name} path={person.avatar_path} size={52} online={online} />
        <View style={{ flex: 1 }}>
          <Txt weight={strong ? 'heavy' : 'semibold'} numberOfLines={1}>
            {person.full_name}
          </Txt>
          {detail && (
            <Txt
              size="small"
              weight={strong ? 'semibold' : 'regular'}
              tone={strong ? color.ink : color.muted}
              numberOfLines={2}>
              {detail}
            </Txt>
          )}
        </View>
      </Pressable>
      {children}
    </View>
  );
}

export function Heading({ children }: { children: string }) {
  return (
    <Txt
      weight="heavy"
      style={{ fontSize: 18, lineHeight: 24, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 4 }}>
      {children}
    </Txt>
  );
}

/** What to show before there is anything to show. */
export function Status({
  error,
  loading,
  title,
  hint,
}: {
  error?: string;
  loading?: boolean;
  title: string;
  hint?: string;
}) {
  const { color, t } = useLook();
  if (loading && !error) return <ActivityIndicator color={color.muted} style={{ margin: 40 }} />;
  return (
    <View style={{ padding: 40, gap: 6 }}>
      <Txt size="lead" weight="heavy" style={{ textAlign: 'center' }}>
        {error ? t('Couldn’t load this') : title}
      </Txt>
      <Txt tone={color.muted} style={{ textAlign: 'center' }}>
        {error ? `${error}. ${t('Check your connection, then reopen this screen.')}` : hint}
      </Txt>
    </View>
  );
}

const useStyles = themed((color) => ({
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  smallButton: { minHeight: 36, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 11 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 0,
    right: 0,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: sos,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: white, ...font.heavy, fontSize: 11 },
  field: {
    minHeight: 48,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: color.ground,
    ...font.regular,
    fontSize: 16,
    color: color.ink,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
}));
