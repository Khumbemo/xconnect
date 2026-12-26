import Svg, { Circle, G, Path } from 'react-native-svg';

import type { Turn } from '@/lib/route';

import { Icon } from './ui';

/** The arrow for a turn: up the road, then off at its angle. */
export function TurnArrow({ turn, size, tone }: { turn: Turn; size: number; tone: string }) {
  if (turn.kind === 'arrive') return <Icon name="location" size={size} color={tone} />;
  const round = turn.kind === 'roundabout';
  const back = turn.angle === 180;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="-20 -20 40 40"
      fill="none"
      stroke={tone}
      strokeWidth={5}
      strokeLinecap="round"
      strokeLinejoin="round">
      {round ? (
        <>
          <Circle cy={-3} r={8.5} />
          <Path d="M0 6V17" />
          <Path d="M8 -9L15 -15M7.5 -16H15.5V-8" strokeWidth={4} />
        </>
      ) : back ? (
        <Path d="M-8 17V-4A8 8 0 0 1 8 -4V9M1.5 3L8 10L14.5 3" />
      ) : (
        <>
          <Path d={turn.angle ? 'M0 17V0' : 'M0 17V-10'} />
          <G transform={`rotate(${turn.angle})`}>
            <Path d="M0 0V-14M-7 -8L0 -15L7 -8" />
          </G>
        </>
      )}
    </Svg>
  );
}
