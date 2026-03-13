import lightTheme from './light.json';
import darkTheme from './dark.json';
import type { Theme } from './types';

export const themes: Record<string, Theme> = {
  light: lightTheme as Theme,
  dark: darkTheme as Theme,
};

export { lightTheme, darkTheme };
export type { Theme };
