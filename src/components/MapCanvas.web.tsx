import { useEffect, useImperativeHandle, useRef, useState } from 'react';

import { useLook } from '@/lib/look';

import { mapHtml, type Pin } from './map-html';
import type { Drive, MapProps } from './MapCanvas';

type MapWindow = Window & {
  setPins?: (pins: Pin[]) => void;
  focusPin?: (id: string) => void;
  onCentre?: (at: string) => void;
  setRoute?: (line: [number, number][]) => void;
  drive?: (to: Drive) => void;
  onFree?: () => void;
};

export function MapCanvas({ pins, onMove, route, onFree, ref }: MapProps) {
  const { color } = useLook();
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const page = () => frame.current?.contentWindow as MapWindow | null | undefined;

  useEffect(() => {
    if (ready) page()?.setPins?.(pins);
  }, [ready, pins]);
  useEffect(() => {
    if (ready && route) page()?.setRoute?.(route);
  }, [ready, route]);
  useImperativeHandle(ref, () => ({
    focus: (id) => page()?.focusPin?.(id),
    drive: (to) => page()?.drive?.(to),
  }));

  return (
    <iframe
      ref={frame}
      title="Map"
      srcDoc={mapHtml(color)}
      onLoad={() => {
        const map = page();
        if (map && onMove) map.onCentre = (at) => onMove(JSON.parse(at));
        if (map && onFree) map.onFree = onFree;
        setReady(true);
      }}
      style={{ flex: 1, border: 0 }}
    />
  );
}
