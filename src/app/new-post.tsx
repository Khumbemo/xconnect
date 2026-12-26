import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { Button, Field, Sheet } from '@/components/ui';
import { useLook } from '@/lib/look';
import { type Picked, pickPhoto, uploadPhoto } from '@/lib/photos';
import { attempt } from '@/lib/say';
import { useMyId } from '@/lib/session';
import { must, supabase } from '@/lib/supabase';

export default function NewPost() {
  const me = useMyId();
  const { t } = useLook();
  const [body, setBody] = useState('');
  const [photo, setPhoto] = useState<Picked | null>(null);

  const pick = (from: 'camera' | 'library') => () =>
    attempt(async () => {
      const next = await pickPhoto(from);
      if (next) setPhoto(next);
    });

  return (
    <Sheet>
      <ScrollView keyboardShouldPersistTaps="handled">
        <View style={{ padding: 16, paddingTop: 8, gap: 12 }}>
          <Field
            placeholder={t('What’s happening?')}
            value={body}
            onChangeText={setBody}
            multiline
            autoFocus
            maxLength={2000}
            style={{ minHeight: 120, textAlignVertical: 'top' }}
          />
          {photo && (
            <Image
              accessibilityLabel={t('Chosen photo')}
              source={photo.uri}
              contentFit="cover"
              style={{ width: '100%', aspectRatio: 1, borderRadius: 10 }}
            />
          )}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button
              title={t('Photos')}
              icon="image-outline"
              look="quiet"
              style={{ flex: 1 }}
              onPress={pick('library')}
            />
            <Button
              title={t('Camera')}
              icon="camera-outline"
              look="quiet"
              style={{ flex: 1 }}
              onPress={pick('camera')}
            />
          </View>
          <Button
            title={t('Post to friends')}
            disabled={!body.trim() && !photo}
            onPress={() =>
              attempt(async () => {
                const image_path = photo && (await uploadPhoto(`posts/${me}`, photo));
                await must(supabase.from('posts').insert({ body: body.trim(), image_path }));
                router.back();
              })
            }
          />
        </View>
      </ScrollView>
    </Sheet>
  );
}
