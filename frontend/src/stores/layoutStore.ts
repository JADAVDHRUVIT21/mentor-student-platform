
import { create } from "zustand";

import {
  createJSONStorage,
  persist,
} from "zustand/middleware";

/* ==========================================
   Layout Configuration
========================================== */

export const LAYOUT_CONFIG = Object.freeze({
  STORAGE_KEY: "mentor_platform_layout",

  STORAGE_VERSION: 1,

  DESKTOP_BREAKPOINT: 1024,

  SIDEBAR_WIDTH: 260,

  SIDEBAR_COLLAPSED_WIDTH: 76,

  HEADER_HEIGHT: 64,

  MOBILE_HEADER_HEIGHT: 56,

  DEFAULT_SIDEBAR_COLLAPSED: false,
});

/* ==========================================
   Layout Types
========================================== */

export type SidebarMode =
  | "expanded"
  | "collapsed";

export interface LayoutState {
  isSidebarCollapsed: boolean;

  isMobileDrawerOpen: boolean;
}

export interface LayoutActions {
  setSidebarCollapsed: (
    collapsed: boolean,
  ) => void;

  toggleSidebar: () => void;

  expandSidebar: () => void;

  collapseSidebar: () => void;

  setMobileDrawerOpen: (
    open: boolean,
  ) => void;

  openMobileDrawer: () => void;

  closeMobileDrawer: () => void;

  toggleMobileDrawer: () => void;

  resetLayout: () => void;
}

export type LayoutStore =
  LayoutState & LayoutActions;

/* ==========================================
   Persisted Layout Preferences
========================================== */

interface PersistedLayoutPreferences {
  isSidebarCollapsed: boolean;
}

/* ==========================================
   Initial Layout State
========================================== */

const INITIAL_LAYOUT_STATE: LayoutState = {
  isSidebarCollapsed:
    LAYOUT_CONFIG.DEFAULT_SIDEBAR_COLLAPSED,

  isMobileDrawerOpen: false,
};

/* ==========================================
   Validate Persisted Preferences
========================================== */

function normalizePersistedLayout(
  value: unknown,
): PersistedLayoutPreferences {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return {
      isSidebarCollapsed:
        LAYOUT_CONFIG.DEFAULT_SIDEBAR_COLLAPSED,
    };
  }

  const preferences =
    value as Record<string, unknown>;

  return {
    isSidebarCollapsed:
      typeof preferences.isSidebarCollapsed ===
      "boolean"
        ? preferences.isSidebarCollapsed
        : LAYOUT_CONFIG.DEFAULT_SIDEBAR_COLLAPSED,
  };
}

/* ==========================================
   Safe Browser Storage
========================================== */

