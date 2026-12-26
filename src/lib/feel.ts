import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** A small vibration. Phones without a motor, or with it turned off, just skip it. */
export function feel(strength: 'light' | 'heavy' = 'light') {
  if (Platform.OS === 'web') return;
  const style = strength === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light;
  Haptics.impactAsync(style).catch(() => {});
}
