export type Colors = {
  dark: boolean;
  brand: string; // main buttons, my messages, pickups
  onBrand: string;
  brandText: string; // brand colour when it is text on a surface
  tint: string;
  accent: string; // "come and get me"
  onAccent: string;
  danger: string; // danger as text. The SOS button is always `sos`
  ink: string;
  muted: string;
  line: string;
  ground: string;
  surface: string;
  bar: string; // the toolbars at the top and the bottom
  logo: [string, string]; // its two links, on the colour of the toolbars
};

export const sos = '#C8202F';
export const white = '#FFFFFF';

export const themes = {
  sky: {
    name: 'Sky blue',
    dark: false,
    brand: '#1B6FD0',
    onBrand: white,
    brandText: '#124F99',
    tint: '#D0EAFB',
    accent: '#FFB81C',
    onAccent: '#16191B',
    danger: '#B51B25',
    ink: '#10294A',
    muted: '#48617E',
    line: '#C5DFF2',
    ground: '#DFF0FC',
    surface: '#F4FAFF',
    bar: '#A2D6F8',
    logo: [white, '#FFB81C'],
  },
  water: {
    name: 'Water blue',
    dark: false,
    brand: '#007A99',
    onBrand: white,
    brandText: '#005A70',
    tint: '#BFECF4',
    accent: '#FFB81C',
    onAccent: '#16191B',
    danger: '#B51B25',
    ink: '#062F3A',
    muted: '#3F636D',
    line: '#AEDDE6',
    ground: '#CDEFF5',
    surface: '#EFFBFD',
    bar: '#7FD5E5',
    logo: [white, '#FFB81C'],
  },
  pink: {
    name: 'Light pink',
    dark: false,
    brand: '#BF2F75',
    onBrand: white,
    brandText: '#961D53',
    tint: '#FFD9E4',
    accent: '#FFB81C',
    onAccent: '#16191B',
    danger: '#B51B25',
    ink: '#3A1426',
    muted: '#7A5263',
    line: '#F6CEDB',
    ground: '#FFE4EC',
    surface: '#FFF7F9',
    bar: '#FFB9CF',
    logo: [white, '#FFB81C'],
  },
  white: {
    name: 'White',
    dark: false,
    brand: '#16191B',
    onBrand: white,
    brandText: '#16191B',
    tint: '#E6E9EB',
    accent: '#FFB81C',
    onAccent: '#16191B',
    danger: sos,
    ink: '#16191B',
    muted: '#5E6569',
    line: '#E4E7E8',
    ground: '#F2F4F4',
    surface: white,
    bar: white,
    logo: ['#00684A', '#FFB81C'],
  },
  black: {
    name: 'Black',
    dark: true,
    brand: '#F2F3F4',
    onBrand: '#000000',
    brandText: '#F2F3F4',
    tint: '#2A2C2F',
    accent: '#FFB81C',
    onAccent: '#16191B',
    danger: '#FF8C92',
    ink: '#F2F3F4',
    muted: '#A9AEB4',
    line: '#2C2E32',
    ground: '#1A1B1E',
    surface: '#000000',
    bar: '#000000',
    logo: [white, '#FFB81C'],
  },
  navy: {
    name: 'Dark navy',
    dark: true,
    brand: '#2F66D8',
    onBrand: white,
    brandText: '#9CC0FF',
    tint: '#101C6B',
    accent: '#FFB81C',
    onAccent: '#16191B',
    danger: '#FF9AA0',
    ink: '#EEF3FC',
    muted: '#A6B6D3',
    line: '#162264',
    ground: '#0A1150',
    surface: '#00022E',
    bar: '#00022E',
    logo: [white, '#FFB81C'],
  },
} satisfies Record<string, Colors & { name: string }>;

export type ThemeName = keyof typeof themes;

// Figtree everywhere. On Android each weight is a font file of its own.
export const font = {
  regular: { fontFamily: 'Figtree_400Regular' },
  semibold: { fontFamily: 'Figtree_600SemiBold' },
  heavy: { fontFamily: 'Figtree_700Bold' },
  sign: { fontFamily: 'Figtree_800ExtraBold' },
} as const;
