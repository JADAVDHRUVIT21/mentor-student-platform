
import type {
  EditorLanguage,
  EditorStatistics,
  CursorPosition,
} from "./collaboration";

/* ==========================================
   Editor Configuration
========================================== */

export const EDITOR_UI_CONFIG = Object.freeze({
  MIN_FONT_SIZE: 10,

  MAX_FONT_SIZE: 24,

  DEFAULT_FONT_SIZE: 14,

  FONT_SIZE_STEP: 1,

  DEFAULT_WORD_WRAP: false,

  DEFAULT_MINIMAP: false,
});

/* ==========================================
   Editor Preferences
========================================== */

export interface EditorPreferences {
  fontSize: number;

  wordWrap: boolean;

  showMinimap: boolean;
}

/* ==========================================
   Default Editor Preferences
========================================== */

export const DEFAULT_EDITOR_PREFERENCES:
  Readonly<EditorPreferences> = Object.freeze({
    fontSize: EDITOR_UI_CONFIG.DEFAULT_FONT_SIZE,

    wordWrap: EDITOR_UI_CONFIG.DEFAULT_WORD_WRAP,

    showMinimap: EDITOR_UI_CONFIG.DEFAULT_MINIMAP,
  });

/* ==========================================
   Toolbar Connection Status
========================================== */

export type EditorToolbarConnectionStatus =
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

/* ==========================================
   Toolbar Synchronization Status
========================================== */

export type EditorToolbarSyncStatus =
  | "idle"
  | "syncing"
  | "synced"
  | "out_of_sync"
  | "error";

/* ==========================================
   Toolbar Save Status
========================================== */

export type EditorToolbarSaveStatus =
  | "idle"
  | "saving"
  | "saved"
  | "unsaved"
  | "error";

/* ==========================================
   Editor Toolbar Properties
========================================== */

export interface EditorToolbarProps {
  fileName: string;

  language: EditorLanguage;

  preferences: EditorPreferences;

  connectionStatus: EditorToolbarConnectionStatus;

  syncStatus: EditorToolbarSyncStatus;

  saveStatus: EditorToolbarSaveStatus;

  onlineCount: number;

  readOnly?: boolean;

  isLoading?: boolean;

  isSaving?: boolean;

  isDownloading?: boolean;

  isFullscreen?: boolean;

  hasPendingUpdates?: boolean;

  canSave?: boolean;

  canDownload?: boolean;

  canViewSnapshots?: boolean;

  className?: string;

  onSave?: () => void;

  onDownload?: () => void;

  onViewSnapshots?: () => void;

  onResynchronize?: () => void;

  onFontSizeChange?: (
    fontSize: number,
  ) => void;

  onWordWrapChange?: (
    enabled: boolean,
  ) => void;

  onMinimapChange?: (
    enabled: boolean,
  ) => void;

  onFullscreenToggle?: () => void;

  onResetPreferences?: () => void;
}

/* ==========================================
   Normalize Editor Font Size
========================================== */

export function normalizeEditorFontSize(
  fontSize: number,
): number {
  if (!Number.isFinite(fontSize)) {
    return EDITOR_UI_CONFIG.DEFAULT_FONT_SIZE;
  }

  return Math.min(
    EDITOR_UI_CONFIG.MAX_FONT_SIZE,

    Math.max(
      EDITOR_UI_CONFIG.MIN_FONT_SIZE,

      Math.round(fontSize),
    ),
  );
}

/* ==========================================
   Normalize Editor Preferences
========================================== */

export function normalizeEditorPreferences(
  preferences: Partial<EditorPreferences>,
): EditorPreferences {
  return {
    fontSize: normalizeEditorFontSize(
      preferences.fontSize ??
        DEFAULT_EDITOR_PREFERENCES.fontSize,
    ),

    wordWrap:
      typeof preferences.wordWrap === "boolean"
        ? preferences.wordWrap
        : DEFAULT_EDITOR_PREFERENCES.wordWrap,

    showMinimap:
      typeof preferences.showMinimap === "boolean"
        ? preferences.showMinimap
        : DEFAULT_EDITOR_PREFERENCES.showMinimap,
  };
}

/* ==========================================
   Editor Encoding
========================================== */

export type EditorEncoding = "UTF-8";

/* ==========================================
   Editor Line Ending
========================================== */

export type EditorLineEnding =
  | "LF"
  | "CRLF";

/* ==========================================
   Editor Status Bar Properties
========================================== */

export interface EditorStatusBarProps {
  language: EditorLanguage;

  statistics: EditorStatistics;

  cursorPosition?: CursorPosition | null;

  selectionLength?: number;

  encoding?: EditorEncoding;

  lineEnding?: EditorLineEnding;

  revision: number;

  sequence?: number;

  pendingCount: number;

  syncStatus: EditorToolbarSyncStatus;

  syncProgress?: number;

  connectionStatus: EditorToolbarConnectionStatus;

  saveStatus: EditorToolbarSaveStatus;

  lastSavedAt?: string | null;

  readOnly?: boolean;

  isLoading?: boolean;

  className?: string;
}

/* ==========================================
   Normalize Status Bar Count
========================================== */

export function normalizeEditorCount(
  value: number,
): number {
  if (
    !Number.isSafeInteger(value) ||
    value < 0
  ) {
    return 0;
  }

  return value;
}

/* ==========================================
   Normalize Synchronization Progress
========================================== */

export function normalizeEditorProgress(
  progress: number,
): number {
  if (!Number.isFinite(progress)) {
    return 0;
  }

  return Math.min(
    100,

    Math.max(
      0,

      Math.round(progress),
    ),
  );
}
