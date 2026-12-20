import { useLayoutEffect, useRef, useState } from "react";
import { History, FileCode2, Eye, RefreshCw, AlertCircle, Loader2, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { Dialog, DialogActions } from "../ui/Dialog";
import { Button } from "../ui/Button";
import { Select } from "../ui/Select";
import { Badge } from "../ui/Badge";
import type { BadgeVariant } from "../ui/Badge";
import { useCodeSnapshots } from "../../hooks/useCodeSnapshots";
import type { CodeSnapshotResponse, DocumentSnapshotType } from "../../types/collaboration";

export interface SnapshotHistoryDialogProps {
  open: boolean;
  onClose: () => void;
  sessionId: string;
  documentId: string;
  fileName: string;
  canViewSnapshots: boolean;
  canCreateSnapshot?: boolean;
  isCreatingSnapshot?: boolean;
  onCreateSnapshot?: () => Promise<boolean>;
  onPreview: (snapshot: CodeSnapshotResponse) => void;
}

const SNAPSHOT_STYLES: Record<DocumentSnapshotType, { label: string; variant: BadgeVariant }> = {
  initial: { label: "Initial", variant: "secondary" },
  automatic: { label: "Automatic", variant: "primary" },
  manual: { label: "Manual", variant: "info" },
  recovery: { label: "Recovery", variant: "warning" },
  final: { label: "Final", variant: "success" },
};

const SNAPSHOT_FILTER_OPTIONS = [
  { value: "", label: "All snapshot types" },
  ...Object.entries(SNAPSHOT_STYLES).map(([value, style]) => ({ value, label: style.label })),
];

function isSnapshotType(value: string): value is DocumentSnapshotType {
  return Object.prototype.hasOwnProperty.call(SNAPSHOT_STYLES, value);
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : "Unknown date";
}

function formatSize(bytes: number): string {
  if (!Number.isSafeInteger(bytes) || bytes < 0) return "Unknown size";
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KiB`;
}

function SnapshotCard({ snapshot, onPreview }: {
  snapshot: CodeSnapshotResponse;
  onPreview: () => void;
}) {
  const style = SNAPSHOT_STYLES[snapshot.snapshot_type] ?? { label: "Unknown", variant: "secondary" as const };
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-surface p-4 transition-smooth sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <FileCode2 aria-hidden="true" className="size-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-foreground">Revision {snapshot.revision}</h3>
            <Badge variant={style.variant}>{style.label}</Badge>
          </div>
          <p className="text-xs text-muted-foreground">{formatDate(snapshot.created_at)}</p>
          <p className="break-words text-xs tabular-nums text-muted-foreground">
            Version {snapshot.version} · Sequence {snapshot.sequence} · {snapshot.line_count} lines · {snapshot.character_count} characters · {formatSize(snapshot.content_size_bytes)}
          </p>
        </div>
      </div>
      <Button variant="outline" size="sm" leftIcon={<Eye />} onClick={onPreview} aria-label={`Preview revision ${snapshot.revision}`} className="min-h-11 sm:min-h-9">
        Preview
      </Button>
    </li>
  );
}

export function SnapshotHistoryDialog({ open, onClose, sessionId, documentId, fileName, canViewSnapshots, onPreview, canCreateSnapshot = false, isCreatingSnapshot = false, onCreateSnapshot }: SnapshotHistoryDialogProps) {
  const history = useCodeSnapshots({ sessionId, documentId, enabled: open, canViewSnapshots });

  const canLoad = open && canViewSnapshots === true && Boolean(sessionId && documentId) && history.canLoad;
  const snapshots = canLoad ? history.snapshots.filter((snapshot) => snapshot.document_id === documentId) : [];
  const hasMismatchedSnapshots = canLoad && snapshots.length !== history.snapshots.length;

  const [creating, setCreating] = useState(false);
  const [creationError, setCreationError] = useState<string | null>(null);
  const [creationSuccess, setCreationSuccess] = useState(false);
  const pendingRef = useRef(false);
  const scopeRef = useRef(0);
  const refreshRef = useRef(history.refresh);

  useLayoutEffect(() => {
    refreshRef.current = history.refresh;
  }, [history.refresh]);

  useLayoutEffect(() => {
    scopeRef.current += 1;
    setCreationError(null);
    setCreationSuccess(false);
    pendingRef.current = false;
    setCreating(false);
    return () => { scopeRef.current += 1; };
  }, [open, sessionId, documentId, canViewSnapshots]);

  // The workspace may temporarily disable creation while its own save is running.
  // A denial outside that busy period invalidates an outstanding dialog result.
  useLayoutEffect(() => {
    if (!canCreateSnapshot && !isCreatingSnapshot) {
      scopeRef.current += 1;
      pendingRef.current = false;
      setCreating(false);
      setCreationError(null);
      setCreationSuccess(false);
    }
  }, [canCreateSnapshot, isCreatingSnapshot]);

  const busy = creating || isCreatingSnapshot;
  const creationDisabled = !canLoad || !canCreateSnapshot ||
    !onCreateSnapshot || busy;
  const actionRef = useRef({ canLoad, creationDisabled, sessionId, documentId });
  useLayoutEffect(() => {
    actionRef.current = { canLoad, creationDisabled, sessionId, documentId };
    return () => { actionRef.current = { canLoad: false, creationDisabled: true, sessionId, documentId }; };
  }, [canLoad, creationDisabled, sessionId, documentId]);

  async function createSnapshot(): Promise<void> {
    if (creationDisabled || actionRef.current.creationDisabled || pendingRef.current || !onCreateSnapshot ||
        actionRef.current.sessionId !== sessionId || actionRef.current.documentId !== documentId) return;
    const scope = scopeRef.current;
    pendingRef.current = true;
    setCreating(true);
    setCreationError(null);
    setCreationSuccess(false);
    try {
      const saved = await onCreateSnapshot();
      if (scope !== scopeRef.current || !actionRef.current.canLoad) return;
      if (!saved) {
        setCreationError("Unable to create snapshot. Check document synchronization and save permissions.");
        return;
      }
      setCreationSuccess(true);
      refreshRef.current();
    } catch (error) {
      if (scope === scopeRef.current) {
        setCreationError(error instanceof Error ? error.message : "Unable to create snapshot.");
      }
    } finally {
      if (scope === scopeRef.current) {
        pendingRef.current = false;
        setCreating(false);
      }
    }
  }

  const firstItem = snapshots.length > 0 ? (history.page - 1) * history.pageSize + 1 : 0;
  const lastItem = firstItem ? firstItem + snapshots.length - 1 : 0;

  return (
    <Dialog open={open} onClose={onClose} title="Snapshot history" description="Browse previously saved versions of your source code." size="lg"
      footer={<DialogActions><Button variant="secondary" onClick={onClose}>Close</Button></DialogActions>}>
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-surface-secondary/50 p-4">
          <History aria-hidden="true" className="size-6 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="break-all text-sm font-semibold text-foreground">{fileName}</p>
            <p className="text-xs text-muted-foreground">Historical versions are read-only.</p>
          </div>
        </div>
        {!canLoad ? (
          <p role="status" className="rounded-xl border border-border p-4 text-sm text-muted-foreground">
            {canViewSnapshots ? "Document history is currently unavailable." : "You do not have permission to view snapshots."}
          </p>
        ) : (
          <>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" leftIcon={<RefreshCw />}
              disabled={history.isLoading || busy} onClick={history.refresh}>
              Refresh
            </Button>
            <Button leftIcon={<Plus />} disabled={creationDisabled}
              isLoading={busy} loadingText="Creating snapshot..."
              onClick={() => { void createSnapshot(); }}>
              Create snapshot
            </Button>
          </div>
          {!canCreateSnapshot && (
            <p className="text-xs text-muted-foreground">
              Snapshot creation requires save permission and a synchronized document.
            </p>
          )}
          {creationError && <p role="alert" className="break-words text-sm text-danger">{creationError}</p>}
          {creationSuccess && <p role="status" className="text-sm text-success">Snapshot saved. Refreshing history.</p>}
          <Select
            label="Snapshot type"
            options={SNAPSHOT_FILTER_OPTIONS}
            value={history.snapshotType ?? ""}
            onChange={(event) => {
              const value = event.currentTarget.value;
              if (value === "" || isSnapshotType(value)) {
                history.setSnapshotType(value === "" ? null : value);
              }
            }}
          />
          <section aria-label="Saved snapshots" aria-busy={history.isLoading} className="flex min-w-0 flex-col gap-3">
            {history.isLoading ? (
              <div role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
                <Loader2 aria-hidden="true" className="size-5 animate-spin motion-reduce:animate-none" /> Loading snapshots…
              </div>
            ) : history.error ? (
              <div className="space-y-3 rounded-xl border border-danger/20 bg-danger-soft p-4">
                <p role="alert" className="flex items-start gap-2 break-words text-sm text-danger"><AlertCircle aria-hidden="true" className="size-5 shrink-0" /><span className="min-w-0">{history.error}</span></p>
                <Button variant="outline" size="sm" leftIcon={<RefreshCw />} onClick={history.refresh}>Retry</Button>
              </div>
            ) : hasMismatchedSnapshots ? (
              <p role="alert" className="text-sm text-danger">Snapshot history does not match this document. Refresh to try again.</p>
            ) : snapshots.length === 0 ? (
              <div role="status" className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-4 py-12 text-center">
                <History aria-hidden="true" className="size-8 text-muted-foreground" />
                <p className="font-medium text-foreground">{history.snapshotType ? "No matching snapshots" : "No snapshots yet"}</p>
                <p className="text-sm text-muted-foreground">{history.snapshotType ? "Try another snapshot type." : "Saved versions will appear here when available."}</p>
                {history.snapshotType && <Button variant="secondary" size="sm" onClick={() => history.setSnapshotType(null)}>Clear filter</Button>}
              </div>
            ) : (
              <>
                <p role="status" className="text-xs text-muted-foreground">Showing {firstItem}–{lastItem} of {history.total} snapshots</p>
                <ul className="flex min-w-0 flex-col gap-3">
                  {snapshots.map((snapshot) => (
                    <SnapshotCard key={snapshot.id} snapshot={snapshot} onPreview={() => {
                      if (actionRef.current.canLoad && actionRef.current.sessionId === sessionId &&
                          actionRef.current.documentId === documentId && snapshot.document_id === documentId) onPreview(snapshot);
                    }} />
                  ))}
                </ul>
              </>
            )}
          </section>
          {!hasMismatchedSnapshots && !history.isLoading && !history.error && history.totalPages > 1 && (
            <nav aria-label="Snapshot pagination" className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <Button variant="secondary" size="sm" leftIcon={<ChevronLeft />} disabled={!history.hasPreviousPage} onClick={() => history.setPage(history.page - 1)}>
                Previous
              </Button>
              <span role="status" className="text-xs tabular-nums text-muted-foreground">Page {history.page} of {history.totalPages}</span>
              <Button variant="secondary" size="sm" rightIcon={<ChevronRight />} disabled={!history.hasNextPage} onClick={() => history.setPage(history.page + 1)}>
                Next
              </Button>
            </nav>
          )}
          </>
        )}
      </div>
    </Dialog>
  );
}

export default SnapshotHistoryDialog;