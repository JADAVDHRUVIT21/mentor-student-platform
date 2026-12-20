import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { EditorStatusBar } from "./EditorStatusBar";
import { normalizeEditorCount, normalizeEditorProgress } from "../../types/editor";
import type { EditorStatusBarProps } from "../../types/editor";

function createProps(overrides: Partial<EditorStatusBarProps> = {}): EditorStatusBarProps {
  return {
    language: "python",
    statistics: { lines: 24, characters: 120, bytes: 128 },
    cursorPosition: { line_number: 8, column: 14 },
    revision: 12,
    sequence: 20,
    pendingCount: 0,
    connectionStatus: "connected",
    syncStatus: "synced",
    saveStatus: "saved",
    readOnly: false,
    ...overrides,
  };
}

function renderStatusBar(overrides: Partial<EditorStatusBarProps> = {}) {
  const props = createProps(overrides);
  return { ...render(<EditorStatusBar {...props} />), props };
}

function status(name: string): HTMLElement {
  return screen.getByRole("status", { name });
}

describe("EditorStatusBar rendering", () => {
  it("renders accessible groups", () => {
    renderStatusBar();
    const bar = screen.getByRole("group", { name: "Collaborative editor status bar" });
    expect(within(bar).getByRole("group", { name: "Collaboration status" })).toBeInTheDocument();
    expect(within(bar).getByRole("group", { name: "Document information" })).toBeInTheDocument();
  });

  it.each([ ["python", "Python"], ["javascript", "JavaScript"] ] as const)("renders %s", (language, label) => {
    renderStatusBar({ language });
    expect(screen.getByTitle("Programming language")).toHaveTextContent(label);
  });

  it("renders document metadata", () => {
    renderStatusBar();
    expect(screen.getByTitle("Document revision")).toHaveTextContent("Rev 12");
    expect(screen.getByTitle("Server update sequence")).toHaveTextContent("Seq 20");
    expect(screen.getByTitle("Document encoding")).toHaveTextContent("UTF-8");
    expect(screen.getByTitle("Document line endings")).toHaveTextContent("LF");
    expect(screen.getByTitle("Total document lines")).toHaveTextContent("24 lines");
    expect(screen.getByTitle("Total document characters")).toHaveTextContent("120 chars");
  });

  it("supports CRLF metadata", () => {
    renderStatusBar({ lineEnding: "CRLF" });
    expect(screen.getByTitle("Document line endings")).toHaveTextContent("CRLF");
  });

  it("omits an absent sequence", () => {
    const props = createProps();
    delete props.sequence;
    render(<EditorStatusBar {...props} />);
    expect(screen.queryByTitle("Server update sequence")).not.toBeInTheDocument();
  });

  it("renders loading state", () => {
    renderStatusBar({ isLoading: true });
    expect(screen.getByText("Loading editor")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Collaborative editor status bar" })).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("status", { name: "Connection: Connected" })).not.toBeInTheDocument();
  });

  it("supports custom classes", () => {
    renderStatusBar({ className: "custom-status-bar" });
    expect(screen.getByRole("group", { name: "Collaborative editor status bar" })).toHaveClass("custom-status-bar");
  });
});

describe("EditorStatusBar collaboration", () => {
  it.each([
    ["connected", "Connected"], ["connecting", "Connecting"],
    ["reconnecting", "Reconnecting"], ["disconnected", "Disconnected"], ["error", "Connection error"],
  ] as const)("renders connection %s", (connectionStatus, label) => {
    renderStatusBar({ connectionStatus });
    expect(status(`Connection: ${label}`)).toBeInTheDocument();
  });

  it.each([
    ["idle", "Not synced"], ["syncing", "Syncing"], ["synced", "Synced"],
    ["out_of_sync", "Out of sync"], ["error", "Sync error"],
  ] as const)("renders synchronization %s", (syncStatus, label) => {
    renderStatusBar({ syncStatus });
    expect(status(`Synchronization: ${label}`)).toBeInTheDocument();
  });

  it.each([[45.6, 46], [-10, 0], [120, 100], [Number.NaN, 0]])("normalizes displayed progress %s", (syncProgress, expected) => {
    renderStatusBar({ syncStatus: "syncing", syncProgress });
    expect(screen.getByText(`${expected}%`)).toHaveAttribute("aria-live", "off");
    expect(status("Synchronization: Syncing")).not.toHaveTextContent("%");
  });

  it.each([
    ["idle", "Not saved"], ["saving", "Saving"], ["saved", "Saved"],
    ["unsaved", "Unsaved changes"], ["error", "Save failed"],
  ] as const)("renders save status %s", (saveStatus, label) => {
    renderStatusBar({ saveStatus });
    expect(status(`Save status: ${label}`)).toBeInTheDocument();
  });

  it("shows pending updates and unsaved status", () => {
    renderStatusBar({ pendingCount: 3 });
    expect(screen.getByText("3 pending")).toBeInTheDocument();
    expect(status("Save status: Unsaved changes")).toBeInTheDocument();
  });

  it("prioritizes save errors", () => {
    renderStatusBar({ pendingCount: 3, saveStatus: "error" });
    expect(status("Save status: Save failed")).toBeInTheDocument();
  });

  it("prioritizes saving over pending updates", () => {
    renderStatusBar({ pendingCount: 3, saveStatus: "saving" });
    expect(status("Save status: Saving")).toBeInTheDocument();
  });

  it("shows a valid last saved timestamp", () => {
    const lastSavedAt = "2026-12-19T04:00:00Z";
    renderStatusBar({ lastSavedAt });
    expect(status("Save status: Saved")).toHaveAttribute("title", `Last saved: ${new Date(lastSavedAt).toLocaleString()}`);
  });

  it("handles invalid saved timestamps", () => {
    renderStatusBar({ lastSavedAt: "invalid" });
    expect(status("Save status: Saved")).toHaveAttribute("title", "Saved");
  });
});

describe("EditorStatusBar document information", () => {
  it("renders cursor and selection", () => {
    renderStatusBar({ selectionLength: 5 });
    expect(screen.getByTitle("Current cursor position")).toHaveTextContent("Ln 8, Col 14");
    expect(screen.getByTitle("Selected character count")).toHaveTextContent("(5 selected)");
  });

  it.each([null, { line_number: 0, column: 1 }, { line_number: 1, column: -1 }, { line_number: 1.5, column: 2 }])("handles invalid cursor %j", (cursorPosition) => {
    renderStatusBar({ cursorPosition });
    expect(screen.getByTitle("Current cursor position")).toHaveTextContent("Ln —, Col —");
  });

  it("omits empty selection and pending count", () => {
    renderStatusBar();
    expect(screen.queryByTitle("Selected character count")).not.toBeInTheDocument();
    expect(screen.queryByText(/pending$/)).not.toBeInTheDocument();
  });

  it.each([[0, "0 B"], [1023, "1023 B"], [1024, "1.0 KiB"], [1048576, "1.0 MiB"]] as const)("formats %s bytes", (bytes, label) => {
    renderStatusBar({ statistics: { lines: 1, characters: 0, bytes } });
    expect(screen.getByTitle(`${bytes} bytes`)).toHaveTextContent(label);
    expect(screen.getByTitle("Total document lines")).toHaveTextContent("1 line");
  });

  it("normalizes invalid statistics and counts", () => {
    renderStatusBar({ statistics: { lines: -1, characters: Number.NaN, bytes: -2 }, revision: -1, pendingCount: -3, selectionLength: -4 });
    expect(screen.getByTitle("Total document lines")).toHaveTextContent("0 lines");
    expect(screen.getByTitle("Total document characters")).toHaveTextContent("0 chars");
    expect(screen.getByTitle("0 bytes")).toHaveTextContent("0 B");
    expect(screen.getByTitle("Document revision")).toHaveTextContent("Rev 0");
    expect(screen.queryByTitle("Selected character count")).not.toBeInTheDocument();
  });

  it("updates when props change", () => {
    const { props, rerender } = renderStatusBar();
    expect(screen.queryByText("Read only")).not.toBeInTheDocument();
    rerender(<EditorStatusBar {...props} readOnly connectionStatus="disconnected" syncStatus="out_of_sync" revision={13} />);
    expect(screen.getByText("Read only")).toBeInTheDocument();
    expect(status("Connection: Disconnected")).toBeInTheDocument();
    expect(status("Synchronization: Out of sync")).toBeInTheDocument();
    expect(screen.getByTitle("Document revision")).toHaveTextContent("Rev 13");
  });
});

describe("Editor status bar utilities", () => {
  it.each([[-1, 0], [1.5, 0], [Number.NaN, 0], [Number.POSITIVE_INFINITY, 0], [0, 0], [42, 42]])("normalizes count %s", (value, expected) => {
    expect(normalizeEditorCount(value)).toBe(expected);
  });

  it.each([[-1, 0], [45.6, 46], [101, 100], [Number.NaN, 0], [Number.POSITIVE_INFINITY, 0], [100, 100]])("normalizes progress %s", (value, expected) => {
    expect(normalizeEditorProgress(value)).toBe(expected);
  });
});