const safeLayoutStorage = {
  getItem(name: string): string | null {
    try {
      if (typeof window === "undefined") {
        return null;
      }

      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },

  setItem(
    name: string,
    value: string,
  ): void {
    try {
      if (typeof window === "undefined") {
        return;
      }

      window.localStorage.setItem(
        name,
        value,
      );
    } catch {
      // Layout remains functional in memory
      // when browser storage is unavailable.
    }
  },

  removeItem(name: string): void {
    try {
      if (typeof window === "undefined") {
        return;
      }

      window.localStorage.removeItem(name);
    } catch {
      // Storage removal is best effort.
    }
  },
};

/* ==========================================
   Zustand Layout Store
========================================== */

export const useLayoutStore =
  create<LayoutStore>()(
    persist(
      (set) => ({
        ...INITIAL_LAYOUT_STATE,

        /* Desktop Sidebar */

        setSidebarCollapsed: (collapsed) => {
          set({
            isSidebarCollapsed: collapsed,
          });
        },

        toggleSidebar: () => {
          set((state) => ({
            isSidebarCollapsed:
              !state.isSidebarCollapsed,
          }));
        },

        expandSidebar: () => {
          set({
            isSidebarCollapsed: false,
          });
        },

        collapseSidebar: () => {
          set({
            isSidebarCollapsed: true,
          });
        },

        /* Mobile Navigation Drawer */

        setMobileDrawerOpen: (open) => {
          set({
            isMobileDrawerOpen: open,
          });
        },

        openMobileDrawer: () => {
          set({
            isMobileDrawerOpen: true,
          });
        },

        closeMobileDrawer: () => {
          set({
            isMobileDrawerOpen: false,
          });
        },

        toggleMobileDrawer: () => {
          set((state) => ({
            isMobileDrawerOpen:
              !state.isMobileDrawerOpen,
          }));
        },

        /* Reset Layout */

        resetLayout: () => {
          set({
            ...INITIAL_LAYOUT_STATE,
          });
        },
      }),

      {
        name: LAYOUT_CONFIG.STORAGE_KEY,

        version: LAYOUT_CONFIG.STORAGE_VERSION,

        storage:
          createJSONStorage<PersistedLayoutPreferences>(
            () => safeLayoutStorage,
          ),

        /* Persist Desktop Preference Only */

        partialize: (
          state,
        ): PersistedLayoutPreferences => ({
          isSidebarCollapsed:
            state.isSidebarCollapsed,
        }),

        /* Handle Older Storage Versions */

        migrate: (
          persistedState,
          version,
        ) => {
          if (
            version >
            LAYOUT_CONFIG.STORAGE_VERSION
          ) {
            return {
              isSidebarCollapsed:
                LAYOUT_CONFIG.DEFAULT_SIDEBAR_COLLAPSED,
            };
          }

          return normalizePersistedLayout(
            persistedState,
          );
        },

        /* Safely Restore Preferences */

        merge: (
          persistedState,
          currentState,
        ): LayoutStore => ({
          ...currentState,

          ...normalizePersistedLayout(
            persistedState,
          ),

          isMobileDrawerOpen: false,
        }),
      },
    ),
  );

/* ==========================================
   Layout State Selectors
========================================== */

export const selectIsSidebarCollapsed = (
  state: LayoutStore,
): boolean => state.isSidebarCollapsed;

export const selectIsSidebarExpanded = (
  state: LayoutStore,
): boolean => !state.isSidebarCollapsed;

export const selectSidebarMode = (
  state: LayoutStore,
): SidebarMode =>
  state.isSidebarCollapsed
    ? "collapsed"
    : "expanded";

export const selectSidebarWidth = (
  state: LayoutStore,
): number =>
  state.isSidebarCollapsed
    ? LAYOUT_CONFIG.SIDEBAR_COLLAPSED_WIDTH
    : LAYOUT_CONFIG.SIDEBAR_WIDTH;

export const selectIsMobileDrawerOpen = (
  state: LayoutStore,
): boolean => state.isMobileDrawerOpen;

/* ==========================================
   Desktop Sidebar Action Selectors
========================================== */

export const selectSetSidebarCollapsed = (
  state: LayoutStore,
) => state.setSidebarCollapsed;

export const selectToggleSidebar = (
  state: LayoutStore,
) => state.toggleSidebar;

export const selectExpandSidebar = (
  state: LayoutStore,
) => state.expandSidebar;

export const selectCollapseSidebar = (
  state: LayoutStore,
) => state.collapseSidebar;

/* ==========================================
   Mobile Drawer Action Selectors
========================================== */

export const selectSetMobileDrawerOpen = (
  state: LayoutStore,
) => state.setMobileDrawerOpen;

export const selectOpenMobileDrawer = (
  state: LayoutStore,
) => state.openMobileDrawer;

export const selectCloseMobileDrawer = (
  state: LayoutStore,
) => state.closeMobileDrawer;

export const selectToggleMobileDrawer = (
  state: LayoutStore,
) => state.toggleMobileDrawer;

/* ==========================================
   Reset Action Selector
========================================== */

export const selectResetLayout = (
  state: LayoutStore,
) => state.resetLayout;

/* ==========================================
   Default Export
========================================== */

export default useLayoutStore;