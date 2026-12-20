import type { ReactNode } from "react";

import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  Lock,
  Wifi,
  WifiOff,
} from "lucide-react";

import {
  EDITOR_LANGUAGE_CONFIG,
} from "../../types/collaboration";

import {
  normalizeEditorCount,
  normalizeEditorProgress,
} from "../../types/editor";

import type {
  EditorStatusBarProps,
  EditorToolbarConnectionStatus,
  EditorToolbarSyncStatus,
  EditorToolbarSaveStatus,
} from "../../types/editor";

import { cn } from "../../utils/cn";

/* ==========================================
   Status Bar Item
========================================== */

interface StatusBarItemProps {
  children: ReactNode;
  title?: string;
  className?: string;
}

function StatusBarItem({
  children,
  title,
  className,
}: StatusBarItemProps) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1.5",
        "[overflow-wrap:anywhere] text-xs font-medium",
        "leading-5 tabular-nums",
        className,
      )}
    >
      {children}
    </span>
  );
}

/* ==========================================
   Status Bar Separator
========================================== */

function StatusBarSeparator() {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "hidden h-3 w-px shrink-0 @min-[640px]:block",
        "bg-zinc-300/70 dark:bg-zinc-700",
      )}
    />
  );
}

/* ==========================================
   Connection Status
========================================== */

function ConnectionStatus({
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

  const label =
    status === "connected"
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
        "inline-flex min-w-0 max-w-full items-center gap-1.5",
        "[overflow-wrap:anywhere] text-xs font-medium",

        connected
          ? "text-emerald-700 dark:text-emerald-400"
          : connecting
            ? "text-amber-700 dark:text-amber-400"
            : "text-zinc-600 dark:text-zinc-400",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "size-3.5 shrink-0",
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

function SynchronizationStatus({
  status,
  progress,
}: {
  status: EditorToolbarSyncStatus;
  progress: number;
}) {
  const normalizedProgress =
    normalizeEditorProgress(progress);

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

  const label =
    status === "synced"
      ? "Synced"
      : status === "syncing"
        ? `Syncing ${normalizedProgress}%`
        : status === "out_of_sync"
          ? "Out of sync"
          : status === "error"
            ? "Sync error"
            : "Not synced";

  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1">
      <span
        role="status"
        aria-label={`Synchronization: ${syncing ? "Syncing" : label}`}
        className={cn(
          "inline-flex min-w-0 max-w-full items-center gap-1.5",
          "[overflow-wrap:anywhere] text-xs font-medium",

          synced
            ? "text-emerald-700 dark:text-emerald-400"
            : syncing
              ? "text-blue-700 dark:text-blue-400"
              : failed
                ? "text-amber-700 dark:text-amber-400"
                : "text-zinc-600 dark:text-zinc-400",
        )}
      >
        <Icon
          aria-hidden="true"
          className={cn(
            "size-3.5 shrink-0",
            syncing &&
              "animate-spin motion-reduce:animate-none",
          )}
        />

        <span>{syncing ? "Syncing" : label}</span>
      </span>
      {syncing && (
        <span className="text-xs tabular-nums" aria-live="off">
          {normalizedProgress}%
        </span>
      )}
    </span>
  );
}

/* ==========================================
   Save Status
========================================== */

function SaveStatus({
  status,
  pendingCount,
  lastSavedAt,
}: {
  status: EditorToolbarSaveStatus;
  pendingCount: number;
  lastSavedAt?: string | null;
}) {
  const failed = status === "error";
  const saving = status === "saving";

  const unsaved =
    status === "unsaved" ||
    pendingCount > 0;

  const saved =
    status === "saved" &&
    !unsaved;

  const Icon = failed
    ? AlertCircle
    : saving
      ? Loader2
      : unsaved
        ? CloudOff
        : saved
          ? CheckCircle2
          : Cloud;

  const label = failed
    ? "Save failed"
    : saving
      ? "Saving"
      : unsaved
        ? "Unsaved changes"
        : saved
          ? "Saved"
          : "Not saved";

  const savedDate = lastSavedAt
    ? new Date(lastSavedAt)
    : null;

  const savedTime =
    savedDate &&
    Number.isFinite(savedDate.getTime())
      ? savedDate.toLocaleString()
      : null;

  return (
    <span
      role="status"
      aria-label={`Save status: ${label}`}
      title={
        savedTime
          ? `Last saved: ${savedTime}`
          : label
      }
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1.5",
        "[overflow-wrap:anywhere] text-xs font-medium",

        failed
          ? "text-red-700 dark:text-red-400"
          : saving
            ? "text-blue-700 dark:text-blue-400"
            : unsaved
              ? "text-amber-700 dark:text-amber-400"
              : saved
                ? "text-emerald-700 dark:text-emerald-400"
                : "text-zinc-600 dark:text-zinc-400",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "size-3.5 shrink-0",
          saving && !failed &&
            "animate-spin motion-reduce:animate-none",
        )}
      />

      <span>{label}</span>
    </span>
  );
}

