
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  FileCode2,
  History,
  Loader2,
  Lock,
  Maximize,
  Minimize,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings2,
  Users,
  Wifi,
  WifiOff,
  WrapText,
  Map,
} from "lucide-react";

import {
  IconButton,
} from "../ui/Button";

import {
  DropdownMenu,
} from "../ui/DropdownMenu";

import type {
  DropdownMenuEntry,
} from "../ui/DropdownMenu";

import {
  Tooltip,
} from "../ui/Tooltip";

import {
  EDITOR_LANGUAGE_CONFIG,
} from "../../types/collaboration";

import {
  EDITOR_UI_CONFIG,
  normalizeEditorFontSize,
} from "../../types/editor";

import type {
  EditorToolbarProps,
  EditorToolbarConnectionStatus,
  EditorToolbarSyncStatus,
  EditorToolbarSaveStatus,
} from "../../types/editor";

import { cn } from "../../utils/cn";

/* ==========================================
   Connection Status
========================================== */

function ConnectionIndicator({
  status,
}: {
  status: EditorToolbarConnectionStatus;
}) {
  const connected = status === "connected";

  const connecting =
    status === "connecting" ||
    status === "reconnecting";

  const Icon = connected
    ? Wifi
    : connecting
      ? Loader2
      : WifiOff;

  const label = connected
    ? "Connected"
    : status === "connecting"
      ? "Connecting"
      : status === "reconnecting"
        ? "Reconnecting"
        : status === "error"
          ? "Connection error"
          : "Disconnected";

  return (
    <span
      role="status"
      aria-label={`Connection: ${label}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5",
        "whitespace-nowrap text-xs font-medium",

        connected
          ? "text-emerald-600 dark:text-emerald-400"
          : connecting
            ? "text-amber-600 dark:text-amber-400"
            : "text-zinc-500 dark:text-zinc-400",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "size-3.5",
          connecting &&
            "animate-spin motion-reduce:animate-none",
        )}
      />

      <span>{label}</span>
    </span>
  );
}

/* ==========================================
   Synchronization Status
========================================== */

function SyncIndicator({
  status,
}: {
  status: EditorToolbarSyncStatus;
}) {
  const synced = status === "synced";

  const syncing = status === "syncing";

  const failed =
    status === "error" ||
    status === "out_of_sync";

  const Icon = synced
    ? CheckCircle2
    : syncing
      ? Loader2
      : failed
        ? AlertCircle
        : Cloud;

  const label = synced
    ? "Synced"
    : syncing
      ? "Syncing"
      : status === "out_of_sync"
        ? "Out of sync"
        : status === "error"
          ? "Sync error"
          : "Not synced";

  return (
    <span
      role="status"
      aria-label={`Synchronization: ${label}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5",
        "whitespace-nowrap text-xs font-medium",

        synced
          ? "text-emerald-600 dark:text-emerald-400"
          : syncing || failed
            ? "text-amber-600 dark:text-amber-400"
            : "text-zinc-500 dark:text-zinc-400",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "size-3.5",
          syncing &&
            "animate-spin motion-reduce:animate-none",
        )}
      />

      <span>{label}</span>
    </span>
  );
}

/* ==========================================
   Save Status
========================================== */

function SaveIndicator({
  status,
  hasPendingUpdates,
  isSaving,
}: {
  status: EditorToolbarSaveStatus;
  hasPendingUpdates: boolean;
  isSaving: boolean;
}) {
  const saving =
    isSaving || status === "saving";

  const failed = status === "error";

  const pending =
    hasPendingUpdates ||
    status === "unsaved";

  const saved =
    status === "saved" &&
    !pending &&
    !saving;

  const Icon = failed
    ? CloudOff
    : saving
      ? Loader2
      : saved
        ? CheckCircle2
        : Cloud;

  const label = failed
    ? "Save failed"
    : saving
      ? "Saving"
      : pending
        ? "Unsaved changes"
        : saved
          ? "Saved"
          : "Not saved";

  return (
    <span
      role="status"
      aria-label={`Save status: ${label}`}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5",
        "whitespace-nowrap text-xs font-medium",

        failed
          ? "text-red-600 dark:text-red-400"
          : saved
            ? "text-emerald-600 dark:text-emerald-400"
            : saving || pending
              ? "text-amber-600 dark:text-amber-400"
              : "text-zinc-500 dark:text-zinc-400",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "size-3.5",
          saving &&
            !failed &&
            "animate-spin motion-reduce:animate-none",
        )}
      />

      <span>{label}</span>
    </span>
  );
}

