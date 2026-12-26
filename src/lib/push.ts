import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { must, supabase } from './supabase';

let token: string | undefined;

if (Platform.OS !== 'web') {
  // While the app is open it shows its own banner, so the system one stays quiet.
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function registerPush() {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Friends',
        importance: Notifications.AndroidImportance.MAX,
      });
    }
    if (!(await Notifications.requestPermissionsAsync()).granted) return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await must(supabase.rpc('save_push_token', { new_token: token }));
  } catch (e) {
    console.warn('Push notifications are not set up yet. See the README.', e);
  }
}

export async function unregisterPush() {
  if (token) await supabase.rpc('drop_push_token', { old_token: token });
  token = undefined;
}
