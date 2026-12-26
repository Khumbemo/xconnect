import { type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { WebView } from 'react-native-webview';

import { useLook } from '@/lib/look';

import { mapHtml, type Pin } from './map-html';

/** Where the traveller is on the route. `follow` brings the map back to them. */
export type Drive = { lat: number; lng: number; bearing: number; index: number; follow?: boolean };
export type MapHandle = { focus: (id: string) => void; drive: (to: Drive) => void };
export type MapProps = {
  pins: Pin[];
  /** Where the middle of the map is, each time it comes to rest. */
  onMove?: (centre: { lat: number; lng: number }) => void;
  route?: [number, number][];
  /** Somebody moved the map away from the traveller. */
  onFree?: () => void;
  ref?: Ref<MapHandle>;
};

export function MapCanvas({ pins, onMove, route, onFree, ref }: MapProps) {
  const { color } = useLook();
  const view = useRef<WebView<object>>(null);
  const [ready, setReady] = useState(false);
  const call = (code: string) => view.current?.injectJavaScript(`${code};true;`);

  useEffect(() => {
    if (ready) call(`setPins(${JSON.stringify(pins)})`);
  }, [ready, pins]);
  useEffect(() => {
    if (ready && route) call(`setRoute(${JSON.stringify(route)})`);
  }, [ready, route]);
  useImperativeHandle(ref, () => ({
    focus: (id) => call(`focusPin(${JSON.stringify(id)})`),
    drive: (to) => call(`drive(${JSON.stringify(to)})`),
  }));

  return (
    <WebView<object>
      ref={view}
      style={{ flex: 1 }}
      originWhitelist={['*']}
      // On Android, a finger on the map moves the map and not the tabs.
      nestedScrollEnabled
      source={{ html: mapHtml(color), baseUrl: 'https://localhost' }}
      onLoadEnd={() => setReady(true)}
      onMessage={(e) => {
        const news = JSON.parse(e.nativeEvent.data);
        if (news.free) onFree?.();
        else onMove?.(news);
      }}
      // The map credits are links. Open them in the browser, not in the map.
      onShouldStartLoadWithRequest={({ url }) => {
        if (url.startsWith('https://localhost') || url.startsWith('about:')) return true;
        Linking.openURL(url);
        return false;
      }}
    />
  );
}