/* ==========================================
   Toolbar Separator
========================================== */

function ToolbarSeparator() {
  return (
    <span
      aria-hidden="true"
      className="
        mx-1 hidden h-5 w-px shrink-0
        bg-zinc-200 dark:bg-zinc-700
        sm:block
      "
    />
  );
}

/* ==========================================
   Collaborative Editor Toolbar
========================================== */

export function EditorToolbar({
  fileName,
  language,
  preferences,

  connectionStatus,
  syncStatus,
  saveStatus,

  onlineCount,

  readOnly = true,
  isLoading = false,
  isSaving = false,
  isDownloading = false,
  isFullscreen = false,
  hasPendingUpdates = false,

  canSave = false,
  canDownload = false,
  canViewSnapshots = false,

  className,

  onSave,
  onDownload,
  onViewSnapshots,
  onResynchronize,

  onFontSizeChange,
  onWordWrapChange,
  onMinimapChange,

  onFullscreenToggle,
  onResetPreferences,
}: EditorToolbarProps) {
  /* ========================================
     Derived Editor State
  ======================================== */

  const languageConfig =
    EDITOR_LANGUAGE_CONFIG[language];

  const fontSize = normalizeEditorFontSize(
    preferences.fontSize,
  );

  const connected =
    connectionStatus === "connected";

  const synchronized =
    syncStatus === "synced";

  const syncing =
    syncStatus === "syncing";

  const saving =
    isSaving || saveStatus === "saving";

  const participantCount =
    Number.isFinite(onlineCount)
      ? Math.max(0, Math.floor(onlineCount))
      : 0;

  /* ========================================
     Action Permissions
  ======================================== */

  const saveDisabled =
    !onSave ||
    !canSave ||
    readOnly ||
    isLoading ||
    saving ||
    !connected ||
    !synchronized ||
    hasPendingUpdates;

  const downloadDisabled =
    !onDownload ||
    !canDownload ||
    isLoading ||
    isDownloading ||
    !connected ||
    !synchronized ||
    hasPendingUpdates;

  const snapshotsDisabled =
    !onViewSnapshots ||
    !canViewSnapshots ||
    isLoading;

  const resynchronizeDisabled =
    !onResynchronize ||
    !connected ||
    isLoading ||
    syncing ||
    saving;

  const fullscreenDisabled =
    !onFullscreenToggle;

  const settingsDisabled =
    !onFontSizeChange &&
    !onWordWrapChange &&
    !onMinimapChange &&
    !onResetPreferences;

  /* ========================================
     Editor Settings Menu
  ======================================== */

  const settingsItems: DropdownMenuEntry[] = [
    {
      type: "label",
      id: "editor-preferences",
      label: "Editor Preferences",
    },

    {
      type: "separator",
      id: "preferences-separator",
    },

    {
      id: "increase-font-size",
      label: "Increase font size",
      description: `Current size: ${fontSize}px`,
      icon: <Plus className="size-4" />,

      disabled:
        !onFontSizeChange ||
        fontSize >= EDITOR_UI_CONFIG.MAX_FONT_SIZE,

      onSelect: () => {
        onFontSizeChange?.(
          normalizeEditorFontSize(
            fontSize +
              EDITOR_UI_CONFIG.FONT_SIZE_STEP,
          ),
        );
      },
    },

    {
      id: "decrease-font-size",
      label: "Decrease font size",
      icon: <Minus className="size-4" />,

      disabled:
        !onFontSizeChange ||
        fontSize <= EDITOR_UI_CONFIG.MIN_FONT_SIZE,

      onSelect: () => {
        onFontSizeChange?.(
          normalizeEditorFontSize(
            fontSize -
              EDITOR_UI_CONFIG.FONT_SIZE_STEP,
          ),
        );
      },
    },

    {
      type: "separator",
      id: "display-separator",
    },

    {
      id: "word-wrap",
      label: "Word wrap",
      description: "Wrap long lines of code",
      icon: <WrapText className="size-4" />,

      checked: preferences.wordWrap,

      disabled: !onWordWrapChange,

      onSelect: () => {
        onWordWrapChange?.(
          !preferences.wordWrap,
        );
      },
    },

    {
      id: "minimap",
      label: "Minimap",
      description: "Show document overview",
      icon: <Map className="size-4" />,

      checked: preferences.showMinimap,

      disabled: !onMinimapChange,

      onSelect: () => {
        onMinimapChange?.(
          !preferences.showMinimap,
        );
      },
    },

    {
      type: "separator",
      id: "reset-separator",
    },

    {
      id: "reset-preferences",
      label: "Reset preferences",
      icon: <RotateCcw className="size-4" />,

      disabled: !onResetPreferences,

      onSelect: () => {
        onResetPreferences?.();
      },
    },
  ];

  /* ========================================
     Render Toolbar
  ======================================== */

  return (
    <div
      role="group"
      aria-label="Collaborative editor toolbar"
      data-read-only={readOnly}
      data-connection-status={connectionStatus}
      data-sync-status={syncStatus}
      data-save-status={saveStatus}
      className={cn(
        "relative z-10 shrink-0",
        "border-b border-zinc-200",
        "bg-zinc-50/95 backdrop-blur-xl",

        "dark:border-zinc-800",
        "dark:bg-zinc-900/95",

        className,
      )}
    >
      {/* ====================================
          Main Toolbar Row
      ==================================== */}

      <div
        className="
          flex min-h-12 flex-wrap
          items-center justify-between
          gap-x-3 gap-y-2 px-3 py-2
          sm:px-4
        "
      >
        {/* File Information */}

        <div
          className="
            flex min-w-0 flex-1
            items-center gap-2.5
          "
        >
          {/* macOS Window Decoration */}

          <div
            aria-hidden="true"
            className="
              hidden shrink-0 items-center
              gap-1.5 lg:flex
            "
          >
            <span
              className="
                size-2.5 rounded-full
                bg-[#ff5f57]
              "
            />

            <span
              className="
                size-2.5 rounded-full
                bg-[#febc2e]
              "
            />

            <span
              className="
                size-2.5 rounded-full
                bg-[#28c840]
              "
            />
          </div>

          <span
            aria-hidden="true"
            className="
              hidden h-5 w-px shrink-0
              bg-zinc-200
              dark:bg-zinc-700 lg:block
            "
          />

          {/* File Icon */}

          <div
            className="
              flex size-8 shrink-0
              items-center justify-center
              rounded-lg bg-indigo-500/10
              text-indigo-600
              dark:text-indigo-400
            "
          >
            <FileCode2
              aria-hidden="true"
              className="size-4"
            />
          </div>

          {/* File Name and Language */}

          <div className="min-w-0">
            <p
              title={fileName}
              className="
                truncate text-sm font-semibold
                text-zinc-800
                dark:text-zinc-100
              "
            >
              {fileName}
            </p>

            <p
              className="
                text-[11px] font-medium
                text-zinc-500
                dark:text-zinc-400
              "
            >
              {languageConfig.label}
            </p>
          </div>

          {/* Read-only Indicator */}

          {readOnly && (
            <span
              className="
                inline-flex shrink-0 items-center
                gap-1 rounded-md
                bg-amber-500/10
                px-2 py-1 text-[10px]
                font-semibold text-amber-700
                dark:text-amber-400
              "
            >
              <Lock
                aria-hidden="true"
                className="size-3"
              />

              <span>Read only</span>
            </span>
          )}
        </div>

        {/* Online Participants */}

        <Tooltip
          content={`${participantCount} participants online`}
          side="bottom"
        >
          <div
            aria-label={`${participantCount} participants online`}
            className="
              inline-flex shrink-0 items-center
              gap-1.5 rounded-lg
              border border-zinc-200
              bg-white px-2.5 py-1.5
              text-xs font-medium
              text-zinc-600
              dark:border-zinc-700
              dark:bg-zinc-800
              dark:text-zinc-300
            "
          >
            <span
              aria-hidden="true"
              className={cn(
                "size-1.5 rounded-full",

                participantCount > 0
                  ? "bg-emerald-500"
                  : "bg-zinc-400",
              )}
            />

            <Users
              aria-hidden="true"
              className="size-3.5"
            />

            <span>{participantCount}</span>

            <span className="hidden sm:inline">
              online
            </span>
          </div>
        </Tooltip>
      </div>

      {/* ====================================
          Status and Actions Row
      ==================================== */}

      <div
        className="
          flex min-h-11 flex-wrap
          items-center justify-between
          gap-x-3 gap-y-2
          border-t border-zinc-200/70
          px-3 py-1.5
          dark:border-zinc-800
          sm:px-4
        "
      >
        {/* Collaboration Status */}

        <div
          className="
            flex min-w-0 flex-wrap
            items-center gap-x-3 gap-y-2
          "
        >
          <ConnectionIndicator
            status={connectionStatus}
          />

          <SyncIndicator
            status={syncStatus}
          />

          <SaveIndicator
            status={saveStatus}
            isSaving={saving}
            hasPendingUpdates={
              hasPendingUpdates
            }
          />
        </div>

        {/* Editor Actions */}

        <div
          role="group"
          aria-label="Editor actions"
          className="
            ml-auto flex flex-wrap
            items-center gap-0.5
          "
        >
          {/* Save */}

          <Tooltip
            content={
              saving
                ? "Saving document..."
                : hasPendingUpdates
                  ? "Waiting for changes to synchronize"
                  : saveDisabled
                    ? "Save unavailable"
                    : "Save document"
            }
            side="bottom"
          >
            <IconButton
              label="Save document"
              size="icon-sm"
              variant="ghost"
              disabled={saveDisabled}
              onClick={onSave}
              icon={
                saving ? (
                  <Loader2
                    className="
                      size-4 animate-spin
                      motion-reduce:animate-none
                    "
                  />
                ) : (
                  <Save className="size-4" />
                )
              }
            />
          </Tooltip>

          {/* Download */}

          <Tooltip
            content={
              isDownloading
                ? "Downloading..."
                : downloadDisabled
                  ? "Download unavailable"
                  : "Download source code"
            }
            side="bottom"
          >
            <IconButton
              label="Download source code"
              size="icon-sm"
              variant="ghost"
              disabled={downloadDisabled}
              onClick={onDownload}
              icon={
                isDownloading ? (
                  <Loader2
                    className="
                      size-4 animate-spin
                      motion-reduce:animate-none
                    "
                  />
                ) : (
                  <Download className="size-4" />
                )
              }
            />
          </Tooltip>

          {/* Snapshots */}

          <Tooltip
            content="Document snapshots"
            side="bottom"
          >
            <IconButton
              label="View document snapshots"
              size="icon-sm"
              variant="ghost"
              disabled={snapshotsDisabled}
              onClick={onViewSnapshots}
              icon={
                <History className="size-4" />
              }
            />
          </Tooltip>

          <ToolbarSeparator />

          {/* Resynchronize */}

          <Tooltip
            content={
              syncing
                ? "Synchronizing document..."
                : "Resynchronize document"
            }
            side="bottom"
          >
            <IconButton
              label="Resynchronize document"
              size="icon-sm"
              variant="ghost"
              disabled={resynchronizeDisabled}
              onClick={onResynchronize}
              icon={
                <RefreshCw
                  className={cn(
                    "size-4",

                    syncing &&
                      "animate-spin motion-reduce:animate-none",
                  )}
                />
              }
            />
          </Tooltip>

          {/* Editor Settings */}

          <DropdownMenu
            items={settingsItems}
            triggerLabel="Editor settings"
            align="end"
            side="bottom"
            minWidth={240}
            disabled={settingsDisabled}
            showChevron={false}
            triggerClassName="
              inline-flex size-8
              items-center justify-center
              rounded-lg
              text-zinc-600
              transition-colors
              hover:bg-zinc-200/70
              hover:text-zinc-900
              dark:text-zinc-400
              dark:hover:bg-zinc-800
              dark:hover:text-zinc-100
              disabled:cursor-not-allowed
              disabled:opacity-50
            "
            trigger={
              <Settings2
                aria-hidden="true"
                className="size-4"
              />
            }
          />

          {/* Fullscreen */}

          <Tooltip
            content={
              isFullscreen
                ? "Exit fullscreen"
                : "Enter fullscreen"
            }
            side="bottom"
          >
            <IconButton
              label={
                isFullscreen
                  ? "Exit fullscreen"
                  : "Enter fullscreen"
              }
              size="icon-sm"
              variant="ghost"
              disabled={fullscreenDisabled}
              onClick={onFullscreenToggle}
              icon={
                isFullscreen ? (
                  <Minimize className="size-4" />
                ) : (
                  <Maximize className="size-4" />
                )
              }
            />
          </Tooltip>
        </div>
      </div>
    </div>
  );
}

/* ==========================================
   Default Export
========================================== */

export default EditorToolbar;
