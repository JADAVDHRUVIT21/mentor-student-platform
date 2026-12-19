import {
  afterEach,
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
   Collaboration Manager Tests
========================================== */

describe("CollaborationManager", () => {
  const managers: CollaborationManager[] = [];

  /* ========================================
     Test Helpers
  ======================================== */

  function createManager(
    options: ConstructorParameters<
      typeof CollaborationManager
    >[0] = {},
  ): CollaborationManager {
    const manager = new CollaborationManager(
      options,
    );

    managers.push(manager);

    return manager;
  }

  function createEditableManager(
    options: ConstructorParameters<
      typeof CollaborationManager
    >[0] = {},
  ): CollaborationManager {
    const manager = createManager(options);

    manager.setSynchronized(true);

    manager.setEditable(true);

    return manager;
  }

  /* ========================================
     Cleanup
  ======================================== */

  afterEach(() => {
    for (const manager of managers) {
      manager.destroy();
    }

    managers.length = 0;
  });

  /* ========================================
     Initialization
  ======================================== */

  it("creates an empty Yjs document", () => {
    const manager = createManager();

    expect(manager.getDocument()).toBeInstanceOf(
      Y.Doc,
    );

    expect(manager.getText()).toBeInstanceOf(
      Y.Text,
    );

    expect(manager.getContent()).toBe("");

    expect(manager.isSynchronized()).toBe(false);

    expect(manager.canEdit()).toBe(false);
  });

  it("uses the configured document root", () => {
    const manager = createManager();

    expect(
      manager.getDocument().getText(
        COLLABORATION_CONFIG.DOCUMENT_ROOT,
      ),
    ).toBe(manager.getText());
  });

  /* ========================================
     Editing Permissions
  ======================================== */

  it("prevents editing before synchronization", () => {
    const manager = createManager();

    manager.setEditable(true);

    expect(manager.canEdit()).toBe(false);

    expect(() => {
      manager.insertText(0, "Hello");
    }).toThrow();
  });

  it("enables editing after synchronization", () => {
    const manager = createEditableManager();

    expect(manager.canEdit()).toBe(true);
  });

  it("prevents editing when permission is revoked", () => {
    const manager = createEditableManager();

    manager.setEditable(false);

    expect(manager.canEdit()).toBe(false);

    expect(() => {
      manager.insertText(0, "Hello");
    }).toThrow();
  });

  /* ========================================
     Local Code Editing
  ======================================== */

  it("inserts local source code", () => {
    const manager = createEditableManager();

    manager.insertText(
      0,
      'print("Hello World")',
    );

    expect(manager.getContent()).toBe(
      'print("Hello World")',
    );
  });

  it("deletes local source code", () => {
    const manager = createEditableManager();

    manager.insertText(0, "Hello World");

    manager.deleteText(5, 6);

    expect(manager.getContent()).toBe("Hello");
  });

  it("rejects invalid insertion positions", () => {
    const manager = createEditableManager();

    expect(() => {
      manager.insertText(-1, "Hello");
    }).toThrow();

    expect(() => {
      manager.insertText(100, "Hello");
    }).toThrow();

    expect(manager.getContent()).toBe("");
  });

  it("rejects invalid deletion ranges", () => {
    const manager = createEditableManager();

    manager.insertText(0, "Hello");

    expect(() => {
      manager.deleteText(0, 100);
    }).toThrow();

    expect(() => {
      manager.deleteText(-1, 2);
    }).toThrow();

    expect(manager.getContent()).toBe("Hello");
  });

  /* ========================================
     Local Update Events
  ======================================== */

  it("emits binary updates for local changes", () => {
    const onLocalUpdate = vi.fn();

    const manager = createEditableManager({
      onLocalUpdate,
    });

    manager.insertText(0, "Hello");

    expect(onLocalUpdate).toHaveBeenCalledTimes(1);

    const update =
      onLocalUpdate.mock.calls[0][0];

    expect(update).toBeInstanceOf(Uint8Array);

    expect(update.byteLength).toBeGreaterThan(0);
  });

  it("notifies listeners when content changes", () => {
    const onContentChange = vi.fn();

    const manager = createEditableManager({
      onContentChange,
    });

    manager.insertText(0, "Hello");

    expect(onContentChange).toHaveBeenCalledWith(
      "Hello",
      expect.objectContaining({
        characters: 5,
        lines: 1,
        bytes: 5,
      }),
    );
  });

  /* ========================================
     Remote Synchronization
  ======================================== */

  it("applies a remote binary update", () => {
    const onLocalUpdate = vi.fn();

    const mentor = createEditableManager({
      onLocalUpdate,
    });

    const student = createManager();

    mentor.insertText(
      0,
      'print("Mentor")',
    );

    const update =
      onLocalUpdate.mock.calls[0][0];

    student.applyRemoteUpdate(update);

    expect(student.getContent()).toBe(
      mentor.getContent(),
    );
  });

  it("does not broadcast remote updates again", () => {
    const mentorUpdate = vi.fn();

    const studentUpdate = vi.fn();

    const mentor = createEditableManager({
      onLocalUpdate: mentorUpdate,
    });

    const student = createEditableManager({
      onLocalUpdate: studentUpdate,
    });

    mentor.insertText(0, "Shared code");

    student.applyRemoteUpdate(
      mentorUpdate.mock.calls[0][0],
    );

    expect(student.getContent()).toBe(
      "Shared code",
    );

    expect(studentUpdate).not.toHaveBeenCalled();
  });

  it("applies a complete synchronization state", () => {
    const mentor = createEditableManager();

    const student = createManager();

    mentor.insertText(
      0,
      "def hello():\n    return True",
    );

    student.applySynchronizationState(
      mentor.getDocumentState(),
    );

    expect(student.getContent()).toBe(
      mentor.getContent(),
    );

    expect(student.isSynchronized()).toBe(true);

    expect(student.canEdit()).toBe(false);
  });

  /* ========================================
     State Vector Synchronization
  ======================================== */

  it("generates a valid state vector", () => {
    const manager = createEditableManager();

    manager.insertText(0, "Hello");

    const stateVector =
      manager.getStateVector();

    expect(stateVector).toBeInstanceOf(
      Uint8Array,
    );

    expect(
      stateVector.byteLength,
    ).toBeGreaterThan(0);
  });

  it("generates an encoded document state", () => {
    const manager = createEditableManager();

    manager.insertText(0, "Hello");

    expect(
      manager.getEncodedDocumentState(),
    ).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
  });

  it("synchronizes differential updates", () => {
    const mentor = createEditableManager();

    const student = createManager();

    mentor.insertText(0, "Hello");

    student.applySynchronizationState(
      mentor.getDocumentState(),
    );

    mentor.insertText(5, " World");

    const differentialUpdate =
      mentor.getDifferentialUpdate(
        student.getStateVector(),
      );

    student.applySynchronizationState(
      differentialUpdate,
    );

    expect(student.getContent()).toBe(
      "Hello World",
    );
  });

  /* ========================================
     Concurrent Editing
  ======================================== */

  it("converges after concurrent mentor and student edits", () => {
    const mentor = createEditableManager();

    const student = createEditableManager();

    mentor.insertText(0, "# Shared code\n");

    student.applySynchronizationState(
      mentor.getDocumentState(),
    );

    const mentorVector =
      mentor.getStateVector();

    const studentVector =
      student.getStateVector();

    mentor.insertText(
      mentor.getContent().length,
      'print("Mentor")\n',
    );

    student.insertText(
      student.getContent().length,
      'print("Student")\n',
    );

    const mentorUpdate =
      mentor.getDifferentialUpdate(
        studentVector,
      );

    const studentUpdate =
      student.getDifferentialUpdate(
        mentorVector,
      );

    mentor.applyRemoteUpdate(studentUpdate);

    student.applyRemoteUpdate(mentorUpdate);

    expect(mentor.getContent()).toBe(
      student.getContent(),
    );

    expect(mentor.getContent()).toContain(
      'print("Mentor")',
    );

    expect(mentor.getContent()).toContain(
      'print("Student")',
    );
  });

  /* ========================================
     Duplicate Update Protection
  ======================================== */

  it("does not duplicate an already applied update", () => {
    const mentor = createEditableManager();

    const student = createManager();

    mentor.insertText(0, "Hello");

    const state = mentor.getDocumentState();

    student.applySynchronizationState(state);

    student.applySynchronizationState(state);

    expect(student.getContent()).toBe("Hello");
  });

  /* ========================================
     Source Code Validation
  ======================================== */

  it("rejects source code containing null characters", () => {
    const manager = createEditableManager();

    expect(() => {
      manager.insertText(0, "Hello\0World");
    }).toThrow();

    expect(manager.getContent()).toBe("");
  });

  it("rejects source code exceeding character limits", () => {
    const manager = createEditableManager();

    const oversizedContent = "a".repeat(
      COLLABORATION_CONFIG.MAX_DOCUMENT_CHARACTERS + 1,
    );

    expect(() => {
      manager.insertText(
        0,
        oversizedContent,
      );
    }).toThrow();

    expect(manager.getContent()).toBe("");
  });

  it("rejects source code exceeding line limits", () => {
    const manager = createEditableManager();

    const oversizedContent = "\n".repeat(
      COLLABORATION_CONFIG.MAX_DOCUMENT_LINES,
    );

    expect(() => {
      manager.insertText(
        0,
        oversizedContent,
      );
    }).toThrow();

    expect(manager.getContent()).toBe("");
  });

  /* ========================================
     Document Statistics
  ======================================== */

  it("calculates source code statistics", () => {
    const manager = createEditableManager();

    manager.insertText(0, "Hello\nWorld");

    expect(manager.getStatistics()).toEqual(
      expect.objectContaining({
        characters: 11,
        lines: 2,
        bytes: 11,
      }),
    );
  });

  /* ========================================
     Resource Cleanup
  ======================================== */

  it("disables editing after destruction", () => {
    const manager = createEditableManager();

    manager.destroy();

    expect(manager.canEdit()).toBe(false);

    expect(manager.isSynchronized()).toBe(false);
  });

  it("rejects document operations after destruction", () => {
    const manager = createEditableManager();

    manager.destroy();

    expect(() => {
      manager.getContent();
    }).toThrow();

    expect(() => {
      manager.insertText(0, "Hello");
    }).toThrow();
  });

  it("supports repeated cleanup safely", () => {
    const manager = createManager();

    expect(() => {
      manager.destroy();

      manager.destroy();
    }).not.toThrow();
  });
});
