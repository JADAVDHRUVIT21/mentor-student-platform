import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EditorProps } from "@monaco-editor/react";
import { useCodeSnapshot } from "../../hooks/useCodeSnapshot";
import type { CodeSnapshotDetailResponse } from "../../types/collaboration";
import { SnapshotPreviewDialog } from "./SnapshotPreviewDialog";
import type { SnapshotPreviewDialogProps } from "./SnapshotPreviewDialog";

vi.mock("../../hooks/useCodeSnapshot", () => ({ useCodeSnapshot: vi.fn() }));
vi.mock("../../config/monaco", () => ({
  configureMonaco: vi.fn(),
  registerMonacoThemes: vi.fn(),
  DEFAULT_MONACO_OPTIONS: {},
  MONACO_THEMES: { LIGHT: "mentor-student-light", DARK: "mentor-student-dark" },
}));
vi.mock("@monaco-editor/react", () => ({
  default: (props: EditorProps) => (
    <pre data-testid="snapshot-editor"
      data-path={props.path}
      data-language={props.language}
      data-theme={props.theme}
      data-options={JSON.stringify(props.options)}
      data-keep-model={String(props.keepCurrentModel)}
      data-save-view={String(props.saveViewState)}>
      {props.value}
    </pre>
  ),
}));

const mockHook = vi.mocked(useCodeSnapshot);
const writeText = vi.fn<(text: string) => Promise<void>>();
const refresh = vi.fn();
const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const DOCUMENT_ID = "22222222-2222-4222-8222-222222222222";
const SNAPSHOT_ID = "33333333-3333-4333-8333-333333333333";
const SECOND_ID = "44444444-4444-4444-8444-444444444444";
const CONTENT = 'print("Hello, world!")';

function snapshot(overrides: Partial<CodeSnapshotDetailResponse> = {}): CodeSnapshotDetailResponse {
  return {
    id: SNAPSHOT_ID, document_id: DOCUMENT_ID, snapshot_type: "manual",
    version: 1, revision: 10, sequence: 20, update_format: "yjs-v1",
    checksum: "a".repeat(64), created_by: null,
    created_at: "2026-12-19T10:00:00Z", character_count: CONTENT.length,
    line_count: 1, content_size_bytes: CONTENT.length,
    crdt_state_size_bytes: 128, state_vector_size_bytes: 16,
    content: CONTENT, ...overrides,
  };
}

function state(overrides: Partial<ReturnType<typeof useCodeSnapshot>> = {}): ReturnType<typeof useCodeSnapshot> {
  return { snapshot: snapshot(), content: CONTENT, isLoading: false,
    isReady: true, error: null, canLoad: true, refresh, ...overrides };
}

function props(overrides: Partial<SnapshotPreviewDialogProps> = {}): SnapshotPreviewDialogProps {
  return { open: true, onClose: vi.fn(), sessionId: SESSION_ID,
    documentId: DOCUMENT_ID, snapshotId: SNAPSHOT_ID, fileName: "main.py",
    language: "python", canViewSnapshots: true, ...overrides };
}

function editor() { return screen.getByTestId("snapshot-editor"); }
function copyButton() { return screen.getByRole("button", { name: "Copy code" }); }
function pendingCopy() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  writeText.mockReturnValueOnce(promise);
  return resolve;
}

let clipboardDescriptor: PropertyDescriptor | undefined;

beforeEach(() => {
  mockHook.mockReturnValue(state());
  writeText.mockReset();
  writeText.mockResolvedValue(undefined);
  clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  if (typeof HTMLDialogElement.prototype.showModal !== "function") {
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute("open", ""); },
    });
  }
  if (typeof HTMLDialogElement.prototype.close !== "function") {
    Object.defineProperty(HTMLDialogElement.prototype, "close", {
      configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute("open"); },
    });
  }
});

afterEach(() => {
  if (clipboardDescriptor) Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
  else Reflect.deleteProperty(navigator, "clipboard");
});

