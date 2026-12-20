import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SnapshotHistoryDialog } from "./SnapshotHistoryDialog";
import type { SnapshotHistoryDialogProps } from "./SnapshotHistoryDialog";
import { useCodeSnapshots } from "../../hooks/useCodeSnapshots";
import type { CodeSnapshotResponse } from "../../types/collaboration";

vi.mock("../../hooks/useCodeSnapshots");
// Isolate the history UI from native dialog behavior in jsdom.
vi.mock("../ui/Dialog", () => ({
  Dialog: ({ open, title, children, footer }: import("../ui/Dialog").DialogProps) =>
    open ? <div role="dialog" aria-label={title}>{children}{footer}</div> : null,
  DialogActions: ({ children }: import("../ui/Dialog").DialogActionsProps) => <div>{children}</div>,
}));

const snapshot: CodeSnapshotResponse = {
  id: "snapshot-1", document_id: "document-1", snapshot_type: "manual",
  version: 1, revision: 12, sequence: 20, update_format: "yjs-v1",
  checksum: "checksum", created_at: "2026-12-19T10:00:00Z",
  character_count: 120, line_count: 10, content_size_bytes: 120,
  crdt_state_size_bytes: 200, state_vector_size_bytes: 20,
};

function history(overrides: Partial<ReturnType<typeof useCodeSnapshots>> = {}): ReturnType<typeof useCodeSnapshots> {
  return {
    snapshots: [snapshot], total: 1, page: 1, pageSize: 20, totalPages: 1,
    snapshotType: null, isLoading: false, error: null, canLoad: true,
    hasPreviousPage: false, hasNextPage: false,
    setPage: vi.fn(), setSnapshotType: vi.fn(), refresh: vi.fn(), ...overrides,
  };
}

function setup(overrides: Partial<SnapshotHistoryDialogProps> = {}, state = history()) {
  vi.mocked(useCodeSnapshots).mockReturnValue(state);
  const props: SnapshotHistoryDialogProps = {
    open: true, onClose: vi.fn(), sessionId: "session-1", documentId: "document-1",
    fileName: "main.py", canViewSnapshots: true, canCreateSnapshot: true,
    onPreview: vi.fn(), onCreateSnapshot: vi.fn(async () => true), ...overrides,
  };
  return { ...render(<SnapshotHistoryDialog {...props} />), props, state };
}

function button(name: string) { return screen.getByRole("button", { name }); }

