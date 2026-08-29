import { Platform } from 'react-native';

/**
 * Vaani Theme — Phase 24 UI refinement.
 *
 * The original forest/sage/coral palette is preserved for status,
 * badges, and any pre-existing UI. The new "lavender" scale is the
 * visual identity of the AI Voice Companion concept.
 */

export const colors = {
  // Original palette
  ink: '#182220',
  muted: '#6D7B76',
  paper: '#F7F8F4',
  white: '#FFFFFF',
  line: '#E4E9E3',
  sage: '#DCE9D8',
  forest: '#295B4D',
  coral: '#E7795A',
  gold: '#C69B4B',
  error: '#B94A48',
};

/**
 * Lavender / purple accent system.
 * Used by the new AI Voice Companion surfaces (Home hero, Voice screen,
 * Chat user bubbles, FAB).
 */
export const lavender = {
  // Primary purple — main accent
  50: '#F4F1FB',
  100: '#E9E2F7',
  200: '#D7C8F0',
  300: '#BFA5E5',
  400: '#A581D6',
  500: '#8B62C4',
  600: '#7A4FB6',
  700: '#65419A',
  // Surface treatments
  soft: '#F4F1FB',
  surface: '#FBF9FD',
  // Used for avatar circles & accents
  accent: '#7A4FB6',
  accentDark: '#5B3A8C',
  accentSoft: '#E9E2F7',
};

/**
 * Semantic colors used by shared components.
 * Each semantic token maps to one of the base colors so we can tune
 * the entire palette in one place.
 */
export const semantic = {
  textPrimary: colors.ink,
  textSecondary: colors.muted,
  textOnAccent: colors.white,
  textInverse: colors.white,

  surface: colors.white,
  surfaceMuted: colors.paper,
  border: colors.line,
  borderStrong: '#D6DCD2',

  /**
   * Accent switched from forest to lavender for the AI Voice
   * Companion look. Status semantics (success/warning/info/danger)
   * are unchanged.
   */
  accent: lavender.accent,
  accentSoft: lavender.accentSoft,
  accentDark: lavender.accentDark,

  warning: colors.coral,
  warningSoft: '#FDE7DF',
  success: '#1F7A4D',
  successSoft: '#D9EFE0',
  info: '#1E40AF',
  infoSoft: '#DBEAFE',
  danger: colors.error,
  dangerSoft: '#F8D9D8',

  /**
   * Single source of truth for "this looks healthy" green.
   * Multiple prior implementations used different hex values; we
   * consolidate here.
   */
  online: '#1F7A4D',
  onlineSoft: '#D9EFE0',
};

export const shadow = Platform.select({
  ios: { shadowColor: '#16352B', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  android: { elevation: 4 },
  default: {},
}) as object;

export const shadowSubtle = Platform.select({
  ios: { shadowColor: '#16352B', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 } },
  android: { elevation: 1 },
  default: {},
}) as object;

/**
 * Lavender-tinted shadow used on the voice orb and FAB.
 */
export const shadowAccent = Platform.select({
  ios: { shadowColor: lavender.accentDark, shadowOpacity: 0.35, shadowRadius: 22, shadowOffset: { width: 0, height: 10 } },
  android: { elevation: 10 },
  default: {},
}) as object;

export const spacing = { xs: 6, sm: 10, md: 16, lg: 24, xl: 32, xxl: 48 };

/**
 * Standard corner radii. Cards and pills previously used a mix of 12,
 * 14, 16, 18, 20, 22. New shared components should pick from here.
 */
export const radii = {
  pill: 999,
  xl: 28,
  lg: 20,
  md: 16,
  sm: 12,
  xs: 8,
};

/**
 * Typography scale. Page titles, section headings, body, labels, and
 * supporting text all map here. Existing screens may use raw numbers
 * but new shared components should pull from these.
 */
export const fontSize = {
  xs: 11,
  sm: 12,
  md: 14,
  lg: 15,
  xl: 16,
  h4: 17,
  h3: 19,
  h2: 22,
  h1: 26,
  display: 30,
};

export const lineHeight = {
  xs: 16,
  sm: 18,
  md: 20,
  lg: 24,
  xl: 28,
  h3: 26,
  h2: 30,
  h1: 34,
  display: 38,
};

export const fontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
  extrabold: '800' as const,
};

export const letterSpacing = {
  tight: 0,
  normal: 0.2,
  wide: 0.5,
  eyebrow: 1.2,
  eyebrowStrong: 1.5,
};

/**
 * Min touch target height recommended for primary actions on mobile.
 * The platform minimum is 44pt; we use 44 for primary and 40 for
 * secondary controls.
 */
export const hitSlop = { top: 8, right: 8, bottom: 8, left: 8 };