describe("SnapshotPreviewDialog", () => {
  it("renders metadata and historical source", () => {
    render(<SnapshotPreviewDialog {...props()} />);
    expect(screen.getByRole("dialog", { name: "Snapshot preview" })).toBeInTheDocument();
    expect(screen.getByText("main.py")).toBeInTheDocument();
    expect(screen.getByText("Revision 10 · Version 1")).toBeInTheDocument();
    expect(screen.getByText("manual")).toBeInTheDocument();
    expect(screen.getByText("Read-only historical version")).toBeInTheDocument();
    expect(screen.getByText("Python · UTF-8")).toBeInTheDocument();
    expect(screen.getByText(`1 lines · ${CONTENT.length} characters`)).toBeInTheDocument();
    expect(editor()).toHaveTextContent(CONTENT);
  });

  it("passes the correct hook arguments", () => {
    render(<SnapshotPreviewDialog {...props()} />);
    expect(mockHook).toHaveBeenLastCalledWith({ sessionId: SESSION_ID,
      documentId: DOCUMENT_ID, snapshotId: SNAPSHOT_ID, enabled: true, canViewSnapshots: true });
  });

  it("does not render a closed dialog", () => {
    render(<SnapshotPreviewDialog {...props({ open: false })} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockHook).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false }));
  });

  it.each(["Close", "Close dialog"])("calls onClose from %s", (name) => {
    const input = props();
    render(<SnapshotPreviewDialog {...input} />);
    fireEvent.click(screen.getByRole("button", { name }));
    expect(input.onClose).toHaveBeenCalledTimes(1);
  });

  it("configures a read-only independent editor", () => {
    render(<SnapshotPreviewDialog {...props()} />);
    expect(JSON.parse(editor().getAttribute("data-options") ?? "{}")).toMatchObject({
      readOnly: true, domReadOnly: true, quickSuggestions: false,
      suggestOnTriggerCharacters: false, renderValidationDecorations: "off",
      contextmenu: false, links: false, dragAndDrop: false,
      minimap: { enabled: false }, parameterHints: { enabled: false },
      ariaLabel: "Read-only snapshot source code",
    });
    expect(editor()).toHaveAttribute("data-keep-model", "false");
    expect(editor()).toHaveAttribute("data-save-view", "false");
    expect(editor().getAttribute("data-path")).toMatch(/^snapshot-preview:\/\/history\//);
    expect(editor().getAttribute("data-path")).toContain(SNAPSHOT_ID);
  });

  it("changes model identity when the snapshot changes", () => {
    const input = props();
    const { rerender } = render(<SnapshotPreviewDialog {...input} />);
    const oldPath = editor().getAttribute("data-path");
    mockHook.mockReturnValue(state({ snapshot: snapshot({ id: SECOND_ID }) }));
    rerender(<SnapshotPreviewDialog {...input} snapshotId={SECOND_ID} />);
    expect(editor().getAttribute("data-path")).not.toBe(oldPath);
    expect(editor().getAttribute("data-path")).toContain(SECOND_ID);
  });

  it.each(["python", "javascript"] as const)("supports %s", (language) => {
    render(<SnapshotPreviewDialog {...props({ language })} />);
    expect(editor()).toHaveAttribute("data-language", language);
  });

  it.each(["light", "dark"] as const)("supports %s theme", (theme) => {
    render(<SnapshotPreviewDialog {...props({ theme })} />);
    expect(editor()).toHaveAttribute("data-theme", `mentor-student-${theme}`);
  });

  it("shows loading and disables copying", () => {
    mockHook.mockReturnValue(state({ snapshot: null, content: "", isLoading: true, isReady: false }));
    render(<SnapshotPreviewDialog {...props()} />);
    expect(screen.getByText("Loading snapshot…")).toBeInTheDocument();
    expect(copyButton()).toBeDisabled();
    expect(screen.queryByTestId("snapshot-editor")).not.toBeInTheDocument();
  });

  it("shows denied permission", () => {
    mockHook.mockReturnValue(state({ snapshot: null, content: "", canLoad: false, isReady: false }));
    render(<SnapshotPreviewDialog {...props({ canViewSnapshots: false })} />);
    expect(screen.getByText("You do not have permission to view snapshots.")).toBeInTheDocument();
    expect(copyButton()).toBeDisabled();
    expect(screen.queryByTestId("snapshot-editor")).not.toBeInTheDocument();
  });

  it("shows unavailable preview", () => {
    mockHook.mockReturnValue(state({ snapshot: null, content: "", canLoad: false, isReady: false }));
    render(<SnapshotPreviewDialog {...props({ snapshotId: null })} />);
    expect(screen.getByText("Snapshot preview is unavailable.")).toBeInTheDocument();
    expect(copyButton()).toBeDisabled();
  });

  it("shows errors and supports retry", () => {
    mockHook.mockReturnValue(state({ snapshot: null, content: "", error: "Network error.", isReady: false }));
    render(<SnapshotPreviewDialog {...props()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Network error.");
    expect(copyButton()).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it.each([{ id: SECOND_ID }, { document_id: SECOND_ID }])("rejects mismatched identity %j", (overrides) => {
    mockHook.mockReturnValue(state({ snapshot: snapshot(overrides) }));
    render(<SnapshotPreviewDialog {...props()} />);
    expect(screen.getByText("Snapshot source code is unavailable.")).toBeInTheDocument();
    expect(copyButton()).toBeDisabled();
    expect(screen.queryByTestId("snapshot-editor")).not.toBeInTheDocument();
  });

  it("copies historical source", async () => {
    render(<SnapshotPreviewDialog {...props()} />);
    fireEvent.click(copyButton());
    expect(await screen.findByText("Source code copied.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(CONTENT);
    expect(copyButton()).toBeEnabled();
  });

  it("copies empty source", async () => {
    mockHook.mockReturnValue(state({ snapshot: snapshot({ content: "" }), content: "" }));
    render(<SnapshotPreviewDialog {...props()} />);
    fireEvent.click(copyButton());
    expect(await screen.findByText("Source code copied.")).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith("");
  });

  it("handles clipboard rejection", async () => {
    writeText.mockRejectedValueOnce(new Error("Denied"));
    render(<SnapshotPreviewDialog {...props()} />);
    fireEvent.click(copyButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to copy source code.");
    expect(copyButton()).toBeEnabled();
  });

  it("handles missing clipboard support", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    render(<SnapshotPreviewDialog {...props()} />);
    fireEvent.click(copyButton());
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to copy source code.");
  });

  it("prevents duplicate copies while pending", async () => {
    const resolve = pendingCopy();
    render(<SnapshotPreviewDialog {...props()} />);
    fireEvent.click(copyButton());
    const pending = screen.getByRole("button", { name: "Copying…" });
    expect(pending).toBeDisabled();
    fireEvent.click(pending);
    expect(writeText).toHaveBeenCalledTimes(1);
    await act(async () => { resolve(); });
    expect(screen.getByText("Source code copied.")).toBeInTheDocument();
  });

  it("ignores old clipboard completion after snapshot changes", async () => {
    const resolve = pendingCopy();
    const input = props();
    const { rerender } = render(<SnapshotPreviewDialog {...input} />);
    fireEvent.click(copyButton());
    mockHook.mockReturnValue(state({ snapshot: snapshot({ id: SECOND_ID }) }));
    rerender(<SnapshotPreviewDialog {...input} snapshotId={SECOND_ID} />);
    await act(async () => { resolve(); });
    expect(screen.queryByText("Source code copied.")).not.toBeInTheDocument();
    expect(copyButton()).toBeEnabled();
  });

  it("removes source and disables copying after permission revocation", () => {
    const input = props();
    const { rerender } = render(<SnapshotPreviewDialog {...input} />);
    mockHook.mockReturnValue(state({ snapshot: null, content: "", canLoad: false, isReady: false }));
    rerender(<SnapshotPreviewDialog {...input} canViewSnapshots={false} />);
    expect(screen.queryByTestId("snapshot-editor")).not.toBeInTheDocument();
    expect(copyButton()).toBeDisabled();
    fireEvent.click(copyButton());
    expect(writeText).not.toHaveBeenCalled();
  });
  it("hides cached code and metadata immediately on permission revocation", () => {
    const input = props();
    const { rerender } = render(<SnapshotPreviewDialog {...input} />);
    rerender(<SnapshotPreviewDialog {...input} canViewSnapshots={false} />);
    expect(screen.getByText("You do not have permission to view snapshots.")).toBeInTheDocument();
    expect(screen.queryByText("Revision 10 · Version 1")).not.toBeInTheDocument();
    expect(screen.queryByText("manual")).not.toBeInTheDocument();
    expect(screen.queryByTestId("snapshot-editor")).not.toBeInTheDocument();
    expect(copyButton()).toBeDisabled();
    fireEvent.click(copyButton());
    expect(writeText).not.toHaveBeenCalled();
  });

  it("does not expose stale metadata for another snapshot", () => {
    mockHook.mockReturnValue(state({ snapshot: snapshot({ id: SECOND_ID }) }));
    render(<SnapshotPreviewDialog {...props()} />);
    expect(screen.queryByText("Revision 10 · Version 1")).not.toBeInTheDocument();
    expect(screen.queryByText("manual")).not.toBeInTheDocument();
    expect(screen.queryByTestId("snapshot-editor")).not.toBeInTheDocument();
  });
});