
/* ==========================================
   Theme Modes
========================================== */

export const THEME_MODES = Object.freeze({
  LIGHT: "light",
  DARK: "dark",
  SYSTEM: "system",
} as const);

/* ==========================================
   Theme Mode Type
========================================== */

export type ThemeMode =
  (typeof THEME_MODES)[
    keyof typeof THEME_MODES
  ];

/* ==========================================
   Resolved Theme Type
========================================== */

export type ResolvedTheme =
  | typeof THEME_MODES.LIGHT
  | typeof THEME_MODES.DARK;

/* ==========================================
   Theme Configuration
========================================== */

export const THEME_CONFIG = Object.freeze({
  DEFAULT_THEME: THEME_MODES.SYSTEM,

  FALLBACK_THEME: THEME_MODES.LIGHT,

  STORAGE_KEY: "mentor_platform_theme",

  STORAGE_VERSION: 1,

  SYSTEM_MEDIA_QUERY:
    "(prefers-color-scheme: dark)",

  DARK_CLASS: "dark",

  THEME_ATTRIBUTE: "data-theme",
});

/* ==========================================
   Theme State
========================================== */

export interface ThemeState {
  theme: ThemeMode;

  resolvedTheme: ResolvedTheme;

  isInitialized: boolean;
}

/* ==========================================
   Theme Actions
========================================== */

export interface ThemeActions {
  setTheme: (theme: ThemeMode) => void;

  toggleTheme: () => void;

  resetTheme: () => void;

  initializeTheme: () => void;

  syncSystemTheme: () => void;
}

/* ==========================================
   Theme Store Type
========================================== */

export type ThemeStore =
  ThemeState & ThemeActions;

/* ==========================================
   Persisted Theme Preference
========================================== */

export interface PersistedThemePreference {
  theme: ThemeMode;
}

/* ==========================================
   Theme Mode Validation
========================================== */

export function isThemeMode(
  value: unknown,
): value is ThemeMode {
  return (
    value === THEME_MODES.LIGHT ||
    value === THEME_MODES.DARK ||
    value === THEME_MODES.SYSTEM
  );
}

/* ==========================================
   Resolved Theme Validation
========================================== */

export function isResolvedTheme(
  value: unknown,
): value is ResolvedTheme {
  return (
    value === THEME_MODES.LIGHT ||
    value === THEME_MODES.DARK
  );
}