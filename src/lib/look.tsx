import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { StyleSheet, type TextStyle } from 'react-native';

import { type Colors, type ThemeName, themes } from './theme';
import { type WallpaperName, wallpapers } from './wallpapers';
import { type Language, languages, setLanguage, t } from './words';

type Choice = { theme: ThemeName; wallpaper: WallpaperName; language: Language };
const KEY = 'look';
const first: Choice = { theme: 'sky', wallpaper: 'contours', language: 'en' };
const Context = createContext<Choice & { choose: (change: Partial<Choice>) => void }>({ ...first, choose: () => {} });

/** The theme, wallpaper and language chosen on this phone. */
export function LookProvider({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<Choice>();

  const apply = (next: Choice) => {
    setLanguage(next.language);
    setChoice(next);
  };
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((saved) => {
        const { theme, wallpaper, language } = { ...first, ...JSON.parse(saved ?? '{}') };
        // A later version may drop a choice somebody had made.
        apply({
          theme: theme in themes ? theme : first.theme,
          wallpaper: wallpaper in wallpapers ? wallpaper : first.wallpaper,
          language: language in languages ? language : first.language,
        });
      })
      .catch(() => apply(first));
  }, []);

  if (!choice) return null;
  const choose = (change: Partial<Choice>) => {
    const next = { ...choice, ...change };
    apply(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch((e) => console.warn('Could not save the look', e));
  };
  return <Context.Provider value={{ ...choice, choose }}>{children}</Context.Provider>;
}

/** Colours and text for a component. Using it redraws the component when either changes. */
export function useLook() {
  const { theme, wallpaper, language, choose } = useContext(Context);
  return { theme, wallpaper, language, choose, t, color: themes[theme] as Colors };
}

/** StyleSheet.create for styles that depend on the theme. */
export function themed<const T extends Record<string, TextStyle>>(make: (color: Colors) => T) {
  const made = new Map<Colors, T>();
  return () => {
    const { color } = useLook();
    if (!made.has(color)) made.set(color, StyleSheet.create(make(color)));
    return made.get(color)!;
  };
}