describe("SnapshotHistoryDialog", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders document metadata and snapshot details", () => {
    setup();
    expect(screen.getByRole("dialog", { name: "Snapshot history" })).toBeInTheDocument();
    expect(screen.getByText("main.py")).toBeInTheDocument();
    expect(screen.getByText("Revision 12")).toBeInTheDocument();
    expect(screen.getByText(/Version 1.*Sequence 20.*10 lines.*120 characters.*120 B/)).toBeInTheDocument();
    expect(screen.getByText("Showing 1–1 of 1 snapshots")).toBeInTheDocument();
  });

  it("passes the correct scope to the hook", () => {
    setup();
    expect(useCodeSnapshots).toHaveBeenCalledWith({ sessionId: "session-1", documentId: "document-1", enabled: true, canViewSnapshots: true });
  });

  it("hides the closed dialog", () => {
    setup({ open: false }, history({ canLoad: false }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("closes through the footer", () => {
    const { props } = setup();
    fireEvent.click(button("Close"));
    expect(props.onClose).toHaveBeenCalledOnce();
  });

  it("hides history without view permission", () => {
    setup({ canViewSnapshots: false }, history({ canLoad: false }));
    expect(screen.getByText("You do not have permission to view snapshots.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create snapshot" })).not.toBeInTheDocument();
    expect(screen.queryByText("Revision 12")).not.toBeInTheDocument();
  });

  it("shows unavailable document history", () => {
    setup({ documentId: "" }, history({ canLoad: false }));
    expect(screen.getByText("Document history is currently unavailable.")).toBeInTheDocument();
  });

  it("shows loading and disables refresh", () => {
    setup({}, history({ isLoading: true, snapshots: [] }));
    expect(screen.getByText(/Loading snapshots/)).toBeInTheDocument();
    expect(button("Refresh")).toBeDisabled();
  });

  it("shows an empty history", () => {
    setup({}, history({ snapshots: [], total: 0, totalPages: 0 }));
    expect(screen.getByText("No snapshots yet")).toBeInTheDocument();
  });

  it("shows an error and retries", () => {
    const { state } = setup({}, history({ error: "Network error", snapshots: [] }));
    expect(screen.getByRole("alert")).toHaveTextContent("Network error");
    fireEvent.click(button("Retry"));
    expect(state.refresh).toHaveBeenCalledOnce();
  });

  it.each(["initial", "automatic", "manual", "recovery", "final"])("filters by %s", (type) => {
    const { state } = setup();
    fireEvent.change(screen.getByLabelText("Snapshot type"), { target: { value: type } });
    expect(state.setSnapshotType).toHaveBeenCalledWith(type);
  });

  it("clears a filter using the select", () => {
    const { state } = setup({}, history({ snapshotType: "manual" }));
    fireEvent.change(screen.getByLabelText("Snapshot type"), { target: { value: "" } });
    expect(state.setSnapshotType).toHaveBeenCalledWith(null);
  });

  it("clears a filter from the empty state", () => {
    const { state } = setup({}, history({ snapshotType: "manual", snapshots: [], total: 0 }));
    expect(screen.getByText("No matching snapshots")).toBeInTheDocument();
    fireEvent.click(button("Clear filter"));
    expect(state.setSnapshotType).toHaveBeenCalledWith(null);
  });

  it("navigates both pagination directions", () => {
    const { state } = setup({}, history({ page: 2, total: 45, totalPages: 3, hasPreviousPage: true, hasNextPage: true }));
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
    expect(screen.getByText("Showing 21–21 of 45 snapshots")).toBeInTheDocument();
    fireEvent.click(button("Previous"));
    fireEvent.click(button("Next"));
    expect(state.setPage).toHaveBeenNthCalledWith(1, 1);
    expect(state.setPage).toHaveBeenNthCalledWith(2, 3);
  });

  it("disables previous on the first page", () => {
    setup({}, history({ totalPages: 2, hasNextPage: true }));
    expect(button("Previous")).toBeDisabled();
    expect(button("Next")).toBeEnabled();
  });

  it("disables next on the last page", () => {
    setup({}, history({ page: 2, totalPages: 2, hasPreviousPage: true }));
    expect(button("Next")).toBeDisabled();
  });

  it("previews the selected snapshot", () => {
    const { props } = setup();
    fireEvent.click(button("Preview revision 12"));
    expect(props.onPreview).toHaveBeenCalledWith(snapshot);
  });

  it("rejects a preview from another document", () => {
    const { props } = setup({}, history({ snapshots: [{ ...snapshot, document_id: "other" }] }));
    expect(screen.queryByRole("button", { name: "Preview revision 12" })).not.toBeInTheDocument();
    expect(screen.queryByText("Revision 12")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Snapshot history does not match this document.");
    expect(props.onPreview).not.toHaveBeenCalled();
  });

  it("refreshes history", () => {
    const { state } = setup();
    fireEvent.click(button("Refresh"));
    expect(state.refresh).toHaveBeenCalledOnce();
  });

  it("disables creation without permission", () => {
    const { props } = setup({ canCreateSnapshot: false });
    expect(button("Create snapshot")).toBeDisabled();
    fireEvent.click(button("Create snapshot"));
    expect(props.onCreateSnapshot).not.toHaveBeenCalled();
  });

  it("disables creation without a callback", () => {
    setup({ onCreateSnapshot: undefined });
    expect(button("Create snapshot")).toBeDisabled();
  });

  it("disables controls during an external save", () => {
    setup({ isCreatingSnapshot: true });
    expect(button("Creating snapshot...")).toBeDisabled();
    expect(button("Refresh")).toBeDisabled();
  });

  it("creates a snapshot and refreshes on success", async () => {
    const { props, state } = setup();
    fireEvent.click(button("Create snapshot"));
    await screen.findByText("Snapshot saved. Refreshing history.");
    expect(props.onCreateSnapshot).toHaveBeenCalledOnce();
    expect(state.refresh).toHaveBeenCalledOnce();
  });

  it("handles an unsuccessful save", async () => {
    const { state } = setup({ onCreateSnapshot: vi.fn(async () => false) });
    fireEvent.click(button("Create snapshot"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to create snapshot.");
    expect(state.refresh).not.toHaveBeenCalled();
  });

  it("handles a rejected save", async () => {
    const { state } = setup({ onCreateSnapshot: vi.fn(async () => { throw new Error("Save failed"); }) });
    fireEvent.click(button("Create snapshot"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Save failed");
    expect(state.refresh).not.toHaveBeenCalled();
  });

  it("prevents duplicate creation while a save is pending", async () => {
    let resolve!: (value: boolean) => void;
    const create = vi.fn(() => new Promise<boolean>((done) => { resolve = done; }));
    setup({ onCreateSnapshot: create });
    fireEvent.click(button("Create snapshot"));
    const pending = button("Creating snapshot...");
    expect(pending).toBeDisabled();
    fireEvent.click(pending);
    expect(create).toHaveBeenCalledOnce();
    await act(async () => { resolve(true); });
    expect(button("Create snapshot")).toBeEnabled();
  });

  it("ignores a stale creation result after switching documents", async () => {
    let resolve!: (value: boolean) => void;
    const { props, state, rerender } = setup({ onCreateSnapshot: () => new Promise<boolean>((done) => { resolve = done; }) });
    fireEvent.click(button("Create snapshot"));
    rerender(<SnapshotHistoryDialog {...props} documentId="document-2" />);
    await act(async () => { resolve(true); });
    await waitFor(() => expect(button("Create snapshot")).toBeEnabled());
    expect(screen.queryByText("Snapshot saved. Refreshing history.")).not.toBeInTheDocument();
    expect(state.refresh).not.toHaveBeenCalled();
  });
  it("hides cached history immediately on revocation even when the hook still permits loading", () => {
    const { props, rerender, state } = setup();
    rerender(<SnapshotHistoryDialog {...props} canViewSnapshots={false} />);
    expect(screen.getByText("You do not have permission to view snapshots.")).toBeInTheDocument();
    expect(screen.queryByText("Revision 12")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Create snapshot" })).not.toBeInTheDocument();
    expect(state.refresh).not.toHaveBeenCalled();
  });

  it("ignores creation completion after snapshot view access is revoked", async () => {
    let resolve!: (value: boolean) => void;
    const { props, state, rerender } = setup({
      onCreateSnapshot: () => new Promise<boolean>((done) => { resolve = done; }),
    });
    fireEvent.click(button("Create snapshot"));
    rerender(<SnapshotHistoryDialog {...props} canViewSnapshots={false} />);
    await act(async () => { resolve(true); });
    expect(screen.queryByText("Snapshot saved. Refreshing history.")).not.toBeInTheDocument();
    expect(state.refresh).not.toHaveBeenCalled();
  });
  it("ignores creation completion after creation permission is revoked", async () => {
    let resolve!: (value: boolean) => void;
    const { props, state, rerender } = setup({
      onCreateSnapshot: () => new Promise<boolean>((done) => { resolve = done; }),
    });
    fireEvent.click(button("Create snapshot"));
    rerender(<SnapshotHistoryDialog {...props} canCreateSnapshot={false} />);
    await act(async () => { resolve(true); });
    expect(button("Create snapshot")).toBeDisabled();
    expect(screen.queryByText("Snapshot saved. Refreshing history.")).not.toBeInTheDocument();
    expect(state.refresh).not.toHaveBeenCalled();
  });
});