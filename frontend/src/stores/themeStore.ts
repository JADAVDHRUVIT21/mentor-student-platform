
import { create } from "zustand";

import {
  THEME_MODES,
  THEME_CONFIG,
  isThemeMode,
} from "../types/theme";

import type {
  ThemeMode,
  ThemeStore,
  ResolvedTheme,
} from "../types/theme";

import {
  resolveTheme,
  applyTheme,
  getStoredTheme,
  saveStoredTheme,
  clearStoredTheme,
  getOppositeTheme,
} from "../utils/theme";

/* ==========================================
   Initial Theme State
========================================== */

const initialTheme = THEME_CONFIG.DEFAULT_THEME;

const initialResolvedTheme =
  THEME_CONFIG.FALLBACK_THEME;

/* ==========================================
   Zustand Theme Store
========================================== */

export const useThemeStore = create<ThemeStore>(
  (set, get) => ({

    /* ==========================================
       State
    ========================================== */

    theme: initialTheme,

    resolvedTheme: initialResolvedTheme,

    isInitialized: false,

    /* ==========================================
       Set Theme Preference
    ========================================== */

    setTheme: (theme: ThemeMode): void => {
      if (!isThemeMode(theme)) {
        return;
      }

      const resolvedTheme = resolveTheme(theme);

      saveStoredTheme(theme);

      applyTheme(resolvedTheme);

      set({
        theme,
        resolvedTheme,
        isInitialized: true,
      });
    },

    /* ==========================================
       Toggle Light / Dark Appearance
    ========================================== */

    toggleTheme: (): void => {
      const currentTheme = get().isInitialized
        ? get().resolvedTheme
        : resolveTheme(getStoredTheme());

      const nextTheme =
        getOppositeTheme(currentTheme);

      get().setTheme(nextTheme);
    },

    /* ==========================================
       Reset to Default System Appearance
    ========================================== */

    resetTheme: (): void => {
      const theme = THEME_CONFIG.DEFAULT_THEME;

      const resolvedTheme = resolveTheme(theme);

      const removed = clearStoredTheme();

      if (!removed) {
        saveStoredTheme(theme);
      }

      applyTheme(resolvedTheme);

      set({
        theme,
        resolvedTheme,
        isInitialized: true,
      });
    },

    /* ==========================================
       Initialize Theme Preference
    ========================================== */

    initializeTheme: (): void => {
      if (get().isInitialized) {
        return;
      }

      const theme = getStoredTheme();

      const resolvedTheme = resolveTheme(theme);

      applyTheme(resolvedTheme);

      set({
        theme,
        resolvedTheme,
        isInitialized: true,
      });
    },

    /* ==========================================
       Synchronize System Appearance
    ========================================== */

    syncSystemTheme: (): void => {
      const state = get();

      if (!state.isInitialized) {
        get().initializeTheme();
        return;
      }

      if (state.theme !== THEME_MODES.SYSTEM) {
        return;
      }

      const resolvedTheme = resolveTheme(
        THEME_MODES.SYSTEM,
      );

      applyTheme(resolvedTheme);

      if (
        state.resolvedTheme !== resolvedTheme
      ) {
        set({
          resolvedTheme,
        });
      }
    },
  }),
);

/* ==========================================
   Synchronize External Theme Preference

   Used for cross-tab localStorage changes.

   Does not write the preference back to
   localStorage, preventing synchronization
   feedback loops.
========================================== */

export function syncStoredTheme(
  theme: ThemeMode,
): void {
  if (!isThemeMode(theme)) {
    return;
  }

  const resolvedTheme = resolveTheme(theme);

  const state = useThemeStore.getState();

  applyTheme(resolvedTheme);

  if (
    state.theme === theme &&
    state.resolvedTheme === resolvedTheme &&
    state.isInitialized
  ) {
    return;
  }

  useThemeStore.setState({
    theme,
    resolvedTheme,
    isInitialized: true,
  });
}

/* ==========================================
   Theme Selectors
========================================== */

export const selectTheme = (
  state: ThemeStore,
): ThemeMode => state.theme;

export const selectResolvedTheme = (
  state: ThemeStore,
): ResolvedTheme => state.resolvedTheme;

export const selectIsThemeInitialized = (
  state: ThemeStore,
): boolean => state.isInitialized;

/* ==========================================
   Appearance Selectors
========================================== */

export const selectIsDarkMode = (
  state: ThemeStore,
): boolean =>
  state.resolvedTheme === THEME_MODES.DARK;

export const selectIsLightMode = (
  state: ThemeStore,
): boolean =>
  state.resolvedTheme === THEME_MODES.LIGHT;

export const selectIsSystemMode = (
  state: ThemeStore,
): boolean =>
  state.theme === THEME_MODES.SYSTEM;

/* ==========================================
   Theme Action Selectors
========================================== */

export const selectSetTheme = (
  state: ThemeStore,
): ThemeStore["setTheme"] => state.setTheme;

export const selectToggleTheme = (
  state: ThemeStore,
): ThemeStore["toggleTheme"] =>
  state.toggleTheme;

export const selectResetTheme = (
  state: ThemeStore,
): ThemeStore["resetTheme"] =>
  state.resetTheme;

/* ==========================================
   Default Export
========================================== */

export default useThemeStore;