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
  CollaborationSync,
} from "./collaborationSync";

import {
  CODE_SYNC_CONFIG,
  COLLABORATION_CONFIG,
  COLLABORATION_EVENTS,
} from "../../types/collaboration";

import type {
  CodeSyncResponse,
  CodeSyncChunk,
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

const SYNC_ID =
  "33333333-3333-4333-8333-333333333333";

const USER_ID =
  "44444444-4444-4444-8444-444444444444";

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

    requestId: string | null,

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
   Synchronization Package Helper
========================================== */

async function createSyncPackage(
  content = 'print("Hello World")',
) {
  const document = new Y.Doc();

  try {
    const text = document.getText(
      COLLABORATION_CONFIG.DOCUMENT_ROOT,
    );

    text.insert(0, content);

    const state =
      Y.encodeStateAsUpdate(document);

    const stateVector =
      Y.encodeStateVector(document);

    const checksum =
      await calculateChecksum(state);

    const totalChunks = Math.ceil(
      state.byteLength /
        CODE_SYNC_CONFIG.MAX_CHUNK_BYTES,
    );

    const metadata: CodeSyncResponse = {
      sync_id: SYNC_ID,

      document_id: DOCUMENT_ID,

      session_id: SESSION_ID,

      programming_language: "python",

      file_name: "main.py",

      version:
        COLLABORATION_CONFIG.DOCUMENT_VERSION,

      revision: 1,

      sequence: 1,

      update_format: "yjs-v1",

      state_vector:
        encodeBase64(stateVector),

      full_sync: true,

      total_chunks: totalChunks,

      total_size_bytes: state.byteLength,

      checksum,

      server_time: new Date().toISOString(),
    };

    const chunks: CodeSyncChunk[] = [];

    for (
      let index = 0;
      index < totalChunks;
      index++
    ) {
      const start =
        index *
        CODE_SYNC_CONFIG.MAX_CHUNK_BYTES;

      const end = Math.min(
        start +
          CODE_SYNC_CONFIG.MAX_CHUNK_BYTES,

        state.byteLength,
      );

      chunks.push({
        sync_id: SYNC_ID,

        document_id: DOCUMENT_ID,

        chunk_index: index,

        total_chunks: totalChunks,

        data: encodeBase64(
          state.slice(start, end),
        ),
      });
    }

    return {
      metadata,
      chunks,
      content,
    };
  } finally {
    document.destroy();
  }
}

/* ==========================================
   Synchronization Tests
========================================== */

describe("CollaborationSync", () => {
  const managers: CollaborationManager[] = [];

  const controllers: CollaborationSync[] = [];

  /* ========================================
     Create Test Environment
  ======================================== */

  function createEnvironment() {
    const socket = new MockSessionSocket();

    const manager =
      new CollaborationManager();

    const onStatusChange = vi.fn();

    const onProgress = vi.fn();

    const onSynchronized = vi.fn();

    const onError = vi.fn();

    const sync = new CollaborationSync({
      sessionId: SESSION_ID,

      socket: socket.asSocket(),

      manager,

      documentId: DOCUMENT_ID,

      onStatusChange,

      onProgress,

      onSynchronized,

      onError,
    });

    managers.push(manager);

    controllers.push(sync);

    return {
      socket,
      manager,
      sync,
      onStatusChange,
      onProgress,
      onSynchronized,
      onError,
    };
  }

  /* ========================================
     Get Current Request ID
  ======================================== */

  function getRequestId(
    socket: MockSessionSocket,
  ): string {
    const calls = socket.send.mock.calls;

    const latestCall =
      calls[calls.length - 1];

    const requestId = latestCall?.[2];

    if (!requestId) {
      throw new Error(
        "Synchronization request ID is missing.",
      );
    }

    return requestId;
  }

  /* ========================================
     Send Synchronization Package
  ======================================== */

  async function sendSyncPackage(
    socket: MockSessionSocket,

    content = 'print("Hello World")',
  ) {
    const packet =
      await createSyncPackage(content);

    const requestId =
      getRequestId(socket);

    socket.emit(
      COLLABORATION_EVENTS.SYNC_RESPONSE,

      { ...packet.metadata },

      requestId,
    );

    for (const chunk of packet.chunks) {
      socket.emit(
        COLLABORATION_EVENTS.SYNC_CHUNK,

        { ...chunk },

        requestId,
      );
    }

    return packet;
  }

  /* ========================================
     Cleanup
  ======================================== */

  afterEach(() => {
    for (const sync of controllers) {
      sync.destroy();
    }

    for (const manager of managers) {
      manager.destroy();
    }

    controllers.length = 0;

    managers.length = 0;

    vi.useRealTimers();
  });

  /* ========================================
     Initialization
  ======================================== */

  it("starts with idle synchronization status", () => {
    const { sync } = createEnvironment();

    expect(sync.getStatus()).toBe("idle");

    expect(sync.getDocumentId()).toBe(
      DOCUMENT_ID,
    );

    expect(sync.getRevision()).toBe(0);

    expect(sync.getSequence()).toBe(0);

    expect(sync.isSynchronized()).toBe(false);
  });

  it("subscribes to WebSocket messages", () => {
    const { sync, socket } =
      createEnvironment();

    sync.start();

    expect(socket.getListenerCount()).toBe(1);
  });

  it("does not create duplicate subscriptions", () => {
    const { sync, socket } =
      createEnvironment();

    sync.start();

    sync.start();

    expect(socket.getListenerCount()).toBe(1);
  });

  /* ========================================
     Synchronization Requests
  ======================================== */

  it("sends a synchronization request", () => {
    const { sync, socket } =
      createEnvironment();

    sync.synchronize();

    expect(socket.send).toHaveBeenCalledWith(
      COLLABORATION_EVENTS.SYNC_REQUEST,

      expect.objectContaining({
        document_id: DOCUMENT_ID,

        last_known_sequence: 0,

        last_known_revision: 0,

        update_format: "yjs-v1",

        state_vector: expect.any(String),
      }),

      expect.any(String),
    );

    expect(sync.getStatus()).toBe("syncing");
  });

  it("disables editing during synchronization", () => {
    const { sync, manager } =
      createEnvironment();

    manager.setSynchronized(true);

    manager.setEditable(true);

    expect(manager.canEdit()).toBe(true);

    sync.synchronize();

    expect(manager.canEdit()).toBe(false);

    expect(manager.isSynchronized()).toBe(
      false,
    );
  });

  it("does not send requests while disconnected", () => {
    const { sync, socket } =
      createEnvironment();

    socket.setConnected(false);

    sync.synchronize();

    expect(socket.send).not.toHaveBeenCalled();

    expect(sync.getStatus()).toBe(
      "out_of_sync",
    );
  });

  /* ========================================
     Successful Synchronization
  ======================================== */

  it("synchronizes source code successfully", async () => {
    const {
      sync,
      socket,
      manager,
      onSynchronized,
    } = createEnvironment();

    sync.synchronize();

    const packet =
      await sendSyncPackage(socket);

    await vi.waitFor(() => {
      expect(sync.getStatus()).toBe("synced");
    });

    expect(manager.getContent()).toBe(
      packet.content,
    );

    expect(sync.isSynchronized()).toBe(true);

    expect(onSynchronized).toHaveBeenCalledWith(
      expect.objectContaining({
        document_id: DOCUMENT_ID,
        revision: 1,
        sequence: 1,
      }),
    );
  });

  it("updates revision and sequence after synchronization", async () => {
    const { sync, socket } =
      createEnvironment();

    sync.synchronize();

    await sendSyncPackage(socket);

    await vi.waitFor(() => {
      expect(sync.getRevision()).toBe(1);

      expect(sync.getSequence()).toBe(1);
    });
  });

  it("reports synchronization progress", async () => {
    const {
      sync,
      socket,
      onProgress,
    } = createEnvironment();

    sync.synchronize();

    await sendSyncPackage(socket);

    await vi.waitFor(() => {
      expect(onProgress).toHaveBeenCalledWith(
        100,
      );
    });

    expect(onProgress).toHaveBeenCalledWith(0);
  });

  it("keeps editing disabled after synchronization", async () => {
    const {
      sync,
      socket,
      manager,
    } = createEnvironment();

    sync.synchronize();

    await sendSyncPackage(socket);

    await vi.waitFor(() => {
      expect(sync.isSynchronized()).toBe(true);
    });

    expect(manager.canEdit()).toBe(false);
  });

  it("assembles multiple synchronization chunks", async () => {
    const {
      sync,
      socket,
      manager,
    } = createEnvironment();

    const content = "a".repeat(70_000);

    sync.synchronize();

    const packet =
      await sendSyncPackage(
        socket,
        content,
      );

    expect(
      packet.chunks.length,
    ).toBeGreaterThan(1);

    await vi.waitFor(() => {
      expect(sync.isSynchronized()).toBe(true);
    });

    expect(manager.getContent()).toBe(content);
  });

  /* ========================================
     Message Validation
  ======================================== */

  it("ignores responses with an unrelated request ID", async () => {
    const {
      sync,
      socket,
      onSynchronized,
    } = createEnvironment();

    sync.synchronize();

    const packet =
      await createSyncPackage();

    socket.emit(
      COLLABORATION_EVENTS.SYNC_RESPONSE,

      { ...packet.metadata },

      crypto.randomUUID(),
    );

    expect(sync.getStatus()).toBe("syncing");

    expect(
      onSynchronized,
    ).not.toHaveBeenCalled();
  });

  it("ignores responses from another session", async () => {
    const {
      sync,
      socket,
      onSynchronized,
    } = createEnvironment();

    sync.synchronize();

    const packet =
      await createSyncPackage();

    socket.emit(
      COLLABORATION_EVENTS.SYNC_RESPONSE,

      { ...packet.metadata },

      getRequestId(socket),

      crypto.randomUUID(),
    );

    expect(sync.getStatus()).toBe("syncing");

    expect(
      onSynchronized,
    ).not.toHaveBeenCalled();
  });

  it("rejects mismatched document identifiers", async () => {
    const {
      sync,
      socket,
      onError,
    } = createEnvironment();

    sync.synchronize();

    const packet =
      await createSyncPackage();

    socket.emit(
      COLLABORATION_EVENTS.SYNC_RESPONSE,

      {
        ...packet.metadata,

        document_id: crypto.randomUUID(),
      },

      getRequestId(socket),
    );

    expect(onError).toHaveBeenCalledWith(
      expect.any(Error),
    );

    expect(sync.isSynchronized()).toBe(false);
  });

  it("rejects invalid synchronization formats", async () => {
    const {
      sync,
      socket,
      onError,
    } = createEnvironment();

    sync.synchronize();

    const packet =
      await createSyncPackage();

    socket.emit(
      COLLABORATION_EVENTS.SYNC_RESPONSE,

      {
        ...packet.metadata,

        update_format: "invalid-format",
      },

      getRequestId(socket),
    );

    expect(onError).toHaveBeenCalled();

    expect(sync.isSynchronized()).toBe(false);
  });

  it("rejects chunks received before metadata", async () => {
    const {
      sync,
      socket,
      onError,
    } = createEnvironment();

    sync.synchronize();

    const packet =
      await createSyncPackage();

    socket.emit(
      COLLABORATION_EVENTS.SYNC_CHUNK,

      { ...packet.chunks[0] },

      getRequestId(socket),
    );

    expect(onError).toHaveBeenCalled();

    expect(sync.isSynchronized()).toBe(false);
  });

  it("rejects synchronization checksum mismatches", async () => {
    const {
      sync,
      socket,
      manager,
      onError,
    } = createEnvironment();

    sync.synchronize();

    const packet =
      await createSyncPackage();

    const requestId =
      getRequestId(socket);

    socket.emit(
      COLLABORATION_EVENTS.SYNC_RESPONSE,

      {
        ...packet.metadata,

        checksum: "0".repeat(64),
      },

      requestId,
    );

    for (const chunk of packet.chunks) {
      socket.emit(
        COLLABORATION_EVENTS.SYNC_CHUNK,

        { ...chunk },

        requestId,
      );
    }

    await vi.waitFor(() => {
      expect(onError).toHaveBeenCalled();
    });

    expect(sync.isSynchronized()).toBe(false);

    expect(manager.getContent()).toBe("");
  });

  /* ========================================
     Timeout And Retry
  ======================================== */

  it("reports synchronization timeout", () => {
    vi.useFakeTimers();

    const {
      sync,
      onError,
    } = createEnvironment();

    sync.synchronize();

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.TIMEOUT_MS,
    );

    expect(onError).toHaveBeenCalledWith(
      expect.any(Error),
    );

    expect(sync.getStatus()).toBe(
      "out_of_sync",
    );
  });

  it("retries recoverable synchronization failures", () => {
    vi.useFakeTimers();

    const {
      sync,
      socket,
    } = createEnvironment();

    sync.synchronize();

    socket.emit(
      COLLABORATION_EVENTS.ERROR,

      {
        message: "Temporary server error",

        recoverable: true,
      },

      getRequestId(socket),
    );

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.RETRY_INTERVAL_MS,
    );

    expect(socket.send).toHaveBeenCalledTimes(2);

    expect(sync.getStatus()).toBe("syncing");
  });

  it("stops after reaching the retry limit", () => {
    vi.useFakeTimers();

    const {
      sync,
      socket,
    } = createEnvironment();

    sync.synchronize();

    for (
      let index = 0;
      index <= CODE_SYNC_CONFIG.MAX_RETRIES;
      index++
    ) {
      socket.emit(
        COLLABORATION_EVENTS.ERROR,

        {
          message: "Temporary server error",

          recoverable: true,
        },

        getRequestId(socket),
      );

      vi.advanceTimersByTime(
        CODE_SYNC_CONFIG.RETRY_INTERVAL_MS,
      );
    }

    expect(sync.getStatus()).toBe("failed");

    expect(socket.send).toHaveBeenCalledTimes(
      CODE_SYNC_CONFIG.MAX_RETRIES + 1,
    );
  });

  it("does not retry non-recoverable failures", () => {
    vi.useFakeTimers();

    const {
      sync,
      socket,
    } = createEnvironment();

    sync.synchronize();

    socket.emit(
      COLLABORATION_EVENTS.ERROR,

      {
        message: "Permission denied",

        recoverable: false,
      },

      getRequestId(socket),
    );

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.RETRY_INTERVAL_MS,
    );

    expect(sync.getStatus()).toBe("failed");

    expect(socket.send).toHaveBeenCalledTimes(1);
  });

  /* ========================================
     Disconnection And Reconnection
  ======================================== */

  it("marks the document out of sync on disconnection", () => {
    const {
      sync,
      socket,
      manager,
    } = createEnvironment();

    sync.synchronize();

    socket.setConnected(false);

    sync.markDisconnected();

    expect(sync.getStatus()).toBe(
      "out_of_sync",
    );

    expect(manager.canEdit()).toBe(false);

    expect(sync.isSynchronized()).toBe(false);
  });

  it("requests synchronization after reconnection", () => {
    const {
      sync,
      socket,
    } = createEnvironment();

    sync.synchronize();

    socket.setConnected(false);

    sync.markDisconnected();

    socket.setConnected(true);

    sync.reconnect();

    expect(socket.send).toHaveBeenCalledTimes(2);

    expect(sync.getStatus()).toBe("syncing");
  });

  it("cancels pending retries on disconnection", () => {
    vi.useFakeTimers();

    const {
      sync,
      socket,
    } = createEnvironment();

    sync.synchronize();

    socket.emit(
      COLLABORATION_EVENTS.ERROR,

      {
        message: "Temporary failure",

        recoverable: true,
      },

      getRequestId(socket),
    );

    socket.setConnected(false);

    sync.markDisconnected();

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.RETRY_INTERVAL_MS,
    );

    expect(socket.send).toHaveBeenCalledTimes(1);
  });

  /* ========================================
     Resource Cleanup
  ======================================== */

  it("removes WebSocket subscriptions on destruction", () => {
    const {
      sync,
      socket,
    } = createEnvironment();

    sync.start();

    expect(socket.getListenerCount()).toBe(1);

    sync.destroy();

    expect(socket.getListenerCount()).toBe(0);

    expect(sync.getStatus()).toBe("idle");
  });

  it("cancels synchronization timers on destruction", () => {
    vi.useFakeTimers();

    const {
      sync,
      onError,
    } = createEnvironment();

    sync.synchronize();

    sync.destroy();

    vi.advanceTimersByTime(
      CODE_SYNC_CONFIG.TIMEOUT_MS * 2,
    );

    expect(onError).not.toHaveBeenCalled();
  });

  it("supports repeated destruction safely", () => {
    const { sync } = createEnvironment();

    expect(() => {
      sync.destroy();

      sync.destroy();
    }).not.toThrow();
  });
});