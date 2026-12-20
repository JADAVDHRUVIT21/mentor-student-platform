import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { downloadEditorSource, sanitizeEditorFileName } from "./editorDownload";
import type { EditorLanguage } from "../types/collaboration";

describe("sanitizeEditorFileName", () => {
  it.each([
    ["main.py", "python", "main.py"],
    ["main.js", "javascript", "main.js"],
    ["script.txt", "python", "script.py"],
    ["../../main.py", "python", "main.py"],
    ["C:\\Users\\main.js", "javascript", "main.js"],
    ["my script.py", "python", "my_script.py"],
    ["CON.py", "python", "_CON.py"],
    ["NUL.js", "javascript", "_NUL.js"],
    ["COM1.py", "python", "_COM1.py"],
    ["", "python", "main.py"],
    ["...", "javascript", "main.js"],
    ["___.py", "python", "main.py"],
    ["Ａ.py", "python", "A.py"],
  ] as const)("sanitizes %s for %s", (name, language, expected) => {
    expect(sanitizeEditorFileName(name, language)).toBe(expected);
  });

  it("limits the filename stem", () => {
    expect(sanitizeEditorFileName(`${"a".repeat(150)}.py`, "python"))
      .toBe(`${"a".repeat(100)}.py`);
  });

  it("rejects unsupported languages", () => {
    expect(() => sanitizeEditorFileName("main.txt", "unsupported" as EditorLanguage))
      .toThrow("Unsupported programming language.");
  });
});

describe("downloadEditorSource", () => {
  const createObjectURL = vi.fn<(blob: Blob) => string>();
  const revokeObjectURL = vi.fn<(url: string) => void>();
  const options = { fileName: "main.py", language: "python", content: "print('Hello')\n" } as const;

  beforeEach(() => {
    vi.useFakeTimers();
    createObjectURL.mockReturnValue("blob:test-source");
    const NativeURL = globalThis.URL;
    class MockURL extends NativeURL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    }
    vi.stubGlobal("URL", MockURL);
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("creates a UTF-8 Blob and clicks a temporary download anchor", () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        expect(this.download).toBe("main.py");
        expect(this.href).toBe("blob:test-source");
        expect(this.isConnected).toBe(true);
      });
    downloadEditorSource(options);
    expect(click).toHaveBeenCalledTimes(1);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    const blob = createObjectURL.mock.calls[0][0];
    expect(blob.type).toBe("text/plain;charset=utf-8");
    expect(blob.size).toBe(new TextEncoder().encode(options.content).length);
    expect(document.querySelector('a[download="main.py"]')).toBeNull();
  });

  it("revokes the object URL after 30 seconds", () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadEditorSource(options);
    vi.advanceTimersByTime(29_999);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:test-source");
  });

  it("cleans up when the anchor click throws", () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {
      throw new Error("Download failed");
    });
    expect(() => downloadEditorSource(options)).toThrow("Download failed");
    expect(document.querySelector('a[download="main.py"]')).toBeNull();
    vi.advanceTimersByTime(30_000);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith("blob:test-source");
  });

  it("supports empty source files", () => {
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    downloadEditorSource({ ...options, content: "" });
    expect(createObjectURL.mock.calls[0][0].size).toBe(0);
  });

  it("rejects non-string content before creating a Blob", () => {
    expect(() => downloadEditorSource({ ...options, content: null as unknown as string }))
      .toThrow("Invalid source code content.");
    expect(createObjectURL).not.toHaveBeenCalled();
  });
});
