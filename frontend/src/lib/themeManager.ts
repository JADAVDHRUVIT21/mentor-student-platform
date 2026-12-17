
import useThemeStore, {
  syncStoredTheme,
} from "../stores/themeStore";

import {
  THEME_MODES,
} from "../types/theme";

import {
  isBrowser,
  getStoredTheme,
  subscribeToSystemTheme,
  subscribeToStoredTheme,
} from "../utils/theme";

/* ==========================================
   Theme Manager
========================================== */

class ThemeManager {
  private initialized = false;

  private unsubscribeSystemTheme:
    (() => void) | null = null;

  private unsubscribeStoredTheme:
    (() => void) | null = null;

  /* ==========================================
     Initialize Theme Management
  ========================================== */

  public initialize(): void {
    if (!isBrowser() || this.initialized) {
      return;
    }

    try {
      useThemeStore
        .getState()
        .initializeTheme();

      this.unsubscribeSystemTheme =
        subscribeToSystemTheme(() => {
          this.handleSystemThemeChange();
        });

      this.unsubscribeStoredTheme =
        subscribeToStoredTheme((theme) => {
          syncStoredTheme(theme);
        });

      this.initialized = true;

      useThemeStore
        .getState()
        .syncSystemTheme();
    } catch (error: unknown) {
      this.dispose();

      throw error;
    }
  }

  /* ==========================================
     Handle System Appearance Changes
  ========================================== */

  private handleSystemThemeChange(): void {
    const store = useThemeStore.getState();

    if (store.theme !== THEME_MODES.SYSTEM) {
      return;
    }

    store.syncSystemTheme();
  }

  /* ==========================================
     Synchronize Persisted Preference

     Can be called when the application
     needs to re-read the stored preference.
  ========================================== */

  public synchronize(): void {
    if (!isBrowser()) {
      return;
    }

    if (!this.initialized) {
      this.initialize();
      return;
    }

    const theme = getStoredTheme();

    syncStoredTheme(theme);
  }

  /* ==========================================
     Check Initialization Status
  ========================================== */

  public isInitialized(): boolean {
    return this.initialized;
  }

  /* ==========================================
     Dispose Theme Event Listeners
  ========================================== */

  public dispose(): void {
    this.initialized = false;

    const unsubscribeSystem =
      this.unsubscribeSystemTheme;

    const unsubscribeStorage =
      this.unsubscribeStoredTheme;

    this.unsubscribeSystemTheme = null;

    this.unsubscribeStoredTheme = null;

    try {
      unsubscribeSystem?.();
    } finally {
      unsubscribeStorage?.();
    }
  }
}

/* ==========================================
   Singleton Theme Manager
========================================== */

export const themeManager =
  new ThemeManager();

/* ==========================================
   Initialize Application Theme
========================================== */

export function initializeTheme(): void {
  themeManager.initialize();
}

/* ==========================================
   Synchronize Application Theme
========================================== */

export function synchronizeTheme(): void {
  themeManager.synchronize();
}

/* ==========================================
   Dispose Application Theme Manager
========================================== */

export function disposeTheme(): void {
  themeManager.dispose();
}

/* ==========================================
   Vite Hot Module Replacement Cleanup
========================================== */

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    themeManager.dispose();
  });
}

/* ==========================================
   Default Export
========================================== */

export default themeManager;