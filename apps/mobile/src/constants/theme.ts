/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#19172B',
    background: '#F7F6FC',
    backgroundElement: '#EFEDFF',
    backgroundSelected: '#DCD7FF',
    textSecondary: '#706D83',
  },
  dark: {
    text: '#FFFFFF',
    background: '#17152B',
    backgroundElement: '#25213F',
    backgroundSelected: '#39315E',
    textSecondary: '#C5C0DA',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const OminoTheme = {
  primary: '#6554D9',
  primaryStrong: '#5141C5',
  primarySoft: '#EFEDFF',
  midnight: '#17152B',
  // Backward-compatible aliases for screens not yet migrated.
  green: '#6554D9',
  greenDark: '#5141C5',
  greenSoft: '#EFEDFF',
  yellow: '#17152B',
  canvas: '#F7F6FC',
  surface: '#FFFFFF',
  border: '#E8E5F2',
  ink: '#19172B',
  muted: '#706D83',
  dealBlue: '#FF806E',
} as const;

export const OminoBrand = { primary: "#6554D9", primaryStrong: "#5141C5", midnight: "#17152B", lavender: "#EFEDFF", coral: "#FF806E", canvas: "#F7F6FC", ink: "#19172B", muted: "#706D83", border: "#E8E5F2" } as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
