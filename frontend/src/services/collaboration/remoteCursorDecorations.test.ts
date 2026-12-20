
import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type * as monaco from "monaco-editor";

import {
  RemoteCursorDecorations,
} from "./remoteCursorDecorations";

import {
  COLLABORATION_CONFIG,
  PARTICIPANT_CURSOR_COLORS,
} from "../../types/collaboration";

import type {
  CodeCursorUpdateResponse,
} from "../../types/collaboration";

import type {
  RemoteCursorRenderState,
} from "./remoteCursorDecorations";

/* ==========================================
   Test Constants
========================================== */

const DOCUMENT_ID = "document-1";
const LOCAL_USER_ID = "local-user";
const REMOTE_USER_ID = "remote-user";
const REVISION = 5;

const DEFAULT_STATE: RemoteCursorRenderState = {
  revision: REVISION,
  enabled: true,
  hasPendingUpdates: false,
};

/* ==========================================
   Mock Event Emitter
========================================== */

function createEvent<T>() {
  const listeners = new Set<
    (event: T) => void
  >();

  return {
    subscribe(listener: (event: T) => void) {
      listeners.add(listener);

      return {
        dispose: () => {
          listeners.delete(listener);
        },
      };
    },

    emit(event: T) {
      for (const listener of [...listeners]) {
        listener(event);
      }
    },

    count() {
      return listeners.size;
    },
  };
}

/* ==========================================
   Mock Monaco Editor
========================================== */

function createMockEditor(
  initialContent = "hello world\nsecond line\nthird line",
) {
  let content = initialContent;

  let disposed = false;

  let modelAvailable = true;

  let decorations:
    monaco.editor.IModelDeltaDecoration[] = [];

  const contentEvent =
    createEvent<monaco.editor.IModelContentChangedEvent>();

  const modelDisposeEvent =
    createEvent<void>();

  const editorDisposeEvent =
    createEvent<void>();

  const modelChangeEvent =
    createEvent<void>();

  const collection = {
    get length() {
      return decorations.length;
    },

    set: vi.fn(
      (
        nextDecorations:
          readonly monaco.editor.IModelDeltaDecoration[],
      ) => {
        decorations = [...nextDecorations];

        return decorations.map(
          (_, index) => `decoration-${index}`,
        );
      },
    ),

    clear: vi.fn(() => {
      decorations = [];
    }),
  };

  const model = {
    isDisposed: vi.fn(() => disposed),

    getValue: vi.fn(() => content),

    getLineCount: vi.fn(
      () => content.split("\n").length,
    ),

    getLineMaxColumn: vi.fn(
      (lineNumber: number) =>
        (content.split("\n")[lineNumber - 1]?.length ?? 0) + 1,
    ),

    getOffsetAt: vi.fn(
      (position: monaco.IPosition) => {
        const lines = content.split("\n");

        let offset = 0;

        for (
          let index = 0;
          index < position.lineNumber - 1;
          index += 1
        ) {
          offset += lines[index].length + 1;
        }

        return offset + position.column - 1;
      },
    ),

    getPositionAt: vi.fn(
      (offset: number) => {
        const prefix = content.slice(0, offset);

        const lines = prefix.split("\n");

        return {
          lineNumber: lines.length,
          column: lines[lines.length - 1].length + 1,
        };
      },
    ),

    onDidChangeContent:
      contentEvent.subscribe,

    onWillDispose:
      modelDisposeEvent.subscribe,
  };

  const editor = {
    getModel: vi.fn(() =>
      modelAvailable ? model : null,
    ),

    createDecorationsCollection:
      vi.fn(() => collection),

    onDidDispose:
      editorDisposeEvent.subscribe,

    onDidChangeModel:
      modelChangeEvent.subscribe,
  };

  return {
    editor:
      editor as unknown as
        monaco.editor.IStandaloneCodeEditor,

    model,

    collection,

    getDecorations() {
      return [...decorations];
    },

    getContent() {
      return content;
    },

    changeContent(value: string) {
      content = value;

      contentEvent.emit({
        changes: [],
      } as unknown as monaco.editor.IModelContentChangedEvent);
    },

    disposeModel() {
      modelDisposeEvent.emit(undefined);

      disposed = true;
    },

    disposeEditor() {
      editorDisposeEvent.emit(undefined);
    },

    switchModel() {
      modelAvailable = false;

      modelChangeEvent.emit(undefined);
    },

    listenerCount() {
      return (
        contentEvent.count() +
        modelDisposeEvent.count() +
        editorDisposeEvent.count() +
        modelChangeEvent.count()
      );
    },
  };
}