/* ==========================================
   Format Document Size
========================================== */

function formatDocumentSize(
  bytes: number,
): string {
  const size = normalizeEditorCount(bytes);

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KiB`;
  }

  return `${(
    size /
    (1024 * 1024)
  ).toFixed(1)} MiB`;
}

/* ==========================================
   Editor Status Bar
========================================== */

export function EditorStatusBar({
  language,
  statistics,
  cursorPosition = null,
  selectionLength = 0,
  encoding = "UTF-8",
  lineEnding = "LF",
  revision,
  sequence,
  pendingCount,
  syncStatus,
  syncProgress = 0,
  connectionStatus,
  saveStatus,
  lastSavedAt = null,
  readOnly = true,
  isLoading = false,
  className,
}: EditorStatusBarProps) {
  /* ========================================
     Normalize Document Statistics
  ======================================== */

  const lines = normalizeEditorCount(
    statistics.lines,
  );

  const characters = normalizeEditorCount(
    statistics.characters,
  );

  const bytes = normalizeEditorCount(
    statistics.bytes,
  );

  const currentRevision =
    normalizeEditorCount(revision);

  const currentSequence =
    sequence === undefined
      ? null
      : normalizeEditorCount(sequence);

  const pendingUpdates =
    normalizeEditorCount(pendingCount);

  const selectedCharacters =
    normalizeEditorCount(selectionLength);

  /* ========================================
     Cursor Position
  ======================================== */

  const hasValidCursor =
    cursorPosition !== null &&
    Number.isSafeInteger(
      cursorPosition.line_number,
    ) &&
    Number.isSafeInteger(
      cursorPosition.column,
    ) &&
    cursorPosition.line_number >= 1 &&
    cursorPosition.column >= 1;

  const cursorLabel =
    hasValidCursor && cursorPosition
      ? `Ln ${cursorPosition.line_number}, Col ${cursorPosition.column}`
      : "Ln —, Col —";

  const languageLabel =
    EDITOR_LANGUAGE_CONFIG[language].label;

  /* ========================================
     Render Status Bar
  ======================================== */

  return (
    <div
      role="group"
      aria-label="Collaborative editor status bar"
      aria-busy={isLoading}
      data-read-only={readOnly}
      data-sync-status={syncStatus}
      data-connection-status={connectionStatus}
      data-save-status={saveStatus}
      className={cn(
        "@container relative z-10",
        "w-full min-w-0 shrink-0",
        "border-t border-zinc-200/80",
        "dark:border-zinc-800",
        "bg-zinc-50/95 dark:bg-zinc-900/95",
        "text-zinc-600 dark:text-zinc-400",
        "backdrop-blur-xl",
        className,
      )}
    >
      <div
        className={cn(
          "flex min-h-8 min-w-0 flex-wrap",
          "items-center justify-between",
          "gap-x-4 gap-y-1 px-2 py-1.5",
          "@min-[640px]:px-4",
        )}
      >
        {/* ==================================
            Collaboration Status
        ================================== */}

        <div
          role="group"
          aria-label="Collaboration status"
          className={cn(
            "flex w-full min-w-0 flex-wrap",
            "items-center gap-x-2 gap-y-1",
            "@min-[640px]:gap-x-3 @min-[1200px]:w-auto",
          )}
        >
          {isLoading ? (
            <span
              role="status"
              className={cn(
                "inline-flex items-center gap-1.5",
                "text-xs font-medium",
                "text-blue-700 dark:text-blue-400",
              )}
            >
              <Loader2
                aria-hidden="true"
                className={cn(
                  "size-3.5 animate-spin",
                  "motion-reduce:animate-none",
                )}
              />

              Loading editor
            </span>
          ) : (
            <>
              <ConnectionStatus
                status={connectionStatus}
              />

              <StatusBarSeparator />

              <SynchronizationStatus
                status={syncStatus}
                progress={syncProgress}
              />

              <StatusBarSeparator />

              <SaveStatus
                status={saveStatus}
                pendingCount={pendingUpdates}
                lastSavedAt={lastSavedAt}
              />
            </>
          )}

          {pendingUpdates > 0 && (
            <StatusBarItem
              title="Updates awaiting server acknowledgement"
              className={cn(
                "text-amber-700",
                "dark:text-amber-400",
              )}
            >
              {pendingUpdates} pending
            </StatusBarItem>
          )}

          <StatusBarItem
            title="Document revision"
          >
            Rev {currentRevision}
          </StatusBarItem>

          {currentSequence !== null && (
            <StatusBarItem
              title="Server update sequence"
              className={cn(
                "sr-only",
                "@min-[900px]:not-sr-only @min-[900px]:inline-flex",
              )}
            >
              Seq {currentSequence}
            </StatusBarItem>
          )}
        </div>

        {/* ==================================
            Document Information
        ================================== */}

        <div
          role="group"
          aria-label="Document information"
          className={cn(
            "flex w-full min-w-0 flex-wrap",
            "items-center gap-x-2 gap-y-1",
            "@min-[640px]:gap-x-3 @min-[1200px]:w-auto",
          )}
        >
          {readOnly && (
            <StatusBarItem
              title="Document is read only"
              className={cn(
                "text-amber-700",
                "dark:text-amber-400",
              )}
            >
              <Lock
                aria-hidden="true"
                className="size-3"
              />

              Read only
            </StatusBarItem>
          )}

          <StatusBarItem
            title="Current cursor position"
          >
            {cursorLabel}
          </StatusBarItem>

          {selectedCharacters > 0 && (
            <StatusBarItem
              title="Selected character count"
            >
              ({selectedCharacters} selected)
            </StatusBarItem>
          )}

          <StatusBarSeparator />

          <StatusBarItem
            title="Total document lines"
          >
            {lines} {lines === 1 ? "line" : "lines"}
          </StatusBarItem>

          <StatusBarItem
            title="Total document characters"
            className={cn(
              "sr-only",
              "@min-[640px]:not-sr-only @min-[640px]:inline-flex",
            )}
          >
            {characters} chars
          </StatusBarItem>

          <StatusBarItem
            title={`${bytes} bytes`}
            className={cn(
              "sr-only",
              "@min-[640px]:not-sr-only @min-[640px]:inline-flex",
            )}
          >
            {formatDocumentSize(bytes)}
          </StatusBarItem>

          <StatusBarSeparator />

          <StatusBarItem
            title="Document encoding"
            className="sr-only @min-[400px]:not-sr-only @min-[400px]:inline-flex"
          >
            {encoding}
          </StatusBarItem>

          <StatusBarItem
            title="Document line endings"
            className="sr-only @min-[400px]:not-sr-only @min-[400px]:inline-flex"
          >
            {lineEnding}
          </StatusBarItem>

          <StatusBarItem
            title="Programming language"
            className={cn(
              "text-zinc-700",
              "dark:text-zinc-300",
            )}
          >
            {languageLabel}
          </StatusBarItem>
        </div>
      </div>
    </div>
  );
}

export default EditorStatusBar;