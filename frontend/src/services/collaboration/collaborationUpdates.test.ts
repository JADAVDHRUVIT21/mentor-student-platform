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
  CollaborationUpdates,
} from "./collaborationUpdates";

import {
  CODE_SYNC_CONFIG,
  COLLABORATION_CONFIG,
  COLLABORATION_EVENTS,
} from "../../types/collaboration";

import type {
  CodeUpdateResponse,
  CodeUpdateAcknowledgement,
} from "../../types/collaboration";

import type {
  SessionSocket,
  SessionSocketMessage,
} from "../realtime/sessionSocket";

import {
  encodeBase64,
  calculateChecksum,
} from "../../utils/collaborationBinary";

/* ==========================================
   Test Constants
========================================== */

const SESSION_ID =
  "11111111-1111-4111-8111-111111111111";

const DOCUMENT_ID =
  "22222222-2222-4222-8222-222222222222";

const USER_ID =
  "33333333-3333-4333-8333-333333333333";

/* ==========================================
   Mock WebSocket
========================================== */

class MockSessionSocket {
  private connected = true;

  private listeners = new Set<
    (message: SessionSocketMessage) => void
  >();

  isConnected = vi.fn(
    () => this.connected,
  );

  send = vi.fn(
    (
      _type: string,

      _payload: Record<string, unknown> = {},

      requestId = crypto.randomUUID(),
    ): string => requestId,
  );

  subscribe = vi.fn(
    (
      listener: (
        message: SessionSocketMessage,
      ) => void,
    ) => {
      this.listeners.add(listener);

      return () => {
        this.listeners.delete(listener);
      };
    },
  );

  setConnected(value: boolean): void {
    this.connected = value;
  }

  getListenerCount(): number {
    return this.listeners.size;
  }

  emit(
    type: string,

    payload: Record<string, unknown>,

    requestId: string | null = null,

    sessionId = SESSION_ID,
  ): void {
    const message: SessionSocketMessage = {
      version: "1.0",

      id: crypto.randomUUID(),

      type,

      session_id: sessionId,

      sender_id: USER_ID,

      request_id: requestId,

      timestamp: new Date().toISOString(),

      payload,
    };

    for (const listener of [
      ...this.listeners,
    ]) {
      listener(message);
    }
  }

  asSocket(): SessionSocket {
    return this as unknown as SessionSocket;
  }
}

/* ==========================================
   Create Real Yjs Update
========================================== */

function createBinaryUpdate(
  content = "Hello World",
): Uint8Array {
  const document = new Y.Doc();

  try {
    document
      .getText(
        COLLABORATION_CONFIG.DOCUMENT_ROOT,
      )
      .insert(0, content);

    return Y.encodeStateAsUpdate(document);
  } finally {
    document.destroy();
  }
}

/* ==========================================
   Remote Update Helper
========================================== */

async function createRemoteUpdate(
  content = "Remote code",

  sequence = 1,

  revision = 1,
): Promise<CodeUpdateResponse> {
  const update =
    createBinaryUpdate(content);

  return {
    document_id: DOCUMENT_ID,

    session_id: SESSION_ID,

    client_update_id: crypto.randomUUID(),

    actor_id: USER_ID,

    sequence,

    revision,

    update: encodeBase64(update),

    update_format: "yjs-v1",

    source: "client",

    checksum:
      await calculateChecksum(update),

    created_at: new Date().toISOString(),
  };
}

/* ==========================================
   Collaboration Update Tests
========================================== */

