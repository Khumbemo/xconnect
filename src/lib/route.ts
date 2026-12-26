import { type Point, metresBetween } from './format';

// Roads and turns come from OpenStreetMap's own route service, which needs no key.
// It is told where the trip starts and ends, and nothing about who is travelling.
const SERVICE = 'https://routing.openstreetmap.de';
const WALK = 1.3; // metres a second

export type Mode = 'car' | 'foot';
export type Turn = {
  /** Metres from the start of the route. */
  at: number;
  kind: 'depart' | 'arrive' | 'roundabout' | 'turn';
  /** Degrees to the right of straight on. */
  angle: number;
  exit?: number;
  road: string;
};
export type Route = {
  line: [lng: number, lat: number][];
  /** Metres from the start to each point of the line. */
  along: number[];
  metres: number;
  seconds: number;
  turns: Turn[];
};
export type Spot = Point & {
  /** The stretch of the line it is on. */
  index: number;
  /** Metres from the start of the route. */
  at: number;
  /** Metres from the road. */
  off: number;
  /** Which way the road runs there, in degrees from north. */
  bearing: number;
};

type Step = {
  distance: number;
  name: string;
  ref?: string;
  maneuver: { type: string; modifier?: string; exit?: number };
};
type Answer = {
  routes?: {
    distance: number;
    duration: number;
    geometry: { coordinates: [number, number][] };
    legs: { steps: Step[] }[];
  }[];
};

const angles: Record<string, number> = {
  uturn: 180,
  'sharp right': 135,
  right: 90,
  'slight right': 45,
  straight: 0,
  'slight left': -45,
  left: -90,
  'sharp left': -135,
};

/** Turns an answer of the service into a route. */
export function readRoute(answer: Answer): Route | undefined {
  const found = answer.routes?.[0];
  if (!found || found.geometry.coordinates.length < 2) return;
  const line = found.geometry.coordinates;
  const along = [0];
  for (let i = 1; i < line.length; i++) along.push(along[i - 1] + metresBetween(point(line[i - 1]), point(line[i])));
  const metres = along[along.length - 1];

  let start = 0;
  const turns = found.legs[0].steps.flatMap((step): Turn[] => {
    const at = found.distance ? (start / found.distance) * metres : 0;
    start += step.distance;
    const { type, modifier, exit } = step.maneuver;
    const kind =
      type === 'depart' || type === 'arrive'
        ? type
        : type === 'roundabout' || type === 'rotary'
          ? 'roundabout'
          : ('turn' as const);
    const angle = angles[modifier ?? 'straight'] ?? 0;
    // Leaving a roundabout was already said on the way in. A road that only changes its name needs no turn.
    if (type.startsWith('exit ') || (type === 'new name' && angle === 0)) return [];
    return [{ at, kind, angle: kind === 'turn' ? angle : 0, exit, road: step.name || step.ref || '' }];
  });
  return { line, along, metres, seconds: found.duration, turns };
}

/** undefined when no road leads there. */
export async function findRoute(from: Point, to: Point, mode: Mode): Promise<Route | undefined> {
  const ends = [from, to].map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const answer = await fetch(
    `${SERVICE}/routed-${mode}/route/v1/driving/${ends}?overview=full&geometries=geojson&steps=true`,
  );
  const found = await answer.json();
  if (answer.ok) return readRoute(found);
  if (found.code !== 'NoRoute') throw new Error(`Route service answered ${answer.status}`);
  if (mode === 'car') return;
  // Many footpaths on the map end before they meet another. People can walk along the road instead.
  const road = await findRoute(from, to, 'car');
  return road && { ...road, seconds: road.metres / WALK };
}

const point = ([lng, lat]: [number, number]): Point => ({ lat, lng });

/** Where on the route somebody is. `last` keeps them on the right bend of a road that winds back beside itself. */
export function locate(route: Route, here: Point, last?: Spot): Spot {
  const near = last && nearest(route, here, last.at - 40, last.at + 120);
  return near && near.off < 40 ? near : nearest(route, here, 0, Infinity)!;
}

function nearest({ line, along }: Route, here: Point, from: number, to: number): Spot | undefined {
  const across = 111320 * Math.cos((here.lat * Math.PI) / 180);
  let best: Spot | undefined;
  for (let i = 0; i < line.length - 1; i++) {
    if (along[i + 1] < from || along[i] > to) continue;
    const ax = (line[i][0] - here.lng) * across;
    const ay = (line[i][1] - here.lat) * 110570;
    const dx = (line[i + 1][0] - line[i][0]) * across;
    const dy = (line[i + 1][1] - line[i][1]) * 110570;
    const share = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
    const off = Math.hypot(ax + share * dx, ay + share * dy);
    if (best && off >= best.off) continue;
    best = {
      index: i,
      at: along[i] + share * (along[i + 1] - along[i]),
      off,
      bearing: ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360,
      lng: line[i][0] + share * (line[i + 1][0] - line[i][0]),
      lat: line[i][1] + share * (line[i + 1][1] - line[i][1]),
    };
  }
  return best;
}
