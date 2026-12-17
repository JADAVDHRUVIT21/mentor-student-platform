
import {
  THEME_MODES,
  THEME_CONFIG,
  isThemeMode,
  isResolvedTheme,
} from "../types/theme";

import type {
  ThemeMode,
  ResolvedTheme,
} from "../types/theme";

/* ==========================================
   Browser Environment Detection
========================================== */

export function isBrowser(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof document !== "undefined"
  );
}

/* ==========================================
   System Theme Media Query
========================================== */

export function getSystemThemeMediaQuery():
  MediaQueryList | null {
  if (
    !isBrowser() ||
    typeof window.matchMedia !== "function"
  ) {
    return null;
  }

  try {
    return window.matchMedia(
      THEME_CONFIG.SYSTEM_MEDIA_QUERY,
    );
  } catch {
    return null;
  }
}

/* ==========================================
   Detect System Appearance
========================================== */

export function getSystemTheme(): ResolvedTheme {
  const mediaQuery = getSystemThemeMediaQuery();

  if (!mediaQuery) {
    return THEME_CONFIG.FALLBACK_THEME;
  }

  return mediaQuery.matches
    ? THEME_MODES.DARK
    : THEME_MODES.LIGHT;
}

/* ==========================================
   Resolve Theme Preference
========================================== */

export function resolveTheme(
  theme: ThemeMode,
): ResolvedTheme {
  if (theme === THEME_MODES.SYSTEM) {
    return getSystemTheme();
  }

  if (isResolvedTheme(theme)) {
    return theme;
  }

  return THEME_CONFIG.FALLBACK_THEME;
}

/* ==========================================
   Parse Stored Theme Preference
========================================== */

export function parseStoredTheme(
  rawValue: string | null,
): ThemeMode {
  if (!rawValue) {
    return THEME_CONFIG.DEFAULT_THEME;
  }

  try {
    const parsed: unknown = JSON.parse(rawValue);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed)
    ) {
      return THEME_CONFIG.DEFAULT_THEME;
    }

    const preference = parsed as Record<
      string,
      unknown
    >;

    if (
      preference.version !==
      THEME_CONFIG.STORAGE_VERSION
    ) {
      return THEME_CONFIG.DEFAULT_THEME;
    }

    if (isThemeMode(preference.theme)) {
      return preference.theme;
    }

    return THEME_CONFIG.DEFAULT_THEME;
  } catch {
    return THEME_CONFIG.DEFAULT_THEME;
  }
}

/* ==========================================
   Read Stored Theme Preference
========================================== */

export function getStoredTheme(): ThemeMode {
  if (!isBrowser()) {
    return THEME_CONFIG.DEFAULT_THEME;
  }

  try {
    const storedValue =
      window.localStorage.getItem(
        THEME_CONFIG.STORAGE_KEY,
      );

    return parseStoredTheme(storedValue);
  } catch {
    return THEME_CONFIG.DEFAULT_THEME;
  }
}

/* ==========================================
   Save Theme Preference
========================================== */

export function saveStoredTheme(
  theme: ThemeMode,
): boolean {
  if (!isBrowser() || !isThemeMode(theme)) {
    return false;
  }

  try {
    const preference = {
      version: THEME_CONFIG.STORAGE_VERSION,
      theme,
    };

    window.localStorage.setItem(
      THEME_CONFIG.STORAGE_KEY,
      JSON.stringify(preference),
    );

    return true;
  } catch {
    return false;
  }
}

/* ==========================================
   Remove Stored Theme Preference
========================================== */

export function clearStoredTheme(): boolean {
  if (!isBrowser()) {
    return false;
  }

  try {
    window.localStorage.removeItem(
      THEME_CONFIG.STORAGE_KEY,
    );

    return true;
  } catch {
    return false;
  }
}

/* ==========================================
   Apply Theme to HTML Document
========================================== */

export function applyTheme(
  theme: ResolvedTheme,
): void {
  if (!isBrowser()) {
    return;
  }

  const resolvedTheme = isResolvedTheme(theme)
    ? theme
    : THEME_CONFIG.FALLBACK_THEME;

  const root = document.documentElement;

  const isDark =
    resolvedTheme === THEME_MODES.DARK;

  root.classList.toggle(
    THEME_CONFIG.DARK_CLASS,
    isDark,
  );

  root.setAttribute(
    THEME_CONFIG.THEME_ATTRIBUTE,
    resolvedTheme,
  );

  root.style.colorScheme = resolvedTheme;
}

/* ==========================================
   Get Applied Document Theme
========================================== */

export function getAppliedTheme(): ResolvedTheme {
  if (!isBrowser()) {
    return THEME_CONFIG.FALLBACK_THEME;
  }

  const root = document.documentElement;

  return root.classList.contains(
    THEME_CONFIG.DARK_CLASS,
  )
    ? THEME_MODES.DARK
    : THEME_MODES.LIGHT;
}

/* ==========================================
   Get Opposite Theme
========================================== */

export function getOppositeTheme(
  theme: ResolvedTheme,
): ResolvedTheme {
  return theme === THEME_MODES.DARK
    ? THEME_MODES.LIGHT
    : THEME_MODES.DARK;
}

/* ==========================================
   Initialize Document Theme
========================================== */

export function initializeDocumentTheme(): {
  theme: ThemeMode;
  resolvedTheme: ResolvedTheme;
} {
  const theme = getStoredTheme();

  const resolvedTheme = resolveTheme(theme);

  applyTheme(resolvedTheme);

  return {
    theme,
    resolvedTheme,
  };
}

/* ==========================================
   Subscribe to System Appearance Changes
========================================== */

export function subscribeToSystemTheme(
  callback: (theme: ResolvedTheme) => void,
): () => void {
  const mediaQuery = getSystemThemeMediaQuery();

  if (!mediaQuery) {
    return () => {};
  }

  const handleChange = (
    event: MediaQueryListEvent,
  ): void => {
    callback(
      event.matches
        ? THEME_MODES.DARK
        : THEME_MODES.LIGHT,
    );
  };

  mediaQuery.addEventListener(
    "change",
    handleChange,
  );

  return () => {
    mediaQuery.removeEventListener(
      "change",
      handleChange,
    );
  };
}

/* ==========================================
   Subscribe to Cross-Tab Theme Changes
========================================== */

export function subscribeToStoredTheme(
  callback: (theme: ThemeMode) => void,
): () => void {
  if (!isBrowser()) {
    return () => {};
  }

  const handleStorage = (
    event: StorageEvent,
  ): void => {
    try {
      if (
        event.storageArea !== window.localStorage
      ) {
        return;
      }
    } catch {
      return;
    }

    if (event.key === null) {
      callback(getStoredTheme());
      return;
    }

    if (
      event.key !== THEME_CONFIG.STORAGE_KEY
    ) {
      return;
    }

    callback(getStoredTheme());
  };

  window.addEventListener(
    "storage",
    handleStorage,
  );

  return () => {
    window.removeEventListener(
      "storage",
      handleStorage,
    );
  };
}