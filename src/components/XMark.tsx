import Svg, { Path } from 'react-native-svg';

// One link of the chain, open where the other link passes over it.
export const link = 'M-8-17H26A17 17 0 0 1 26 17M8 17H-26A17 17 0 0 1-26-17';

/** The X: two links of a chain, holding on to each other. */
export function XMark({ size, tones }: { size: number; tones: [string, string] }) {
  const [one, two] = tones;
  return (
    <Svg width={size} height={size} viewBox="-42 -42 84 84" fill="none" strokeWidth={12}>
      <Path d={link} transform="rotate(45)" stroke={one} />
      <Path d={link} transform="rotate(-45)" stroke={two} />
    </Svg>
  );
}
