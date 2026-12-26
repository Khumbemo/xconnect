import { Alert, Platform } from 'react-native';

import { t, translate } from './words';

/** Alert.alert does nothing in a browser, so fall back to the browser's own. */
export function say(title: string, message = '') {
  if (Platform.OS === 'web') window.alert(message ? `${title}\n\n${message}` : title);
  else Alert.alert(title, message);
}

export function confirm(title: string, message: string, action: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onYes();
  } else {
    Alert.alert(title, message, [
      { text: t('Go back'), style: 'cancel' },
      { text: action, style: 'destructive', onPress: onYes },
    ]);
  }
}

/** Runs something the user asked for and tells them if it failed. */
export async function attempt(work: () => Promise<unknown>) {
  try {
    await work();
    return true;
  } catch (e) {
    say(t('That didn’t work'), translate(e instanceof Error ? e.message : String(e)));
    return false;
  }
}
