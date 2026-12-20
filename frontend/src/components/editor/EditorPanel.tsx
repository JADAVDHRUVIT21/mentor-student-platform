import { useEffect, useState } from "react";
import {
  AlertCircle,
  Loader2,
} from "lucide-react";

import CollaborativeEditor from "./CollaborativeEditor";
import EditorStatusBar from "./EditorStatusBar";
import EditorToolbar from "./EditorToolbar";
import SnapshotHistoryDialog from "./SnapshotHistoryDialog";
import SnapshotPreviewDialog from "./SnapshotPreviewDialog";

import {
  useCollaborativeEditor,
} from "../../hooks/useCollaborativeEditor";
import type {
  SessionWorkspaceData,
} from "../../hooks/useSessionWorkspace";
import type {
  CodeSnapshotResponse,
} from "../../types/collaboration";
import {
  DEFAULT_EDITOR_PREFERENCES,
} from "../../types/editor";
import type {
  EditorPreferences,
  EditorToolbarConnectionStatus,
  EditorToolbarSaveStatus,
  EditorToolbarSyncStatus,
} from "../../types/editor";
import {
  selectResolvedTheme,
  useThemeStore,
} from "../../stores/themeStore";
import { WEBSOCKET_CONFIG } from "../../config/websocket";
import { cn } from "../../utils/cn";
import { Button } from "../ui/Button";

interface EditorPanelProps {
  workspace: SessionWorkspaceData;
}

function getConnectionStatus(
  status: SessionWorkspaceData["connectionStatus"],
): EditorToolbarConnectionStatus {
  if (status === "connected") return "connected";
  if (status === "reconnecting") return "reconnecting";
  if (status === "connecting" || status === "authenticating") {
    return "connecting";
  }
  if (status === "error") return "error";
  return "disconnected";
}

function getSyncStatus(
  status: ReturnType<typeof useCollaborativeEditor>["syncStatus"],
): EditorToolbarSyncStatus {
  return status === "failed" ? "error" : status;
}

function getSaveStatus(
  status: ReturnType<typeof useCollaborativeEditor>["saveStatus"],
): EditorToolbarSaveStatus {
  return status === "failed" ? "error" : status;
}

