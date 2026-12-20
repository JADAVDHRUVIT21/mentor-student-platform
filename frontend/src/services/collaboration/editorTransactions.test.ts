
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import * as Y from "yjs";

import {
  CollaborationManager,
} from "./collaborationManager";

import {
  COLLABORATION_CONFIG,
} from "../../types/collaboration";

/* ==========================================
   Validated Editor Transaction Tests
========================================== */

describe("Validated editor transactions", () => {
  let manager: CollaborationManager;

  const onLocalUpdate = vi.fn();

  const onContentChange = vi.fn();

  const onError = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    manager = new CollaborationManager({
      onLocalUpdate,
      onContentChange,
      onError,
    });

    manager.setSynchronized(true);

    manager.setEditable(true);
  });

  afterEach(() => {
    manager.destroy();
  });

  /* ========================================
     Basic Editor Operations
  ======================================== */

  it("inserts text into an empty document", () => {
    const result = manager.applyEditorChanges([
      {
        rangeOffset: 0,
        rangeLength: 0,
        text: "print('Hello')",
      },
    ]);

    expect(result).toBe(true);

    expect(manager.getContent()).toBe(
      "print('Hello')",
    );

    expect(onLocalUpdate).toHaveBeenCalledTimes(1);

    expect(onError).not.toHaveBeenCalled();
  });

  it("appends text to an existing document", () => {
    manager.insertText(0, "hello");

    onLocalUpdate.mockClear();

    manager.applyEditorChanges([
      {
        rangeOffset: 5,
        rangeLength: 0,
        text: " world",
      },
    ]);

    expect(manager.getContent()).toBe(
      "hello world",
    );

    expect(onLocalUpdate).toHaveBeenCalledTimes(1);
  });

  it("deletes existing text", () => {
    manager.insertText(0, "hello world");

    manager.applyEditorChanges([
      {
        rangeOffset: 5,
        rangeLength: 6,
        text: "",
      },
    ]);

    expect(manager.getContent()).toBe("hello");
  });

  it("replaces existing text", () => {
    manager.insertText(0, "hello student");

    manager.applyEditorChanges([
      {
        rangeOffset: 6,
        rangeLength: 7,
        text: "mentor",
      },
    ]);

    expect(manager.getContent()).toBe(
      "hello mentor",
    );
  });

  it("supports multiple simultaneous changes", () => {
    manager.insertText(0, "abcdef");

    onLocalUpdate.mockClear();

    manager.applyEditorChanges([
      {
        rangeOffset: 1,
        rangeLength: 1,
        text: "XX",
      },
      {
        rangeOffset: 4,
        rangeLength: 1,
        text: "YY",
      },
    ]);

    expect(manager.getContent()).toBe(
      "aXXcdYYf",
    );

    expect(onLocalUpdate).toHaveBeenCalledTimes(1);
  });

  it("supports Unicode replacements", () => {
    manager.insertText(0, "A😀B");

    manager.applyEditorChanges([
      {
        rangeOffset: 1,
        rangeLength: 2,
        text: "🌟",
      },
    ]);

    expect(manager.getContent()).toBe("A🌟B");
  });

  /* ========================================
     No-op Transactions
  ======================================== */

  it("ignores empty change lists", () => {
    expect(
      manager.applyEditorChanges([]),
    ).toBe(false);

    expect(onLocalUpdate).not.toHaveBeenCalled();
  });

  it("ignores unchanged content", () => {
    manager.insertText(0, "hello");

    onLocalUpdate.mockClear();

    const result = manager.applyEditorChanges([
      {
        rangeOffset: 0,
        rangeLength: 5,
        text: "hello",
      },
    ]);

    expect(result).toBe(false);

    expect(onLocalUpdate).not.toHaveBeenCalled();
  });

  /* ========================================
     Permission Validation
  ======================================== */

  it("rejects edits when read-only", () => {
    manager.setEditable(false);

    expect(() =>
      manager.applyEditorChanges([
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "blocked",
        },
      ]),
    ).toThrow("Document is read-only");

    expect(manager.getContent()).toBe("");

    expect(onLocalUpdate).not.toHaveBeenCalled();
  });

  it("rejects edits before synchronization", () => {
    manager.setSynchronized(false);

    expect(() =>
      manager.applyEditorChanges([
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "blocked",
        },
      ]),
    ).toThrow();

    expect(manager.getContent()).toBe("");

    expect(onLocalUpdate).not.toHaveBeenCalled();
  });

  it("rejects edits after manager destruction", () => {
    manager.destroy();

    expect(() =>
      manager.applyEditorChanges([
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "blocked",
        },
      ]),
    ).toThrow();
  });

  /* ========================================
     Invalid Transaction Protection
  ======================================== */

  it("preserves live state after an invalid range", () => {
    manager.insertText(0, "hello");

    const previousState =
      manager.getDocumentState();

    onLocalUpdate.mockClear();

    expect(() =>
      manager.applyEditorChanges([
        {
          rangeOffset: 100,
          rangeLength: 0,
          text: "invalid",
        },
      ]),
    ).toThrow();

    expect(manager.getContent()).toBe("hello");

    expect(
      manager.getDocumentState(),
    ).toEqual(previousState);

    expect(onLocalUpdate).not.toHaveBeenCalled();
  });

  it("rejects null characters without mutation", () => {
    expect(() =>
      manager.applyEditorChanges([
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "\0",
        },
      ]),
    ).toThrow();

    expect(manager.getContent()).toBe("");

    expect(onLocalUpdate).not.toHaveBeenCalled();
  });

  it("rejects overlapping changes", () => {
    manager.insertText(0, "abcdef");

    onLocalUpdate.mockClear();

    expect(() =>
      manager.applyEditorChanges([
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
      ]),
    ).toThrow();

    expect(manager.getContent()).toBe("abcdef");

    expect(onLocalUpdate).not.toHaveBeenCalled();
  });

  it("rejects excessive document characters", () => {
    expect(() =>
      manager.applyEditorChanges([
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "a".repeat(
            COLLABORATION_CONFIG
              .MAX_DOCUMENT_CHARACTERS + 1,
          ),
        },
      ]),
    ).toThrow();

    expect(manager.getContent()).toBe("");

    expect(onLocalUpdate).not.toHaveBeenCalled();
  });

  it("rejects excessive document lines", () => {
    expect(() =>
      manager.applyEditorChanges([
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "\n".repeat(
            COLLABORATION_CONFIG
              .MAX_DOCUMENT_LINES,
          ),
        },
      ]),
    ).toThrow();

    expect(manager.getContent()).toBe("");

    expect(onLocalUpdate).not.toHaveBeenCalled();
  });

  it("rejects excessive UTF-8 document bytes", () => {
    expect(() =>
      manager.applyEditorChanges([
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "😀".repeat(
            Math.floor(
              COLLABORATION_CONFIG
                .MAX_DOCUMENT_BYTES / 4,
            ) + 1,
          ),
        },
      ]),
    ).toThrow();

    expect(manager.getContent()).toBe("");

    expect(onLocalUpdate).not.toHaveBeenCalled();
  });

  /* ========================================
     CRDT Synchronization
  ======================================== */

  it("generates an update another Yjs document can apply", () => {
    const remoteDocument = new Y.Doc();

    try {
      manager.insertText(0, "hello");

      Y.applyUpdate(
        remoteDocument,
        manager.getDocumentState(),
      );

      onLocalUpdate.mockClear();

      manager.applyEditorChanges([
        {
          rangeOffset: 5,
          rangeLength: 0,
          text: " world",
        },
      ]);

      const update =
        onLocalUpdate.mock.calls[0]?.[0];

      expect(update).toBeInstanceOf(Uint8Array);

      Y.applyUpdate(remoteDocument, update);

      expect(
        remoteDocument
          .getText(
            COLLABORATION_CONFIG.DOCUMENT_ROOT,
          )
          .toString(),
      ).toBe("hello world");
    } finally {
      remoteDocument.destroy();
    }
  });

  it("converges after concurrent mentor and student edits", () => {
    const student = new CollaborationManager();

    try {
      manager.insertText(0, "hello");

      student.applySynchronizationState(
        manager.getDocumentState(),
      );

      student.setEditable(true);

      const sharedVector =
        manager.getStateVector();

      manager.applyEditorChanges([
        {
          rangeOffset: 0,
          rangeLength: 0,
          text: "mentor: ",
        },
      ]);

      student.applyEditorChanges([
        {
          rangeOffset: 5,
          rangeLength: 0,
          text: " student",
        },
      ]);

      const mentorUpdate =
        manager.getDifferentialUpdate(
          sharedVector,
        );

      const studentUpdate =
        student.getDifferentialUpdate(
          sharedVector,
        );

      manager.applyRemoteUpdate(studentUpdate);

      student.applyRemoteUpdate(mentorUpdate);

      expect(manager.getContent()).toBe(
        student.getContent(),
      );

      expect(manager.getContent()).toBe(
        "mentor: hello student",
      );
    } finally {
      student.destroy();
    }
  });

  it("does not broadcast incoming remote updates", () => {
    const remoteDocument = new Y.Doc();

    try {
      remoteDocument
        .getText(
          COLLABORATION_CONFIG.DOCUMENT_ROOT,
        )
        .insert(0, "remote content");

      manager.applyRemoteUpdate(
        Y.encodeStateAsUpdate(remoteDocument),
      );

      expect(manager.getContent()).toBe(
        "remote content",
      );

      expect(onLocalUpdate).not.toHaveBeenCalled();
    } finally {
      remoteDocument.destroy();
    }
  });

  it("updates editor statistics after a transaction", () => {
    manager.applyEditorChanges([
      {
        rangeOffset: 0,
        rangeLength: 0,
        text: "hello\nworld",
      },
    ]);

    expect(manager.getStatistics()).toEqual({
      characters: 11,
      lines: 2,
      bytes: 11,
    });

    expect(onContentChange).toHaveBeenCalled();
  });

  it("keeps editing available after rejecting an invalid change", () => {
    expect(() =>
      manager.applyEditorChanges([
        {
          rangeOffset: -1,
          rangeLength: 0,
          text: "invalid",
        },
      ]),
    ).toThrow();

    expect(manager.canEdit()).toBe(true);

    manager.applyEditorChanges([
      {
        rangeOffset: 0,
        rangeLength: 0,
        text: "valid",
      },
    ]);

    expect(manager.getContent()).toBe("valid");
  });
});