/* ==========================================
   Remote Cursor Factory
========================================== */

function createCursor(
  overrides: Partial<CodeCursorUpdateResponse> = {},
): CodeCursorUpdateResponse {
  return {
    document_id: DOCUMENT_ID,

    user_id: REMOTE_USER_ID,

    full_name: "Remote Mentor",

    role: "mentor",

    color: PARTICIPANT_CURSOR_COLORS.mentor,

    position: {
      line_number: 1,
      column: 3,
    },

    selection: null,

    revision: REVISION,

    is_active: true,

    updated_at: "2026-12-19T10:00:00.000Z",

    ...overrides,
  };
}

/* ==========================================
   Test Environment
========================================== */

const cleanups: Array<() => void> = [];

function createEnvironment(
  content?: string,
) {
  const mock = createMockEditor(content);

  const service = new RemoteCursorDecorations({
    editor: mock.editor,

    documentId: DOCUMENT_ID,

    userId: LOCAL_USER_ID,
  });

  cleanups.push(() => service.destroy());

  return {
    mock,
    service,
  };
}

afterEach(() => {
  for (const cleanup of cleanups.reverse()) {
    cleanup();
  }

  cleanups.length = 0;
});

/* ==========================================
   Remote Cursor Decoration Tests
========================================== */

describe("RemoteCursorDecorations", () => {
  /* ========================================
     Basic Cursor Rendering
  ======================================== */

  it("starts without decorations", () => {
    const { service } = createEnvironment();

    expect(service.getDecorationCount()).toBe(0);
  });

  it("renders a valid mentor cursor", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(2);

    expect(mock.getDecorations()[0].options)
      .toMatchObject({
        beforeContentClassName:
          "collaboration-remote-cursor collaboration-remote-cursor-mentor",
      });
  });

  it("renders a valid student cursor", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [
        createCursor({
          role: "student",
          full_name: "Remote Student",
          color: PARTICIPANT_CURSOR_COLORS.student,
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(2);

    expect(mock.getDecorations()[0].options)
      .toMatchObject({
        beforeContentClassName:
          "collaboration-remote-cursor collaboration-remote-cursor-student",
      });
  });

  it("creates a collapsed cursor range", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    expect(mock.getDecorations()[0].range)
      .toEqual({
        startLineNumber: 1,
        startColumn: 3,
        endLineNumber: 1,
        endColumn: 3,
      });
  });

  it("renders the participant name", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [
        createCursor({
          full_name: "Alex Mentor",
        }),
      ],
      DEFAULT_STATE,
    );

    expect(mock.getDecorations()[1].options.after)
      .toMatchObject({
        content: "Alex Mentor",

        inlineClassName:
          "collaboration-remote-label collaboration-remote-label-mentor",
      });
  });

  it("does not modify source code", () => {
    const { service, mock } =
      createEnvironment("hello world");

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    expect(mock.getContent()).toBe("hello world");
  });

  /* ========================================
     Participant Name Validation
  ======================================== */

  it("normalizes whitespace in participant names", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [
        createCursor({
          full_name: "  Alex    Mentor  ",
        }),
      ],
      DEFAULT_STATE,
    );

    expect(mock.getDecorations()[1].options.after?.content)
      .toBe("Alex Mentor");
  });

  it("removes control characters from names", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [
        createCursor({
          full_name: "Alex\u0000\u202e Mentor",
        }),
      ],
      DEFAULT_STATE,
    );

    expect(mock.getDecorations()[1].options.after?.content)
      .toBe("Alex Mentor");
  });

  it("uses the mentor fallback for an empty name", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [
        createCursor({
          full_name: "   ",
        }),
      ],
      DEFAULT_STATE,
    );

    expect(mock.getDecorations()[1].options.after?.content)
      .toBe("Mentor");
  });

  it("uses the student fallback for an empty name", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [
        createCursor({
          role: "student",
          full_name: "",
        }),
      ],
      DEFAULT_STATE,
    );

    expect(mock.getDecorations()[1].options.after?.content)
      .toBe("Student");
  });

  it("limits participant names to 32 characters", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [
        createCursor({
          full_name: "A".repeat(100),
        }),
      ],
      DEFAULT_STATE,
    );

    expect(mock.getDecorations()[1].options.after?.content)
      .toBe("A".repeat(32));
  });

  /* ========================================
     Remote Selection Rendering
  ======================================== */

  it("renders a forward selection", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [
        createCursor({
          selection: {
            anchor: {
              line_number: 1,
              column: 2,
            },

            head: {
              line_number: 1,
              column: 6,
            },
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(3);

    expect(mock.getDecorations()[0].range)
      .toEqual({
        startLineNumber: 1,
        startColumn: 2,
        endLineNumber: 1,
        endColumn: 6,
      });
  });

  it("normalizes a backward selection", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [
        createCursor({
          selection: {
            anchor: {
              line_number: 1,
              column: 6,
            },

            head: {
              line_number: 1,
              column: 2,
            },
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(mock.getDecorations()[0].range)
      .toEqual({
        startLineNumber: 1,
        startColumn: 2,
        endLineNumber: 1,
        endColumn: 6,
      });
  });

  it("supports multiline selections", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [
        createCursor({
          selection: {
            anchor: {
              line_number: 1,
              column: 3,
            },

            head: {
              line_number: 3,
              column: 4,
            },
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(mock.getDecorations()[0].range)
      .toEqual({
        startLineNumber: 1,
        startColumn: 3,
        endLineNumber: 3,
        endColumn: 4,
      });
  });

  it("uses the student selection class", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [
        createCursor({
          role: "student",

          selection: {
            anchor: {
              line_number: 1,
              column: 1,
            },

            head: {
              line_number: 1,
              column: 5,
            },
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(mock.getDecorations()[0].options.className)
      .toBe(
        "collaboration-remote-selection collaboration-remote-selection-student",
      );
  });

  it("ignores collapsed selections", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          selection: {
            anchor: {
              line_number: 1,
              column: 3,
            },

            head: {
              line_number: 1,
              column: 3,
            },
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(2);
  });

  it("ignores invalid selections but keeps the cursor", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          selection: {
            anchor: {
              line_number: 1,
              column: 1,
            },

            head: {
              line_number: 999,
              column: 1,
            },
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(2);
  });

  /* ========================================
     Cursor Position Validation
  ======================================== */

  it("rejects a missing cursor position", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          position: null,
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("rejects a zero line number", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          position: {
            line_number: 0,
            column: 1,
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("rejects a zero column", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          position: {
            line_number: 1,
            column: 0,
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("rejects a line outside the document", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          position: {
            line_number: 100,
            column: 1,
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("rejects a column outside the line", () => {
    const { service } =
      createEnvironment("hello");

    service.update(
      [
        createCursor({
          position: {
            line_number: 1,
            column: 20,
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("rejects fractional cursor positions", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          position: {
            line_number: 1,
            column: 2.5,
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("supports a cursor at the end of a line", () => {
    const { service } =
      createEnvironment("hello");

    service.update(
      [
        createCursor({
          position: {
            line_number: 1,
            column: 6,
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(2);
  });

  it("supports a cursor in an empty document", () => {
    const { service } =
      createEnvironment("");

    service.update(
      [
        createCursor({
          position: {
            line_number: 1,
            column: 1,
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(2);
  });

  /* ========================================
     Participant Validation
  ======================================== */

  it("excludes the local user's cursor", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          user_id: LOCAL_USER_ID,
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("rejects cursors from another document", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          document_id: "another-document",
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("rejects inactive participants", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          is_active: false,
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("rejects invalid timestamps", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          updated_at: "invalid-date",
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("keeps only the latest cursor per participant", () => {
    const { service, mock } =
      createEnvironment();

    const older = createCursor({
      position: {
        line_number: 1,
        column: 2,
      },

      updated_at: "2026-12-19T10:00:00.000Z",
    });

    const newer = createCursor({
      position: {
        line_number: 2,
        column: 4,
      },

      updated_at: "2026-12-19T10:00:01.000Z",
    });

    service.update(
      [newer, older],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(2);

    expect(mock.getDecorations()[0].range)
      .toEqual({
        startLineNumber: 2,
        startColumn: 4,
        endLineNumber: 2,
        endColumn: 4,
      });
  });

  it("removes a cursor when its latest update is inactive", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor(),

        createCursor({
          is_active: false,

          updated_at: "2026-12-19T10:00:01.000Z",
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("enforces the remote participant limit", () => {
    const { service } =
      createEnvironment();

    const cursors = Array.from(
      {
        length: COLLABORATION_CONFIG.MAX_PARTICIPANTS + 2,
      },

      (_, index) =>
        createCursor({
          user_id: `remote-user-${index}`,
        }),
    );

    service.update(
      cursors,
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(
      (COLLABORATION_CONFIG.MAX_PARTICIPANTS - 1) * 2,
    );
  });

  /* ========================================
     Revision and Synchronization Protection
  ======================================== */

  it("rejects outdated document revisions", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          revision: REVISION - 1,
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("rejects future document revisions", () => {
    const { service } =
      createEnvironment();

    service.update(
      [
        createCursor({
          revision: REVISION + 1,
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("clears cursors when rendering is disabled", () => {
    const { service } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    service.update(
      [createCursor()],
      {
        ...DEFAULT_STATE,
        enabled: false,
      },
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("clears cursors while local updates are pending", () => {
    const { service } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    service.update(
      [createCursor()],
      {
        ...DEFAULT_STATE,
        hasPendingUpdates: true,
      },
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("restores cursors after pending updates finish", () => {
    const { service } =
      createEnvironment();

    service.update(
      [createCursor()],
      {
        ...DEFAULT_STATE,
        hasPendingUpdates: true,
      },
    );

    expect(service.getDecorationCount()).toBe(0);

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(2);
  });

  it("rejects an invalid render revision", () => {
    const { service } =
      createEnvironment();

    service.update(
      [createCursor()],
      {
        ...DEFAULT_STATE,
        revision: -1,
      },
    );

    expect(service.getDecorationCount()).toBe(0);
  });

  it("replaces previous cursor decorations", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    service.update(
      [
        createCursor({
          position: {
            line_number: 2,
            column: 5,
          },
        }),
      ],
      DEFAULT_STATE,
    );

    expect(service.getDecorationCount()).toBe(2);

    expect(mock.getDecorations()[0].range)
      .toMatchObject({
        startLineNumber: 2,
        startColumn: 5,
      });
  });

  it("clears decorations for an empty cursor list", () => {
    const { service } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    service.update([], DEFAULT_STATE);

    expect(service.getDecorationCount()).toBe(0);
  });

  /* ========================================
     Lifecycle and Cleanup
  ======================================== */

  it("clears decorations when model content changes", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    mock.changeContent("updated source code");

    expect(service.getDecorationCount()).toBe(0);
  });

  it("supports explicit decoration cleanup", () => {
    const { service } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    service.clear();

    expect(service.getDecorationCount()).toBe(0);
  });

  it("registers the required lifecycle listeners", () => {
    const { mock } =
      createEnvironment();

    expect(mock.listenerCount()).toBe(4);
  });

  it("removes all listeners when destroyed", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    service.destroy();

    expect(mock.listenerCount()).toBe(0);

    expect(mock.getDecorations()).toHaveLength(0);

    expect(service.getDecorationCount()).toBe(0);
  });

  it("ignores updates after destruction", () => {
    const { service, mock } =
      createEnvironment();

    service.destroy();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    expect(mock.collection.set)
      .not.toHaveBeenCalled();

    expect(service.getDecorationCount()).toBe(0);
  });

  it("destroys the service when the model is disposed", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    mock.disposeModel();

    expect(mock.listenerCount()).toBe(0);

    expect(mock.getDecorations()).toHaveLength(0);

    expect(service.getDecorationCount()).toBe(0);
  });

  it("destroys the service when the editor is disposed", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    mock.disposeEditor();

    expect(mock.listenerCount()).toBe(0);

    expect(mock.getDecorations()).toHaveLength(0);

    expect(service.getDecorationCount()).toBe(0);
  });

  it("destroys the service when the editor model changes", () => {
    const { service, mock } =
      createEnvironment();

    service.update(
      [createCursor()],
      DEFAULT_STATE,
    );

    mock.switchModel();

    expect(mock.listenerCount()).toBe(0);

    expect(mock.getDecorations()).toHaveLength(0);

    expect(service.getDecorationCount()).toBe(0);
  });

  it("supports repeated destruction safely", () => {
    const { service, mock } =
      createEnvironment();

    expect(() => {
      service.destroy();

      service.destroy();

      service.destroy();
    }).not.toThrow();

    expect(mock.listenerCount()).toBe(0);

    expect(mock.collection.clear)
      .toHaveBeenCalledTimes(1);
  });

  it("rejects an unavailable editor model", () => {
    const mock = createMockEditor();

    mock.switchModel();

    expect(() => {
      new RemoteCursorDecorations({
        editor: mock.editor,

        documentId: DOCUMENT_ID,

        userId: LOCAL_USER_ID,
      });
    }).toThrow(
      "Monaco editor model is unavailable.",
    );
  });

  it("rejects an already disposed model", () => {
    const mock = createMockEditor();

    mock.disposeModel();

    expect(() => {
      new RemoteCursorDecorations({
        editor: mock.editor,

        documentId: DOCUMENT_ID,

        userId: LOCAL_USER_ID,
      });
    }).toThrow(
      "Monaco editor model is unavailable.",
    );
  });
});
