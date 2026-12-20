
import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import * as Y from "yjs";

import type * as monaco from "monaco-editor";

import {
  MonacoBinding,
} from "./monacoBinding";

import {
  CollaborationManager,
} from "./collaborationManager";

import type {
  EditorTextChange,
} from "../../utils/editorChanges";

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
  initialContent = "",
) {
  let content = initialContent;

  let disposed = false;

  let readOnly = true;

  let modelAvailable = true;

  const contentEvent =
    createEvent<monaco.editor.IModelContentChangedEvent>();

  const modelDisposeEvent =
    createEvent<void>();

  const editorDisposeEvent =
    createEvent<void>();

  const modelChangeEvent =
    createEvent<void>();

  const emitChanges = (
    changes: readonly EditorTextChange[],
    isEolChange = false,
  ) => {
    contentEvent.emit({
      changes,
      isEolChange,
    } as monaco.editor.IModelContentChangedEvent);
  };

  const model = {
    getValue: vi.fn(() => content),

    isDisposed: vi.fn(() => disposed),

    setValue: vi.fn((value: string) => {
      const previousLength = content.length;

      content = value;

      emitChanges([
        {
          rangeOffset: 0,
          rangeLength: previousLength,
          text: value,
        },
      ]);
    }),

    onDidChangeContent:
      contentEvent.subscribe,

    onWillDispose:
      modelDisposeEvent.subscribe,
  };

  const editor = {
    getModel: vi.fn(() =>
      modelAvailable ? model : null,
    ),

    updateOptions: vi.fn(
      (
        options:
          monaco.editor.IEditorOptions,
      ) => {
        if (
          typeof options.readOnly === "boolean"
        ) {
          readOnly = options.readOnly;
        }
      },
    ),

    getSelections: vi.fn(() => []),

    setSelections: vi.fn(),

    getScrollTop: vi.fn(() => 0),

    getScrollLeft: vi.fn(() => 0),

    setScrollPosition: vi.fn(),

    onDidDispose:
      editorDisposeEvent.subscribe,

    onDidChangeModel:
      modelChangeEvent.subscribe,
  };

  const edit = (
    changes: readonly EditorTextChange[],
    isEolChange = false,
  ) => {
    const ordered = [...changes].sort(
      (first, second) =>
        second.rangeOffset -
        first.rangeOffset,
    );

    for (const change of ordered) {
      content =
        content.slice(
          0,
          change.rangeOffset,
        ) +
        change.text +
        content.slice(
          change.rangeOffset +
            change.rangeLength,
        );
    }

    emitChanges(changes, isEolChange);
  };

  return {
    editor:
      editor as unknown as
        monaco.editor.IStandaloneCodeEditor,

    model,

    edit,

    getContent: () => content,

    isReadOnly: () => readOnly,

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
   Test Environment
========================================== */

const cleanups: Array<() => void> = [];

function createEnvironment(
  initialContent = "hello",
) {
  const onLocalUpdate = vi.fn();

  const onError = vi.fn();

  const manager = new CollaborationManager({
    onLocalUpdate,
  });

  cleanups.push(() => manager.destroy());

  manager.setSynchronized(true);

  manager.setEditable(true);

  if (initialContent.length > 0) {
    manager.insertText(
      0,
      initialContent,
    );
  }

  onLocalUpdate.mockClear();

  const mock = createMockEditor();

  const applyEditorChanges = vi.fn(
    (
      changes: readonly EditorTextChange[],
    ) => manager.applyEditorChanges(changes),
  );

  const binding = new MonacoBinding({
    editor: mock.editor,

    yText: manager.getText(),

    applyEditorChanges,

    canEdit: () => manager.canEdit(),

    onError,
  });

  cleanups.push(() => binding.destroy());

  binding.setReadOnly(false);

  return {
    manager,
    mock,
    binding,
    onError,
    onLocalUpdate,
    applyEditorChanges,
  };
}

afterEach(() => {
  for (const cleanup of cleanups.reverse()) {
    cleanup();
  }

  cleanups.length = 0;
});

/* ==========================================
   Monaco Binding Tests
========================================== */

describe("MonacoBinding", () => {
  /* ========================================
     Initial Synchronization
  ======================================== */

  it("synchronizes initial shared content", () => {
    const { mock } =
      createEnvironment("print('Hello')");

    expect(mock.getContent()).toBe(
      "print('Hello')",
    );
  });

  it("supports an empty shared document", () => {
    const { mock, manager } =
      createEnvironment("");

    expect(mock.getContent()).toBe("");

    expect(manager.getContent()).toBe("");
  });

  it("does not broadcast initial synchronization", () => {
    const { onLocalUpdate } =
      createEnvironment();

    expect(onLocalUpdate)
      .not.toHaveBeenCalled();
  });

  /* ========================================
     Local Editor Changes
  ======================================== */

  it("applies local text insertion", () => {
    const { mock, manager } =
      createEnvironment();

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: " world",
      },
    ]);

    expect(manager.getContent()).toBe(
      "hello world",
    );
  });

  it("applies local text deletion", () => {
    const { mock, manager } =
      createEnvironment();

    mock.edit([
      {
        rangeOffset: 1,
        rangeLength: 2,
        text: "",
      },
    ]);

    expect(manager.getContent()).toBe(
      "hlo",
    );
  });

  it("applies local text replacement", () => {
    const { mock, manager } =
      createEnvironment();

    mock.edit([
      {
        rangeOffset: 0,
        rangeLength: 5,
        text: "Python",
      },
    ]);

    expect(manager.getContent()).toBe(
      "Python",
    );
  });

  it("applies multiple simultaneous changes", () => {
    const { mock, manager } =
      createEnvironment("abcdef");

    mock.edit([
      {
        rangeOffset: 0,
        rangeLength: 1,
        text: "A",
      },
      {
        rangeOffset: 5,
        rangeLength: 1,
        text: "F",
      },
    ]);

    expect(manager.getContent()).toBe(
      "AbcdeF",
    );
  });

  it("supports Unicode text", () => {
    const { mock, manager } =
      createEnvironment();

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: " 🌍",
      },
    ]);

    expect(manager.getContent()).toBe(
      "hello 🌍",
    );
  });

  it("supports multiline source code", () => {
    const { mock, manager } =
      createEnvironment("");

    const source =
      "def greet():\n    print('Hello')";

    mock.edit([
      {
        rangeOffset: 0,
        rangeLength: 0,
        text: source,
      },
    ]);

    expect(manager.getContent()).toBe(
      source,
    );
  });

  it("ignores unchanged editor content", () => {
    const {
      mock,
      applyEditorChanges,
      onLocalUpdate,
    } = createEnvironment();

    mock.edit([
      {
        rangeOffset: 0,
        rangeLength: 5,
        text: "hello",
      },
    ]);

    expect(applyEditorChanges)
      .not.toHaveBeenCalled();

    expect(onLocalUpdate)
      .not.toHaveBeenCalled();
  });

  /* ========================================
     Remote Synchronization
  ======================================== */

  it("applies incoming remote updates", () => {
    const { mock, manager } =
      createEnvironment();

    const remote = new Y.Doc();

    cleanups.push(() => remote.destroy());

    Y.applyUpdate(
      remote,
      manager.getDocumentState(),
    );

    const remoteText = remote.getText(
      "code",
    );

    remoteText.insert(
      remoteText.length,
      " remote",
    );

    const update = Y.encodeStateAsUpdate(
      remote,
      manager.getStateVector(),
    );

    manager.applyRemoteUpdate(update);

    expect(mock.getContent()).toBe(
      "hello remote",
    );
  });

  it("does not rebroadcast remote changes", () => {
    const {
      manager,
      onLocalUpdate,
      applyEditorChanges,
    } = createEnvironment();

    const remote = new Y.Doc();

    cleanups.push(() => remote.destroy());

    Y.applyUpdate(
      remote,
      manager.getDocumentState(),
    );

    remote.getText("code").insert(
      5,
      " remote",
    );

    manager.applyRemoteUpdate(
      Y.encodeStateAsUpdate(
        remote,
        manager.getStateVector(),
      ),
    );

    expect(onLocalUpdate)
      .not.toHaveBeenCalled();

    expect(applyEditorChanges)
      .not.toHaveBeenCalled();
  });

  it("prevents circular local update loops", () => {
    const {
      mock,
      applyEditorChanges,
      onLocalUpdate,
    } = createEnvironment();

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: "!",
      },
    ]);

    expect(applyEditorChanges)
      .toHaveBeenCalledTimes(1);

    expect(onLocalUpdate)
      .toHaveBeenCalledTimes(1);
  });

  /* ========================================
     Editing Permissions
  ======================================== */

  it("enables editing when permitted", () => {
    const { mock, binding } =
      createEnvironment();

    expect(binding.isReadOnly()).toBe(
      false,
    );

    expect(mock.isReadOnly()).toBe(
      false,
    );
  });

  it("supports explicit read-only mode", () => {
    const { mock, binding } =
      createEnvironment();

    binding.setReadOnly(true);

    expect(binding.isReadOnly()).toBe(
      true,
    );

    expect(mock.isReadOnly()).toBe(
      true,
    );
  });

  it("cannot enable editing without permission", () => {
    const { manager, binding, mock } =
      createEnvironment();

    manager.setEditable(false);

    binding.setReadOnly(false);

    expect(binding.isReadOnly()).toBe(
      true,
    );

    expect(mock.isReadOnly()).toBe(
      true,
    );
  });

  it("restores editing when permission returns", () => {
    const { manager, binding } =
      createEnvironment();

    manager.setEditable(false);

    binding.setReadOnly(false);

    manager.setEditable(true);

    binding.setReadOnly(false);

    expect(binding.isReadOnly()).toBe(
      false,
    );
  });

  it("rejects edits while read-only", () => {
    const {
      mock,
      manager,
      binding,
      onError,
    } = createEnvironment();

    binding.setReadOnly(true);

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: " blocked",
      },
    ]);

    expect(manager.getContent()).toBe(
      "hello",
    );

    expect(mock.getContent()).toBe(
      "hello",
    );

    expect(onError).toHaveBeenCalled();
  });

  it("rejects edits after permission revocation", () => {
    const {
      mock,
      manager,
      onError,
    } = createEnvironment();

    manager.setEditable(false);

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: " blocked",
      },
    ]);

    expect(manager.getContent()).toBe(
      "hello",
    );

    expect(mock.getContent()).toBe(
      "hello",
    );

    expect(mock.isReadOnly()).toBe(
      true,
    );

    expect(onError).toHaveBeenCalled();
  });

  /* ========================================
     Validation and Recovery
  ======================================== */

  it("rejects invalid null characters", () => {
    const {
      mock,
      manager,
      onError,
      onLocalUpdate,
    } = createEnvironment();

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: "\u0000",
      },
    ]);

    expect(manager.getContent()).toBe(
      "hello",
    );

    expect(mock.getContent()).toBe(
      "hello",
    );

    expect(onError).toHaveBeenCalled();

    expect(onLocalUpdate)
      .not.toHaveBeenCalled();
  });

  it("rejects overlapping editor changes", () => {
    const {
      mock,
      manager,
      onError,
    } = createEnvironment("abcdef");

    mock.edit([
      {
        rangeOffset: 1,
        rangeLength: 3,
        text: "X",
      },
      {
        rangeOffset: 2,
        rangeLength: 2,
        text: "Y",
      },
    ]);

    expect(manager.getContent()).toBe(
      "abcdef",
    );

    expect(mock.getContent()).toBe(
      "abcdef",
    );

    expect(onError).toHaveBeenCalled();
  });

  it("recovers when the transaction callback throws", () => {
    const {
      mock,
      manager,
      applyEditorChanges,
      onError,
    } = createEnvironment();

    applyEditorChanges
      .mockImplementationOnce(() => {
        throw new Error(
          "Transaction rejected.",
        );
      });

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: " rejected",
      },
    ]);

    expect(mock.getContent()).toBe(
      "hello",
    );

    expect(manager.getContent()).toBe(
      "hello",
    );

    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: "Transaction rejected.",
      }),
    );
  });

  it("recovers when the transaction returns false", () => {
    const {
      mock,
      manager,
      applyEditorChanges,
      onError,
    } = createEnvironment();

    applyEditorChanges
      .mockReturnValueOnce(false);

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: " rejected",
      },
    ]);

    expect(mock.getContent()).toBe(
      "hello",
    );

    expect(manager.getContent()).toBe(
      "hello",
    );

    expect(onError).toHaveBeenCalled();
  });

  it("allows valid editing after a rejected change", () => {
    const { mock, manager } =
      createEnvironment();

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: "\u0000",
      },
    ]);

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: " valid",
      },
    ]);

    expect(manager.getContent()).toBe(
      "hello valid",
    );
  });

  /* ========================================
     Line Ending Validation
  ======================================== */

  it("rejects CRLF local content", () => {
    const {
      mock,
      manager,
      onError,
    } = createEnvironment();

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: "\r\nworld",
      },
    ]);

    expect(manager.getContent()).toBe(
      "hello",
    );

    expect(mock.getContent()).toBe(
      "hello",
    );

    expect(onError).toHaveBeenCalled();
  });

  it("rejects explicit EOL changes", () => {
    const {
      mock,
      manager,
      onError,
    } = createEnvironment();

    mock.edit([], true);

    expect(manager.getContent()).toBe(
      "hello",
    );

    expect(onError).toHaveBeenCalled();
  });

  it("rejects initial shared content containing CRLF", () => {
    const document = new Y.Doc();

    cleanups.push(() => document.destroy());

    const text = document.getText("code");

    text.insert(0, "hello\r\nworld");

    const mock = createMockEditor();

    expect(() => {
      new MonacoBinding({
        editor: mock.editor,

        yText: text,

        applyEditorChanges: () => false,

        canEdit: () => true,
      });
    }).toThrow(/LF line endings/);

    expect(mock.isReadOnly()).toBe(
      true,
    );
  });

  /* ========================================
     Lifecycle and Cleanup
  ======================================== */

  it("removes listeners when destroyed", () => {
    const { mock, binding } =
      createEnvironment();

    expect(mock.listenerCount())
      .toBeGreaterThan(0);

    binding.destroy();

    expect(mock.listenerCount()).toBe(0);

    expect(binding.isReadOnly()).toBe(
      true,
    );
  });

  it("ignores editor changes after destruction", () => {
    const {
      mock,
      binding,
      manager,
      applyEditorChanges,
    } = createEnvironment();

    binding.destroy();

    mock.edit([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: " ignored",
      },
    ]);

    expect(manager.getContent()).toBe(
      "hello",
    );

    expect(applyEditorChanges)
      .not.toHaveBeenCalled();
  });

  it("ignores shared updates after destruction", () => {
    const {
      mock,
      binding,
      manager,
    } = createEnvironment();

    binding.destroy();

    manager.insertText(5, " ignored");

    expect(mock.getContent()).toBe(
      "hello",
    );
  });

  it("destroys binding when model is disposed", () => {
    const { mock, binding } =
      createEnvironment();

    mock.disposeModel();

    expect(binding.isReadOnly()).toBe(
      true,
    );

    expect(mock.listenerCount()).toBe(0);
  });

  it("destroys binding when editor is disposed", () => {
    const { mock, binding } =
      createEnvironment();

    mock.disposeEditor();

    expect(binding.isReadOnly()).toBe(
      true,
    );

    expect(mock.listenerCount()).toBe(0);
  });

  it("destroys binding when Yjs document is destroyed", () => {
    const {
      mock,
      manager,
      binding,
    } = createEnvironment();

    manager.destroy();

    expect(binding.isReadOnly()).toBe(
      true,
    );

    expect(mock.listenerCount()).toBe(0);
  });

  it("destroys binding when editor model changes", () => {
    const { mock, binding } =
      createEnvironment();

    mock.switchModel();

    expect(binding.isReadOnly()).toBe(
      true,
    );

    expect(mock.listenerCount()).toBe(0);
  });

  it("supports repeated destruction safely", () => {
    const { mock, binding } =
      createEnvironment();

    expect(() => {
      binding.destroy();

      binding.destroy();

      binding.destroy();
    }).not.toThrow();

    expect(mock.listenerCount()).toBe(0);
  });

  it("rejects an unavailable editor model", () => {
    const document = new Y.Doc();

    cleanups.push(() => document.destroy());

    const mock = createMockEditor();

    mock.switchModel();

    expect(() => {
      new MonacoBinding({
        editor: mock.editor,

        yText: document.getText("code"),

        applyEditorChanges: () => false,

        canEdit: () => true,
      });
    }).toThrow(
      "Monaco editor model is unavailable.",
    );
  });
});
