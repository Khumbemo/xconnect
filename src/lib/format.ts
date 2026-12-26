import { t } from './words';

export function ago(iso: string) {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return t('just now');
  if (min < 60) return t('{n} min ago', { n: min });
  if (min < 24 * 60) return t('{n} h ago', { n: Math.floor(min / 60) });
  if (min < 7 * 24 * 60) return t('{n} d ago', { n: Math.floor(min / 1440) });
  return new Date(iso).toLocaleDateString();
}

export function clock(iso: string) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export type Point = { lat: number; lng: number };

/** In a straight line. */
export function metresBetween(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}

/** Straight-line distance, in words. */
export function distance(a: Point, b: Point) {
  const metres = metresBetween(a, b);
  if (metres < 50) return t('right here');
  if (metres < 1000) return t('{n} m away', { n: Math.round(metres / 10) * 10 });
  return t('{n} km away', { n: (metres / 1000).toFixed(metres < 10000 ? 1 : 0) });
}

/** How far along the road, in words. */
export function length(metres: number) {
  if (metres < 1000) return t('{n} m', { n: Math.round(metres / 10) * 10 });
  return t('{n} km', { n: (metres / 1000).toFixed(metres < 10000 ? 1 : 0) });
}

export function duration(seconds: number) {
  const min = Math.max(1, Math.round(seconds / 60));
  if (min < 60) return t('{n} min', { n: min });
  return t('{h} h {n} min', { h: Math.floor(min / 60), n: min % 60 });
}