describe("CollaborationUpdates", () => {
  const managers: CollaborationManager[] = [];

  const queues: CollaborationUpdates[] = [];

  /* ========================================
     Test Environment
  ======================================== */

  function createEnvironment() {
    const socket = new MockSessionSocket();

    const onPendingChange = vi.fn();

    const onSaveStatusChange = vi.fn();

    const onRevisionChange = vi.fn();

    const onResyncRequired = vi.fn();

    const onError = vi.fn();

    let updates: CollaborationUpdates;

    const manager = new CollaborationManager({
      onLocalUpdate: (update) => {
        updates.enqueue(update);
      },
    });

    updates = new CollaborationUpdates({
      sessionId: SESSION_ID,

      socket: socket.asSocket(),

      manager,

      onPendingChange,

      onSaveStatusChange,

      onRevisionChange,

      onResyncRequired,

      onError,
    });

    managers.push(manager);

    queues.push(updates);

    return {
      socket,
      manager,
      updates,
      onPendingChange,
      onSaveStatusChange,
      onRevisionChange,
      onResyncRequired,
      onError,
    };
  }

  async function createReadyEnvironment() {
    const environment =
      createEnvironment();

    environment.updates.beginSynchronization();

    await environment.updates.completeSynchronization(
      DOCUMENT_ID,

      0,

      0,
    );

    environment.manager.setSynchronized(true);

    environment.manager.setEditable(true);

    return environment;
  }

  /* ========================================
     Acknowledgement Helpers
  ======================================== */

  function getLatestRequest(
    socket: MockSessionSocket,
  ): {
    type: string;
    payload: Record<string, unknown>;
    requestId: string;
  } {
    const calls = socket.send.mock.calls;
    const latest = calls[calls.length - 1];

    if (!latest) {
      throw new Error(
        "No update request has been sent.",
      );
    }

    const [type, payload, requestId] = latest;

    if (payload === undefined) {
      throw new Error(
        "Update request payload is missing.",
      );
    }

    if (typeof requestId !== "string" || !requestId) {
      throw new Error(
        "Update request ID is missing.",
      );
    }

    return {
      type,
      payload,
      requestId,
    };
  }

  function acknowledge(
    socket: MockSessionSocket,

    sequence = 1,

    revision = 1,

    duplicate = false,
  ): void {
    const request =
      getLatestRequest(socket);

    const payload: CodeUpdateAcknowledgement = {
      document_id: DOCUMENT_ID,

      client_update_id: String(
        request.payload.client_update_id,
      ),

      sequence,

      revision,

      accepted: true,

      duplicate,

      persisted: true,

      saved_at: new Date().toISOString(),
    };

    socket.emit(
      COLLABORATION_EVENTS.UPDATE_ACK,

      { ...payload },

      request.requestId,
    );
  }

  /* ========================================
     Cleanup
  ======================================== */

  afterEach(() => {
    for (const updates of queues) {
      updates.destroy();
    }

    for (const manager of managers) {
      manager.destroy();
    }

    queues.length = 0;

    managers.length = 0;

    vi.useRealTimers();
  });

  /* ========================================
     Initialization
  ======================================== */

  it("starts with an empty pending queue", () => {
    const { updates } =
      createEnvironment();

    expect(updates.getPendingCount()).toBe(0);

    expect(updates.getPendingBytes()).toBe(0);

    expect(updates.hasPendingUpdates()).toBe(false);

    expect(updates.getRevision()).toBe(0);

    expect(updates.getSequence()).toBe(0);

    expect(updates.getSaveStatus()).toBe("saved");
  });

  it("subscribes to WebSocket messages", () => {
    const { updates, socket } =
      createEnvironment();

    updates.start();

    expect(socket.getListenerCount()).toBe(1);
  });

  it("prevents duplicate subscriptions", () => {
    const { updates, socket } =
      createEnvironment();

    updates.start();

    updates.start();

    expect(socket.getListenerCount()).toBe(1);
  });

  /* ========================================
     Synchronization Lifecycle
  ======================================== */

  it("rejects local updates before synchronization", () => {
    const { updates } =
      createEnvironment();

    expect(() => {
      updates.enqueue(
        createBinaryUpdate(),
      );
    }).toThrow();

    expect(updates.getPendingCount()).toBe(0);
  });

  it("initializes revision and sequence from synchronization", async () => {
    const {
      updates,
      onRevisionChange,
    } = createEnvironment();

    updates.beginSynchronization();

    await updates.completeSynchronization(
      DOCUMENT_ID,

      5,

      10,
    );

    expect(updates.getRevision()).toBe(5);

    expect(updates.getSequence()).toBe(10);

    expect(onRevisionChange).toHaveBeenCalledWith(
      5,

      10,
    );
  });

  it("rejects synchronization revision regression", async () => {
    const { updates } =
      createEnvironment();

    await updates.completeSynchronization(
      DOCUMENT_ID,

      5,

      5,
    );

    await expect(
      updates.completeSynchronization(
        DOCUMENT_ID,

        4,

        4,
      ),
    ).rejects.toThrow();
  });

  it("rejects reuse for another document", async () => {
    const { updates } =
      await createReadyEnvironment();

    await expect(
      updates.completeSynchronization(
        crypto.randomUUID(),

        1,

        1,
      ),
    ).rejects.toThrow();
  });

  /* ========================================
     Local Update Queue
  ======================================== */

  it("queues a local binary update", async () => {
    const { updates } =
      await createReadyEnvironment();

    const update =
      createBinaryUpdate();

    const clientUpdateId =
      updates.enqueue(update);

    expect(clientUpdateId).toBeTruthy();

    expect(updates.getPendingCount()).toBe(1);

    expect(updates.getPendingBytes()).toBe(
      update.byteLength,
    );

    expect(updates.hasPendingUpdates()).toBe(true);
  });

  it("sends a local update using the WebSocket", async () => {
    const {
      updates,
      socket,
    } = await createReadyEnvironment();

    const update =
      createBinaryUpdate();

    const clientUpdateId =
      updates.enqueue(update);

    expect(socket.send).toHaveBeenCalledWith(
      COLLABORATION_EVENTS.UPDATE,

      expect.objectContaining({
        document_id: DOCUMENT_ID,

        client_update_id: clientUpdateId,

        update: encodeBase64(update),

        update_format: "yjs-v1",

        base_revision: 0,
      }),

      expect.any(String),
    );
  });

  it("queues changes emitted by the Yjs manager", async () => {
    const {
      manager,
      updates,
      socket,
    } = await createReadyEnvironment();

    manager.insertText(
      0,

      'print("Hello")',
    );

    expect(updates.getPendingCount()).toBe(1);

    expect(socket.send).toHaveBeenCalledTimes(1);
  });

  it("reports pending update changes", async () => {
    const {
      updates,
      onPendingChange,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    expect(onPendingChange).toHaveBeenCalledWith(1);
  });

  it("reports unsaved and saving states", async () => {
    const {
      updates,
      onSaveStatusChange,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    expect(onSaveStatusChange).toHaveBeenCalledWith(
      "unsaved",
    );

    expect(onSaveStatusChange).toHaveBeenCalledWith(
      "saving",
    );

    expect(updates.getSaveStatus()).toBe("saving");
  });

  it("rejects new updates while disconnected", async () => {
    const {
      updates,
      socket,
    } = await createReadyEnvironment();

    socket.setConnected(false);

    expect(() => {
      updates.enqueue(
        createBinaryUpdate(),
      );
    }).toThrow();

    expect(updates.getPendingCount()).toBe(0);
  });

  it("rejects empty binary updates", async () => {
    const { updates } =
      await createReadyEnvironment();

    expect(() => {
      updates.enqueue(
        new Uint8Array(),
      );
    }).toThrow();
  });

  /* ========================================
     Persistent Acknowledgements
  ======================================== */

  it("removes a persistently acknowledged update", async () => {
    const {
      updates,
      socket,
      onPendingChange,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    acknowledge(socket);

    expect(updates.getPendingCount()).toBe(0);

    expect(updates.getPendingBytes()).toBe(0);

    expect(updates.hasPendingUpdates()).toBe(false);

    expect(onPendingChange).toHaveBeenCalledWith(0);
  });

  it("updates revision and sequence after acknowledgement", async () => {
    const {
      updates,
      socket,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    acknowledge(
      socket,

      1,

      1,
    );

    expect(updates.getRevision()).toBe(1);

    expect(updates.getSequence()).toBe(1);
  });

  it("reports saved status after acknowledgement", async () => {
    const {
      updates,
      socket,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    acknowledge(socket);

    expect(updates.getSaveStatus()).toBe("saved");
  });

  it("sends only one pending update at a time", async () => {
    const {
      updates,
      socket,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate("First"),
    );

    updates.enqueue(
      createBinaryUpdate("Second"),
    );

    expect(updates.getPendingCount()).toBe(2);

    expect(socket.send).toHaveBeenCalledTimes(1);

    acknowledge(
      socket,

      1,

      1,
    );

    expect(socket.send).toHaveBeenCalledTimes(2);

    expect(updates.getPendingCount()).toBe(1);

    acknowledge(
      socket,

      2,

      2,
    );

    expect(updates.getPendingCount()).toBe(0);

    expect(updates.getSaveStatus()).toBe("saved");
  });

  it("accepts duplicate persistent acknowledgements", async () => {
    const {
      updates,
      socket,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    acknowledge(
      socket,

      1,

      1,

      true,
    );

    expect(updates.getPendingCount()).toBe(0);

    expect(updates.getSaveStatus()).toBe("saved");
  });

  it("ignores acknowledgements with unrelated request IDs", async () => {
    const {
      updates,
      socket,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    const request =
      getLatestRequest(socket);

    socket.emit(
      COLLABORATION_EVENTS.UPDATE_ACK,

      {
        document_id: DOCUMENT_ID,

        client_update_id:
          request.payload.client_update_id,

        sequence: 1,

        revision: 1,

        accepted: true,

        persisted: true,

        duplicate: false,
      },

      crypto.randomUUID(),
    );

    expect(updates.getPendingCount()).toBe(1);
  });

  it("rejects acknowledgements that are not persisted", async () => {
    const {
      updates,
      socket,
      onError,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    const request =
      getLatestRequest(socket);

    socket.emit(
      COLLABORATION_EVENTS.UPDATE_ACK,

      {
        document_id: DOCUMENT_ID,

        client_update_id:
          request.payload.client_update_id,

        sequence: 1,

        revision: 1,

        accepted: true,

        persisted: false,

        duplicate: false,
      },

      request.requestId,
    );

    expect(onError).toHaveBeenCalled();

    expect(updates.getPendingCount()).toBe(1);

    expect(updates.getSaveStatus()).toBe("failed");
  });

  it("requests resynchronization when acknowledgement has a sequence gap", async () => {
    const {
      updates,
      socket,
      onResyncRequired,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    acknowledge(
      socket,

      5,

      5,
    );

    expect(onResyncRequired).toHaveBeenCalled();

    expect(updates.getPendingCount()).toBe(0);
  });

  /* ========================================
     Remote Updates
  ======================================== */

  it("applies a valid remote code update", async () => {
    const {
      updates,
      socket,
      manager,
    } = await createReadyEnvironment();

    const remote =
      await createRemoteUpdate();

    socket.emit(
      COLLABORATION_EVENTS.UPDATE,

      { ...remote },
    );

    await vi.waitFor(() => {
      expect(manager.getContent()).toBe(
        "Remote code",
      );

      expect(updates.getSequence()).toBe(1);
    });

    expect(updates.getRevision()).toBe(1);

    expect(socket.send).not.toHaveBeenCalled();
  });

  it("does not apply duplicate remote updates twice", async () => {
    const {
      updates,
      socket,
      manager,
    } = await createReadyEnvironment();

    const remote =
      await createRemoteUpdate();

    socket.emit(
      COLLABORATION_EVENTS.UPDATE,

      { ...remote },
    );

    await vi.waitFor(() => {
      expect(updates.getSequence()).toBe(1);
    });

    socket.emit(
      COLLABORATION_EVENTS.UPDATE,

      { ...remote },
    );

    expect(manager.getContent()).toBe(
      "Remote code",
    );

    expect(updates.getSequence()).toBe(1);
  });

  it("ignores updates from another session", async () => {
    const {
      socket,
      manager,
      updates,
    } = await createReadyEnvironment();

    const remote =
      await createRemoteUpdate();

    const otherSession =
      crypto.randomUUID();

    socket.emit(
      COLLABORATION_EVENTS.UPDATE,

      {
        ...remote,

        session_id: otherSession,
      },

      null,

      otherSession,
    );

    expect(manager.getContent()).toBe("");

    expect(updates.getSequence()).toBe(0);
  });

  it("ignores updates for another document", async () => {
    const {
      socket,
      manager,
      updates,
    } = await createReadyEnvironment();

    const remote =
      await createRemoteUpdate();

    socket.emit(
      COLLABORATION_EVENTS.UPDATE,

      {
        ...remote,

        document_id: crypto.randomUUID(),
      },
    );

    expect(manager.getContent()).toBe("");

    expect(updates.getSequence()).toBe(0);
  });

  it("rejects remote updates with invalid checksums", async () => {
    const {
      socket,
      manager,
      onError,
      onResyncRequired,
    } = await createReadyEnvironment();

    const remote =
      await createRemoteUpdate();

    socket.emit(
      COLLABORATION_EVENTS.UPDATE,

      {
        ...remote,

        checksum: "0".repeat(64),
      },
    );

    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalled();

      expect(onResyncRequired).toHaveBeenCalled();
    });

    expect(manager.getContent()).toBe("");
  });

  it("requests resynchronization for remote sequence gaps", async () => {
    const {
      socket,
      onResyncRequired,
    } = await createReadyEnvironment();

    const remote =
      await createRemoteUpdate(
        "Missing earlier update",

        3,

        3,
      );

    socket.emit(
      COLLABORATION_EVENTS.UPDATE,

      { ...remote },
    );

    expect(onResyncRequired).toHaveBeenCalled();
  });

  it("buffers remote updates during synchronization", async () => {
    const {
      updates,
      socket,
      manager,
    } = createEnvironment();

    updates.beginSynchronization();

    const remote =
      await createRemoteUpdate();

    socket.emit(
      COLLABORATION_EVENTS.UPDATE,

      { ...remote },
    );

    expect(manager.getContent()).toBe("");

    await updates.completeSynchronization(
      DOCUMENT_ID,

      0,

      0,
    );

    expect(manager.getContent()).toBe(
      "Remote code",
    );

    expect(updates.getSequence()).toBe(1);
  });

  /* ========================================
     Retry Management
  ======================================== */

  it("retries an update after acknowledgement timeout", async () => {
    vi.useFakeTimers();

    const {
      updates,
      socket,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.ACK_TIMEOUT_MS,
    );

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.RETRY_INTERVAL_MS,
    );

    expect(socket.send).toHaveBeenCalledTimes(2);

    expect(updates.getPendingCount()).toBe(1);
  });

  it("preserves client update ID during retries", async () => {
    vi.useFakeTimers();

    const {
      updates,
      socket,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    const first =
      getLatestRequest(socket);

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.ACK_TIMEOUT_MS +
        CODE_SYNC_CONFIG.RETRY_INTERVAL_MS,
    );

    const second =
      getLatestRequest(socket);

    expect(
      second.payload.client_update_id,
    ).toBe(
      first.payload.client_update_id,
    );

    expect(second.requestId).not.toBe(
      first.requestId,
    );
  });

  it("retries recoverable server errors", async () => {
    vi.useFakeTimers();

    const {
      updates,
      socket,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    const request =
      getLatestRequest(socket);

    socket.emit(
      COLLABORATION_EVENTS.ERROR,

      {
        message: "Temporary server failure",

        recoverable: true,
      },

      request.requestId,
    );

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.RETRY_INTERVAL_MS,
    );

    expect(socket.send).toHaveBeenCalledTimes(2);
  });

  it("stops retrying after reaching the retry limit", async () => {
    vi.useFakeTimers();

    const {
      updates,
      socket,
      manager,
      onError,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    for (
      let index = 0;
      index <= CODE_SYNC_CONFIG.MAX_RETRIES;
      index++
    ) {
      vi.advanceTimersByTime(
        CODE_SYNC_CONFIG.ACK_TIMEOUT_MS,
      );

      vi.advanceTimersByTime(
        CODE_SYNC_CONFIG.RETRY_INTERVAL_MS,
      );
    }

    expect(updates.getSaveStatus()).toBe("failed");

    expect(updates.getPendingCount()).toBe(1);

    expect(manager.canEdit()).toBe(false);

    expect(onError).toHaveBeenCalled();

    expect(socket.send).toHaveBeenCalledTimes(
      CODE_SYNC_CONFIG.MAX_RETRIES + 1,
    );
  });

  it("does not retry non-recoverable errors", async () => {
    vi.useFakeTimers();

    const {
      updates,
      socket,
      manager,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    const request =
      getLatestRequest(socket);

    socket.emit(
      COLLABORATION_EVENTS.ERROR,

      {
        message: "Permission denied",

        recoverable: false,
      },

      request.requestId,
    );

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.RETRY_INTERVAL_MS,
    );

    expect(socket.send).toHaveBeenCalledTimes(1);

    expect(updates.getSaveStatus()).toBe("failed");

    expect(manager.canEdit()).toBe(false);
  });

  /* ========================================
     Disconnection And Recovery
  ======================================== */

  it("preserves pending updates during disconnection", async () => {
    const {
      updates,
      socket,
      manager,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    socket.setConnected(false);

    updates.markDisconnected();

    expect(updates.getPendingCount()).toBe(1);

    expect(updates.getSaveStatus()).toBe("unsaved");

    expect(manager.canEdit()).toBe(false);
  });

  it("resends pending updates after resynchronization", async () => {
    const {
      updates,
      socket,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    const first =
      getLatestRequest(socket);

    socket.setConnected(false);

    updates.markDisconnected();

    socket.setConnected(true);

    updates.beginSynchronization();

    await updates.completeSynchronization(
      DOCUMENT_ID,

      0,

      0,
    );

    const second =
      getLatestRequest(socket);

    expect(socket.send).toHaveBeenCalledTimes(2);

    expect(
      second.payload.client_update_id,
    ).toBe(
      first.payload.client_update_id,
    );

    acknowledge(socket);

    expect(updates.getPendingCount()).toBe(0);

    expect(updates.getSaveStatus()).toBe("saved");
  });

  it("cancels acknowledgement timers during disconnection", async () => {
    vi.useFakeTimers();

    const {
      updates,
      socket,
      onError,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    socket.setConnected(false);

    updates.markDisconnected();

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.ACK_TIMEOUT_MS * 2,
    );

    expect(socket.send).toHaveBeenCalledTimes(1);

    expect(onError).not.toHaveBeenCalled();

    expect(updates.getPendingCount()).toBe(1);
  });

  /* ========================================
     Resource Cleanup
  ======================================== */

  it("removes subscriptions when destroyed", () => {
    const {
      updates,
      socket,
    } = createEnvironment();

    updates.start();

    expect(socket.getListenerCount()).toBe(1);

    updates.destroy();

    expect(socket.getListenerCount()).toBe(0);
  });

  it("clears pending updates when destroyed", async () => {
    const { updates } =
      await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    updates.destroy();

    expect(updates.getPendingCount()).toBe(0);

    expect(updates.getPendingBytes()).toBe(0);
  });

  it("cancels timers when destroyed", async () => {
    vi.useFakeTimers();

    const {
      updates,
      socket,
      onError,
    } = await createReadyEnvironment();

    updates.enqueue(
      createBinaryUpdate(),
    );

    updates.destroy();

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.ACK_TIMEOUT_MS * 2,
    );

    expect(socket.send).toHaveBeenCalledTimes(1);

    expect(onError).not.toHaveBeenCalled();
  });

  it("rejects new updates after destruction", async () => {
    const { updates } =
      await createReadyEnvironment();

    updates.destroy();

    expect(() => {
      updates.enqueue(
        createBinaryUpdate(),
      );
    }).toThrow();
  });

  it("supports repeated destruction safely", () => {
    const { updates } =
      createEnvironment();

    expect(() => {
      updates.destroy();

      updates.destroy();
    }).not.toThrow();
  });
});