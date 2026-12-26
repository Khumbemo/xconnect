import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { must, supabase } from './supabase';
import { t } from './words';

/** Returns a local uri, or null if the user backed out. */
export async function pickPhoto(from: 'camera' | 'library') {
  if (from === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) throw new Error(t('Allow camera access for XConnect in your phone’s settings.'));
  }
  const open = from === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
  const result = await open({ mediaTypes: 'images' });
  return result.canceled ? null : result.assets[0];
}

export type Picked = NonNullable<Awaited<ReturnType<typeof pickPhoto>>>;

/**
 * Shrinks and re-saves the photo, then uploads it. Re-saving also strips the
 * GPS position that phones hide inside photo files.
 */
export async function uploadPhoto(folder: string, photo: Picked) {
  const context = ImageManipulator.manipulate(photo.uri);
  if (Math.max(photo.width, photo.height) > 1600) {
    context.resize(photo.width >= photo.height ? { width: 1600 } : { height: 1600 });
  }
  const image = await context.renderAsync();
  const { uri } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75 });
  const bytes = await (await fetch(uri)).arrayBuffer();
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  await must(supabase.storage.from('media').upload(path, bytes, { contentType: 'image/jpeg' }));
  return path;
}
