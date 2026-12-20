import { useId, useLayoutEffect, useRef, useState } from "react";
import Editor from "@monaco-editor/react";
import { AlertCircle, Copy, FileCode2, Loader2, Lock, RefreshCw } from "lucide-react";

import { Dialog, DialogActions } from "../ui/Dialog";
import { Button } from "../ui/Button";
import { Badge } from "../ui/Badge";
import { useCodeSnapshot } from "../../hooks/useCodeSnapshot";
import {
  configureMonaco,
  registerMonacoThemes,
  DEFAULT_MONACO_OPTIONS,
  MONACO_THEMES,
} from "../../config/monaco";
import { EDITOR_LANGUAGE_CONFIG } from "../../types/collaboration";
import type { EditorLanguage } from "../../types/collaboration";

configureMonaco();

export interface SnapshotPreviewDialogProps {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  documentId: string;
  snapshotId: string | null;
  fileName: string;
  language: EditorLanguage;
  theme?: "light" | "dark";
  canViewSnapshots: boolean;
}

const PREVIEW_OPTIONS = {
  ...DEFAULT_MONACO_OPTIONS,
  readOnly: true,
  domReadOnly: true,
  ariaLabel: "Read-only snapshot source code",
  minimap: { enabled: false },
  contextmenu: false,
  quickSuggestions: false,
  suggestOnTriggerCharacters: false,
  parameterHints: { enabled: false },
  renderValidationDecorations: "off" as const,
  links: false,
  dragAndDrop: false,
  scrollBeyondLastLine: false,
  wordWrap: "on" as const,
};

function PreviewLoading() {
  return (
    <div role="status" className="flex min-h-40 items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" />
      Loading snapshot…
    </div>
  );
}

export function SnapshotPreviewDialog({
  open,
  onClose,
  sessionId,
  documentId,
  snapshotId,
  fileName,
  language,
  theme = "light",
  canViewSnapshots,
}: SnapshotPreviewDialogProps) {
  const instanceId = useId();
  const preview = useCodeSnapshot({
    sessionId,
    documentId,
    snapshotId,
    enabled: open,
    canViewSnapshots,
  });

  const canLoad = open && canViewSnapshots === true &&
    Boolean(sessionId && documentId && snapshotId) && preview.canLoad;
  const snapshot = canLoad && preview.isReady && !preview.isLoading && !preview.error &&
    preview.snapshot?.id === snapshotId && preview.snapshot?.document_id === documentId
    ? preview.snapshot
    : null;
  const [copyStatus, setCopyStatus] = useState<"idle" | "copying" | "copied" | "error">("idle");
  const copyGeneration = useRef(0);
  const copying = useRef(false);
  const canCopy = snapshot !== null;
  const copyAccessRef = useRef({ canCopy, snapshot });

  useLayoutEffect(() => {
    copyAccessRef.current = { canCopy, snapshot };
    copyGeneration.current += 1;
    copying.current = false;
    setCopyStatus("idle");
    return () => {
      copyAccessRef.current = { canCopy: false, snapshot: null };
      copyGeneration.current += 1;
    };
  }, [open, canViewSnapshots, sessionId, documentId, snapshotId, snapshot, canCopy]);

  async function copyCode(): Promise<void> {
    if (!canCopy || copying.current || !snapshot ||
        !copyAccessRef.current.canCopy || copyAccessRef.current.snapshot !== snapshot) return;
    const generation = copyGeneration.current;
    copying.current = true;
    setCopyStatus("copying");
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable.");
      }
      await navigator.clipboard.writeText(snapshot.content);
      if (generation === copyGeneration.current) setCopyStatus("copied");
    } catch {
      if (generation === copyGeneration.current) setCopyStatus("error");
    } finally {
      if (generation === copyGeneration.current) copying.current = false;
    }
  }

  const languageConfig = EDITOR_LANGUAGE_CONFIG[language];
  const modelPath = `snapshot-preview://history/${encodeURIComponent(instanceId)}/${encodeURIComponent(sessionId)}/${encodeURIComponent(documentId)}/${encodeURIComponent(snapshotId ?? "none")}/${encodeURIComponent(fileName)}`;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Snapshot preview"
      description="View a historical version of your source code."
      size="2xl"
      footer={
        <DialogActions>
          <Button variant="outline" leftIcon={<Copy />} disabled={!canCopy || copyStatus === "copying"}
            onClick={() => { void copyCode(); }}>
            {copyStatus === "copying" ? "Copying…" : "Copy code"}
          </Button>
          <Button variant="secondary" onClick={onClose}>Close</Button>
        </DialogActions>
      }
    >
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex min-w-0 flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface-secondary/50 p-4">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <FileCode2 aria-hidden="true" className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="break-all text-sm font-semibold text-foreground">{fileName}</p>
            {snapshot && (
              <p className="text-xs text-muted-foreground">
                Revision {snapshot.revision} · Version {snapshot.version}
              </p>
            )}
          </div>
          {snapshot && <Badge variant="secondary">{snapshot.snapshot_type}</Badge>}
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Lock aria-hidden="true" className="size-4 shrink-0" />
          Read-only historical version
        </div>
        {!canLoad ? (
          <p role="status" className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
            {canViewSnapshots ? "Snapshot preview is unavailable." : "You do not have permission to view snapshots."}
          </p>
        ) : preview.isLoading ? (
          <PreviewLoading />
        ) : preview.error ? (
          <div className="space-y-3 rounded-xl border border-danger/20 bg-danger-soft p-4">
            <p role="alert" className="flex items-start gap-2 break-words text-sm text-danger">
              <AlertCircle aria-hidden="true" className="size-5 shrink-0" />
              <span className="min-w-0">{preview.error}</span>
            </p>
            <Button variant="outline" size="sm" leftIcon={<RefreshCw />} onClick={preview.refresh}>Retry</Button>
          </div>
        ) : canCopy && snapshot ? (
          <>
            {copyStatus === "copied" && <p role="status" className="text-sm text-success">Source code copied.</p>}
            {copyStatus === "error" && <p role="alert" className="text-sm text-danger">Unable to copy source code. Select and copy the code manually.</p>}
            <div className="h-[clamp(220px,48dvh,560px)] min-w-0 overflow-hidden rounded-xl border border-border">
              <Editor
                key={modelPath}
                path={modelPath}
                height="100%"
                width="100%"
                language={languageConfig.monacoLanguage}
                value={snapshot.content}
                theme={theme === "dark" ? MONACO_THEMES.DARK : MONACO_THEMES.LIGHT}
                options={PREVIEW_OPTIONS}
                beforeMount={() => registerMonacoThemes()}
                loading={<PreviewLoading />}
                keepCurrentModel={false}
                saveViewState={false}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums text-muted-foreground">
              <span>{languageConfig.label} · UTF-8</span>
              <span>{snapshot.line_count} lines · {snapshot.character_count} characters</span>
            </div>
          </>
        ) : (
          <p role="status" className="text-sm text-muted-foreground">Snapshot source code is unavailable.</p>
        )}
      </div>
    </Dialog>
  );
}

export default SnapshotPreviewDialog;