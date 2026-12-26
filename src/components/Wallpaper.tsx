import { memo, type ReactNode, useId } from 'react';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import type { Colors } from '@/lib/theme';
import type { WallpaperName } from '@/lib/wallpapers';

const W = 390;
const H = 844;

/** Height lines of a hill, as on a walking map. */
function hill(x: number, y: number, rings: number) {
  return Array.from({ length: rings }, (_, i) => {
    const points = Array.from({ length: 72 }, (_, step) => {
      const a = (step / 72) * Math.PI * 2;
      const r = (i + 0.6) * 40 * (1 + 0.2 * Math.sin(2 * a + i * 0.22) + 0.1 * Math.sin(3 * a + 1.3 - i * 0.3));
      return `${(x + r * Math.cos(a)).toFixed(1)} ${(y + r * Math.sin(a)).toFixed(1)}`;
    });
    return `M${points.join('L')}Z`;
  });
}
const hills = [...hill(300, 190, 9), ...hill(40, 720, 9)];
const blocks = Array.from({ length: 70 }, (_, i) => ({
  x: (i % 7) * 104 - 200 + (Math.floor(i / 7) % 2) * 22,
  y: Math.floor(i / 7) * 112 - 130,
  // One wide street every third column.
  width: i % 7 === 3 ? 70 : 92,
}));

// Everything is drawn faintly, so text stays readable on top.
const art: Record<WallpaperName, (c: Colors) => ReactNode> = {
  contours: (c) =>
    hills.map((d, i) => (
      <Path key={i} d={d} fill="none" stroke={c.brandText} strokeWidth={1.4} strokeOpacity={i % 3 ? 0.1 : 0.17} />
    )),
  crossroads: (c) => (
    <>
      {[42, -42].map((angle) => (
        <G key={angle} transform={`rotate(${angle} 235 420)`}>
          <Rect x={175} y={-300} width={120} height={1440} fill={c.brandText} fillOpacity={0.07} />
          <Line
            x1={235}
            x2={235}
            y1={-300}
            y2={1140}
            stroke={c.brandText}
            strokeOpacity={0.1}
            strokeWidth={4}
            strokeDasharray="34 30"
          />
        </G>
      ))}
      <Circle cx={235} cy={420} r={92} fill={c.brandText} fillOpacity={0.05} />
      <Circle cx={235} cy={420} r={92} fill="none" stroke={c.accent} strokeOpacity={0.22} strokeWidth={4} />
    </>
  ),
  road: (c) => (
    <>
      <Circle cx={195} cy={430} r={210} fill={c.accent} fillOpacity={0.05} />
      <Circle cx={195} cy={430} r={150} fill={c.accent} fillOpacity={0.07} />
      <Circle cx={195} cy={430} r={92} fill={c.accent} fillOpacity={0.12} />
      <Path d="M0 470Q80 400 170 452T390 430V844H0Z" fill={c.brandText} fillOpacity={0.06} />
      <Path d="M0 540Q120 470 230 505T390 490V844H0Z" fill={c.brandText} fillOpacity={0.05} />
      <Path d="M214 497Q150 590 -40 844H330Q250 620 222 497Z" fill={c.brandText} fillOpacity={0.07} />
      <Path
        d="M218 505Q200 620 145 844"
        fill="none"
        stroke={c.brandText}
        strokeOpacity={0.24}
        strokeWidth={5}
        strokeDasharray="26 24"
      />
    </>
  ),
  signal: (c) => (
    <>
      {Array.from({ length: 11 }, (_, i) => (
        <Circle
          key={i}
          cx={300}
          cy={610}
          r={44 + i * 66}
          fill="none"
          stroke={c.brandText}
          strokeOpacity={0.16 - i * 0.009}
          strokeWidth={1.6}
        />
      ))}
      <Path d="M300 610L20 60A620 620 0 0 1 300 -10Z" fill={c.brandText} fillOpacity={0.04} />
      <Circle cx={300} cy={610} r={13} fill={c.accent} fillOpacity={0.22} />
    </>
  ),
  streets: (c) => (
    <G transform="rotate(-16 195 422)">
      {blocks.map((block, i) => (
        <Rect key={i} {...block} height={100} rx={12} fill={c.brandText} fillOpacity={0.045} />
      ))}
      <Path
        d="M46 760V430H262V120"
        fill="none"
        stroke={c.accent}
        strokeOpacity={0.2}
        strokeWidth={7}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <Circle cx={46} cy={760} r={11} fill={c.accent} fillOpacity={0.22} />
      <Circle cx={262} cy={120} r={11} fill={c.accent} fillOpacity={0.22} />
    </G>
  ),
  plain: () => null,
};

/** The picture behind a chat, in the colours of the theme. Fills whatever it is in. */
export const Wallpaper = memo(function Wallpaper({ name, color }: { name: WallpaperName; color: Colors }) {
  // On the web, ids are shared by every drawing on the page.
  const id = useId().replace(/\W/g, '');
  const from = color.dark ? color.surface : color.ground;
  const to = color.dark || name === 'plain' ? from : color.tint;
  return (
    <Svg
      width="100%"
      height="100%"
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      style={{ position: 'absolute', left: 0, top: 0, backgroundColor: from }}
      pointerEvents="none"
      aria-hidden>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={from} />
          <Stop offset="1" stopColor={to} />
        </LinearGradient>
      </Defs>
      <Rect width={W} height={H} fill={`url(#${id})`} />
      {art[name](color)}
    </Svg>
  );
});
