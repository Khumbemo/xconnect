import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MapCanvas } from '@/components/MapCanvas';
import type { Pin } from '@/components/map-html';
import { Button, Icon, Sheet, Txt } from '@/components/ui';
import { useLook } from '@/lib/look';
import { usePlaces } from '@/lib/places';

/** Move the map until the mark in the middle is on the right spot. */
export default function PickPlace() {
  const { lat, lng } = useLocalSearchParams<{ lat?: string; lng?: string }>();
  const { color, t } = useLook();
  const { bottom } = useSafeAreaInsets();
  const [centre, setCentre] = useState<{ lat: number; lng: number }>();
  const { pins } = usePlaces([]);
  const [chosen] = useState<Pin[] | undefined>(
    lat && lng ? [{ id: 'place', name: t('Place'), lat: Number(lat), lng: Number(lng), look: 'plan' }] : undefined,
  );
  return (
    <Sheet>
      <Txt tone={color.muted} style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
        {t('Move the map until the mark is on the right spot.')}
      </Txt>
      <View style={{ flex: 1, backgroundColor: color.line }}>
        <MapCanvas pins={chosen ?? pins} onMove={setCentre} />
        <View
          pointerEvents="none"
          style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
          {/* The tip of the mark is at its bottom. */}
          <Icon name="location" size={48} color={color.danger} style={{ marginBottom: 44 }} />
        </View>
      </View>
      <Button
        title={t('Use this place')}
        disabled={!centre}
        style={{ margin: 16, marginBottom: Math.max(bottom, 16) }}
        onPress={() =>
          centre &&
          router.dismissTo({
            pathname: '/edit-plan',
            params: { lat: centre.lat.toFixed(6), lng: centre.lng.toFixed(6) },
          })
        }
      />
    </Sheet>
  );
}