export function EditorPanel({ workspace }: EditorPanelProps) {
  const resolvedTheme = useThemeStore(selectResolvedTheme);
  const [preferences, setPreferences] = useState<EditorPreferences>({
    ...DEFAULT_EDITOR_PREFERENCES,
  });
  const [historyOpen, setHistoryOpen] = useState(false);
  const [previewSnapshot, setPreviewSnapshot] =
    useState<CodeSnapshotResponse | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  const editor = useCollaborativeEditor({
    sessionId: workspace.sessionId ?? "",
    userId: workspace.userId,
    socket: workspace.socket,
    socketStatus: workspace.connectionStatus,
    enabled: workspace.isLive && workspace.isJoined && workspace.isConnected,
    canEdit: workspace.canEditCode,
  });

  const connectionStatus = getConnectionStatus(
    workspace.connectionStatus,
  );
  const syncStatus = getSyncStatus(editor.syncStatus);
  const saveStatus = getSaveStatus(editor.saveStatus);
  const document = editor.document;
  const canViewSnapshots =
    editor.permissions.can_view === true &&
    editor.permissions.can_view_snapshots === true;
  const canCreateSnapshot =
    editor.permissions.can_save === true &&
    editor.isEditable &&
    editor.isReady &&
    syncStatus === "synced" &&
    !editor.hasPendingUpdates &&
    !editor.isSaving;

  useEffect(() => {
    if (!fullscreen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [fullscreen]);

  function updatePreferences(
    update: Partial<EditorPreferences>,
  ): void {
    setPreferences((current) => ({ ...current, ...update }));
  }

  if (!WEBSOCKET_CONFIG.FEATURES.COLLABORATION) {
    return (
      <section
        aria-label="Collaborative editor"
        className="rounded-3xl border border-border bg-surface p-5"
      >
        <p role="status" className="text-sm text-muted-foreground">
          Collaborative editing is disabled by the application configuration.
        </p>
      </section>
    );
  }

  if (editor.error && !document) {
    return (
      <section
        aria-label="Collaborative editor"
        className="rounded-3xl border border-border bg-surface p-5"
      >
        <div role="alert" className="flex items-start gap-3 text-danger">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <p className="min-w-0 flex-1 break-words text-sm">{editor.error}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={editor.reloadDocument}
          >
            Try again
          </Button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Collaborative editor"
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-3xl",
        "border border-border bg-surface shadow-soft",
        fullscreen && "fixed inset-0 z-50 h-dvh rounded-none",
      )}
    >
      <header className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="truncate font-semibold">Collaborative editor</h2>
          <p className="text-xs text-muted-foreground">
            {document?.file_name ?? "Preparing shared document"}
          </p>
        </div>
        {!document && (
          <span role="status" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            Loading document
          </span>
        )}
      </header>

      {editor.error && (
        <div role="alert" className="flex items-start gap-3 border-b border-danger/20 bg-danger-soft px-4 py-3 text-danger">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <p className="min-w-0 flex-1 break-words text-sm">{editor.error}</p>
          <button type="button" onClick={editor.clearError} className="shrink-0 text-xs font-semibold underline">
            Dismiss
          </button>
        </div>
      )}

      {document && (
        <>
          <EditorToolbar
            fileName={document.file_name}
            language={document.programming_language}
            preferences={preferences}
            connectionStatus={connectionStatus}
            syncStatus={syncStatus}
            saveStatus={saveStatus}
            onlineCount={editor.onlineCount}
            readOnly={editor.isReadOnly}
            isLoading={editor.isLoading}
            isSaving={editor.isSaving}
            isDownloading={editor.isDownloading}
            isFullscreen={fullscreen}
            hasPendingUpdates={editor.hasPendingUpdates}
            canSave={editor.permissions.can_save && editor.isEditable}
            canDownload={editor.permissions.can_download}
            canViewSnapshots={canViewSnapshots}
            onSave={() => { void editor.saveDocument(); }}
            onDownload={() => { void editor.downloadDocument(); }}
            onViewSnapshots={() => setHistoryOpen(true)}
            onResynchronize={editor.resynchronize}
            onFontSizeChange={(fontSize) => updatePreferences({ fontSize })}
            onWordWrapChange={(wordWrap) => updatePreferences({ wordWrap })}
            onMinimapChange={(showMinimap) => updatePreferences({ showMinimap })}
            onFullscreenToggle={() => setFullscreen((value) => !value)}
            onResetPreferences={() => setPreferences({ ...DEFAULT_EDITOR_PREFERENCES })}
          />

          <div className={cn("min-h-[min(60dvh,720px)] min-w-0 flex-1", fullscreen && "min-h-0")}>
            <CollaborativeEditor
              documentId={document.id}
              userId={workspace.userId}
              remoteCursors={editor.remoteCursors}
              revision={editor.revision}
              remoteCursorsEnabled={editor.isReady && editor.isConnected}
              hasPendingUpdates={editor.hasPendingUpdates}
              yText={editor.yText}
              applyEditorChanges={editor.applyEditorChanges}
              language={document.programming_language}
              fileName={document.file_name}
              theme={resolvedTheme}
              readOnly={editor.isReadOnly}
              isLoading={editor.isLoading}
              isSynchronizing={syncStatus === "syncing"}
              isReconnecting={workspace.connectionStatus === "reconnecting"}
              fontSize={preferences.fontSize}
              wordWrap={preferences.wordWrap}
              showMinimap={preferences.showMinimap}
              className="min-h-[min(60dvh,720px)]"
              onCursorChange={editor.updateCursor}
              onCursorClear={editor.clearCursor}
            />
          </div>

          <EditorStatusBar
            language={document.programming_language}
            statistics={editor.statistics}
            revision={editor.revision}
            sequence={editor.sequence}
            pendingCount={editor.pendingCount}
            syncStatus={syncStatus}
            syncProgress={editor.syncProgress}
            connectionStatus={connectionStatus}
            saveStatus={saveStatus}
            lastSavedAt={editor.lastSavedAt}
            readOnly={editor.isReadOnly}
            isLoading={editor.isLoading}
          />

          {canViewSnapshots && (
            <>
              <SnapshotHistoryDialog
                open={historyOpen}
                onClose={() => setHistoryOpen(false)}
                sessionId={workspace.sessionId ?? ""}
                documentId={document.id}
                fileName={document.file_name}
                canViewSnapshots={canViewSnapshots}
                canCreateSnapshot={canCreateSnapshot}
                isCreatingSnapshot={editor.isSaving}
                onCreateSnapshot={() => editor.saveDocument(true)}
                onPreview={setPreviewSnapshot}
              />
              <SnapshotPreviewDialog
                open={previewSnapshot !== null}
                onClose={() => setPreviewSnapshot(null)}
                sessionId={workspace.sessionId ?? ""}
                documentId={document.id}
                snapshotId={previewSnapshot?.id ?? null}
                fileName={document.file_name}
                language={document.programming_language}
                theme={resolvedTheme}
                canViewSnapshots={canViewSnapshots}
              />
            </>
          )}
        </>
      )}

    </section>
  );
}

export default EditorPanel;