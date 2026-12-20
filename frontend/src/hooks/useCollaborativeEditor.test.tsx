import {
  act,
  renderHook,
  waitFor,
} from "@testing-library/react";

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
  useCollaborativeEditor,
} from "./useCollaborativeEditor";

import {
  initializeCodeDocument,
  downloadCodeDocument,
  saveCodeDocument,
} from "../api/collaboration";

import {
  COLLABORATION_CONFIG,
  COLLABORATION_EVENTS,
  CODE_SYNC_CONFIG,
  PARTICIPANT_CURSOR_COLORS,
} from "../types/collaboration";

import type {
  CodeDocumentDetailResponse,
  CodeDocumentSaveResponse,
  CodeDownloadResponse,
  CodeSyncResponse,
  CodeUpdateAcknowledgement,
  CollaborationPresenceResponse,
  CodeCursorUpdateResponse,
} from "../types/collaboration";

import type {
  SessionSocket,
  SessionSocketMessage,
  SessionSocketStatus,
} from "../services/realtime/sessionSocket";

import {
  calculateChecksum,
  encodeBase64,
} from "../utils/collaborationBinary";

/* ==========================================
   Mock REST API
========================================== */

import { downloadEditorSource } from "../utils/editorDownload";

vi.mock("../utils/editorDownload", () => ({ downloadEditorSource: vi.fn() }));

vi.mock("../api/collaboration", () => ({
  initializeCodeDocument: vi.fn(),

  saveCodeDocument: vi.fn(),
  downloadCodeDocument: vi.fn(),
}));

/* ==========================================
   Test Constants
========================================== */

const SESSION_ID =
  "11111111-1111-4111-8111-111111111111";

const DOCUMENT_ID =
  "22222222-2222-4222-8222-222222222222";

const MENTOR_ID =
  "33333333-3333-4333-8333-333333333333";

const STUDENT_ID =
  "44444444-4444-4444-8444-444444444444";

const SYNC_ID =
  "55555555-5555-4555-8555-555555555555";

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
  ): void {
    const message: SessionSocketMessage = {
      version: "1.0",

      id: crypto.randomUUID(),

      type,

      session_id: SESSION_ID,

      sender_id: STUDENT_ID,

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
   Mock Document
========================================== */

function createDocumentResponse(
  canEdit = true,
): CodeDocumentDetailResponse {
  const now = new Date().toISOString();

  return {
    document: {
      id: DOCUMENT_ID,

      session_id: SESSION_ID,

      file_name: "main.py",

      programming_language: "python",

      status: "active",

      content: "",

      version: 1,

      revision: 0,

      last_update_sequence: 0,

      snapshot_sequence: 0,

      update_format: "yjs-v1",

      created_by: MENTOR_ID,

      last_edited_by: null,

      created_at: now,

      updated_at: now,

      last_saved_at: null,

      last_snapshot_at: null,

      locked_at: null,

      archived_at: null,

      character_count: 0,

      line_count: 1,

      content_size_bytes: 0,

      is_editable: canEdit,
    },

    permissions: {
      can_view: true,

      can_edit: canEdit,

      can_sync: true,

      can_save: canEdit,

      can_download: true,

      can_view_snapshots: true,
    },

    sync_status: "idle",

    save_status: "saved",

    server_time: now,
  };
}

/* ==========================================
   Find WebSocket Request
========================================== */

function getLatestRequest(
  socket: MockSessionSocket,

  event: string,
): {
  payload: Record<string, unknown>;

  requestId: string;
} {
  const request = [
    ...socket.send.mock.calls,
  ]
    .reverse()
    .find(
      (call) => call[0] === event,
    );

  if (!request) {
    throw new Error(
      `WebSocket request not found: ${event}`,
    );
  }

  const [, payload, requestId] = request;

  if (payload === undefined) {
    throw new Error(
      "WebSocket request payload is missing.",
    );
  }

  if (
    typeof requestId !== "string" ||
    !requestId
  ) {
    throw new Error(
      "WebSocket request ID is missing.",
    );
  }

  return {
    payload,

    requestId,
  };
}

/* ==========================================
   Synchronization Helper
========================================== */

async function synchronizeDocument(
  socket: MockSessionSocket,

  content = 'print("Hello World")',

  revision = 1,

  sequence = 1,
): Promise<void> {
  const document = new Y.Doc();

  try {
    if (content) {
      document
        .getText(
          COLLABORATION_CONFIG.DOCUMENT_ROOT,
        )
        .insert(0, content);
    }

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

    const request = getLatestRequest(
      socket,

      COLLABORATION_EVENTS.SYNC_REQUEST,
    );

    const metadata: CodeSyncResponse = {
      sync_id: SYNC_ID,

      document_id: DOCUMENT_ID,

      session_id: SESSION_ID,

      programming_language: "python",

      file_name: "main.py",

      version: 1,

      revision,

      sequence,

      update_format: "yjs-v1",

      state_vector: encodeBase64(
        stateVector,
      ),

      full_sync: true,

      total_chunks: totalChunks,

      total_size_bytes: state.byteLength,

      checksum,

      server_time: new Date().toISOString(),
    };

    await act(async () => {
      socket.emit(
        COLLABORATION_EVENTS.SYNC_RESPONSE,

        { ...metadata },

        request.requestId,
      );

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

        socket.emit(
          COLLABORATION_EVENTS.SYNC_CHUNK,

          {
            sync_id: SYNC_ID,

            document_id: DOCUMENT_ID,

            chunk_index: index,

            total_chunks: totalChunks,

            data: encodeBase64(
              state.slice(start, end),
            ),
          },

          request.requestId,
        );
      }
    });
  } finally {
    document.destroy();
  }
}

/* ==========================================
   Acknowledgement Helper
========================================== */

function acknowledgeUpdate(
  socket: MockSessionSocket,

  revision = 2,

  sequence = 2,
): void {
  const request = getLatestRequest(
    socket,

    COLLABORATION_EVENTS.UPDATE,
  );

  const clientUpdateId =
    request.payload.client_update_id;

  if (typeof clientUpdateId !== "string") {
    throw new Error(
      "Client update ID is missing.",
    );
  }

  const acknowledgement: CodeUpdateAcknowledgement = {
    document_id: DOCUMENT_ID,

    client_update_id: clientUpdateId,

    revision,

    sequence,

    accepted: true,

    persisted: true,

    duplicate: false,

    saved_at: new Date().toISOString(),
  };

  act(() => {
    socket.emit(
      COLLABORATION_EVENTS.UPDATE_ACK,

      { ...acknowledgement },

      request.requestId,
    );
  });
}

/* ==========================================
   Presence Helper
========================================== */

function emitPresence(
  socket: MockSessionSocket,
): void {
  const now = new Date().toISOString();

  const presence: CollaborationPresenceResponse = {
    document_id: DOCUMENT_ID,

    session_id: SESSION_ID,

    online_count: 2,

    server_time: now,

    participants: [
      {
        user_id: MENTOR_ID,

        full_name: "Test Mentor",

        role: "mentor",

        avatar_url: null,

        color: PARTICIPANT_CURSOR_COLORS.mentor,

        is_online: true,

        cursor: null,

        selection: null,

        last_active_at: now,
      },

      {
        user_id: STUDENT_ID,

        full_name: "Test Student",

        role: "student",

        avatar_url: null,

        color: PARTICIPANT_CURSOR_COLORS.student,

        is_online: true,

        cursor: null,

        selection: null,

        last_active_at: now,
      },
    ],
  };

  act(() => {
    socket.emit(
      COLLABORATION_EVENTS.PRESENCE,

      { ...presence },
    );
  });
}

/* ==========================================
   Hook Tests
========================================== */

describe("useCollaborativeEditor", () => {
  const initializeDocumentMock =
    vi.mocked(initializeCodeDocument);

  const saveDocumentMock =
    vi.mocked(saveCodeDocument);

  const downloadMock = vi.mocked(downloadCodeDocument);

  beforeEach(() => {
    downloadMock.mockReset();
    saveDocumentMock.mockReset();
    initializeDocumentMock.mockReset();
    initializeDocumentMock.mockResolvedValue(
      createDocumentResponse(),
    );
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  /* ========================================
     Render Hook Helper
  ======================================== */

  function createEnvironment(
    options: {
      enabled?: boolean;

      canEdit?: boolean;

      connected?: boolean;
    } = {},
  ) {
    const socket = new MockSessionSocket();

    const connected =
      options.connected ?? true;

    socket.setConnected(connected);

    const initialProps = {
      enabled: options.enabled ?? true,

      canEdit: options.canEdit ?? true,

      socketStatus: (
        connected
          ? "connected"
          : "disconnected"
      ) as SessionSocketStatus,
    };

    const hook = renderHook(
      (props) =>
        useCollaborativeEditor({
          sessionId: SESSION_ID,

          userId: MENTOR_ID,

          socket: socket.asSocket(),

          socketStatus: props.socketStatus,

          enabled: props.enabled,

          canEdit: props.canEdit,
        }),

      {
        initialProps,
      },
    );

    return {
      socket,

      initialProps,

      ...hook,
    };
  }

  async function createReadyEnvironment(
    content = 'print("Hello World")',
  ) {
    const environment =
      createEnvironment();

    await waitFor(() => {
      expect(
        environment.socket.send,
      ).toHaveBeenCalled();
    });

    await synchronizeDocument(
      environment.socket,

      content,
    );

    await waitFor(() => {
      expect(
        environment.result.current.isReady,
      ).toBe(true);
    });

    return environment;
  }

  /* ========================================
     Initialization
  ======================================== */

  it("does not load a disabled editor", () => {
    const { result } = createEnvironment({
      enabled: false,
    });

    expect(
      initializeDocumentMock,
    ).not.toHaveBeenCalled();

    expect(
      result.current.isReady,
    ).toBe(false);

    expect(
      result.current.isReadOnly,
    ).toBe(true);
  });

  it("initializes and loads the code document from REST API", async () => {
    const { result } =
      createEnvironment();

    await waitFor(() => {
      expect(
        initializeDocumentMock,
      ).toHaveBeenCalledWith(
        SESSION_ID,

        expect.objectContaining({
          signal: expect.anything(),
        }),
      );
    });

    await waitFor(() => {
      expect(
        result.current.document?.id,
      ).toBe(DOCUMENT_ID);
    });
  });

  it("exposes the document permissions", async () => {
    const { result } =
      createEnvironment();

    await waitFor(() => {
      expect(
        result.current.permissions,
      ).toEqual(
        expect.objectContaining({
          can_view: true,

          can_edit: true,

          can_sync: true,
        }),
      );
    });
  });

  it("creates a Yjs document and shared text", async () => {
    const { result } =
      createEnvironment();

    await waitFor(() => {
      expect(
        result.current.yDocument,
      ).toBeInstanceOf(Y.Doc);

      expect(
        result.current.yText,
      ).toBeInstanceOf(Y.Text);
    });
  });

  it("remains read-only before synchronization", async () => {
    const { result } =
      createEnvironment();

    await waitFor(() => {
      expect(
        result.current.document,
      ).not.toBeNull();
    });

    expect(
      result.current.isEditable,
    ).toBe(false);

    expect(
      result.current.isReady,
    ).toBe(false);
  });

  /* ========================================
     Synchronization
  ======================================== */

  it("sends a WebSocket synchronization request", async () => {
    const { socket } =
      createEnvironment();

    await waitFor(() => {
      expect(
        socket.send.mock.calls.some(
          (call) =>
            call[0] ===
            COLLABORATION_EVENTS.SYNC_REQUEST,
        ),
      ).toBe(true);
    });
  });

  it("synchronizes the document content", async () => {
    const { result } =
      await createReadyEnvironment();

    expect(
      result.current.content,
    ).toBe('print("Hello World")');

    expect(
      result.current.syncStatus,
    ).toBe("synced");

    expect(
      result.current.syncProgress,
    ).toBe(100);
  });

  it("exposes synchronized revision and sequence", async () => {
    const { result } =
      await createReadyEnvironment();

    expect(
      result.current.revision,
    ).toBe(1);

    expect(
      result.current.sequence,
    ).toBe(1);
  });

  it("calculates synchronized source statistics", async () => {
    const { result } =
      await createReadyEnvironment(
        "hello\nworld",
      );

    expect(
      result.current.statistics,
    ).toEqual({
      characters: 11,

      lines: 2,

      bytes: 11,
    });
  });

  it("enables editing after synchronization", async () => {
    const { result } =
      await createReadyEnvironment();

    expect(
      result.current.isReady,
    ).toBe(true);

    expect(
      result.current.isEditable,
    ).toBe(true);

    expect(
      result.current.isReadOnly,
    ).toBe(false);
  });

  /* ========================================
     Editing Permissions
  ======================================== */

  it("respects disabled workspace editing permissions", async () => {
    const {
      result,
      socket,
    } = createEnvironment({
      canEdit: false,
    });

    await waitFor(() => {
      expect(socket.send).toHaveBeenCalled();
    });

    await synchronizeDocument(socket);

    await waitFor(() => {
      expect(
        result.current.isReady,
      ).toBe(true);
    });

    expect(
      result.current.isEditable,
    ).toBe(false);

    expect(
      result.current.isReadOnly,
    ).toBe(true);
  });

  it("disables editing when workspace permissions change", async () => {
    const {
      result,
      rerender,
      initialProps,
    } = await createReadyEnvironment();

    rerender({
      ...initialProps,

      canEdit: false,
    });

    await waitFor(() => {
      expect(
        result.current.isEditable,
      ).toBe(false);

      expect(
        result.current.isReadOnly,
      ).toBe(true);
    });
  });

  it("restores editing when workspace permission returns", async () => {
    const {
      result,
      rerender,
      initialProps,
    } = await createReadyEnvironment();

    rerender({
      ...initialProps,

      canEdit: false,
    });

    rerender({
      ...initialProps,

      canEdit: true,
    });

    await waitFor(() => {
      expect(
        result.current.isEditable,
      ).toBe(true);
    });
  });

  it("respects REST API editing permissions", async () => {
    initializeDocumentMock.mockResolvedValue(
      createDocumentResponse(false),
    );

    const {
      result,
      socket,
    } = createEnvironment();

    await waitFor(() => {
      expect(socket.send).toHaveBeenCalled();
    });

    await synchronizeDocument(socket);

    await waitFor(() => {
      expect(
        result.current.isReady,
      ).toBe(true);
    });

    expect(
      result.current.isEditable,
    ).toBe(false);
  });

  /* ========================================
     Local Updates And Acknowledgements
  ======================================== */

  it("updates content after a local Yjs edit", async () => {
    const { result } =
      await createReadyEnvironment("Hello");

    act(() => {
      result.current.yText?.insert(
        5,

        " World",
      );
    });

    expect(
      result.current.content,
    ).toBe("Hello World");
  });

  it("queues local Yjs updates", async () => {
    const {
      result,
      socket,
    } = await createReadyEnvironment("Hello");

    act(() => {
      result.current.yText?.insert(
        5,

        " World",
      );
    });

    expect(
      result.current.pendingCount,
    ).toBe(1);

    expect(
      result.current.hasPendingUpdates,
    ).toBe(true);

    expect(
      socket.send.mock.calls.some(
        (call) =>
          call[0] ===
          COLLABORATION_EVENTS.UPDATE,
      ),
    ).toBe(true);
  });

  it("clears pending updates after acknowledgement", async () => {
    const {
      result,
      socket,
    } = await createReadyEnvironment("Hello");

    act(() => {
      result.current.yText?.insert(
        5,

        " World",
      );
    });

    acknowledgeUpdate(socket);

    await waitFor(() => {
      expect(
        result.current.pendingCount,
      ).toBe(0);

      expect(
        result.current.hasPendingUpdates,
      ).toBe(false);

      expect(
        result.current.saveStatus,
      ).toBe("saved");
    });
  });

  it("updates revision after acknowledgement", async () => {
    const {
      result,
      socket,
    } = await createReadyEnvironment("Hello");

    act(() => {
      result.current.yText?.insert(
        5,

        " World",
      );
    });

    acknowledgeUpdate(
      socket,

      2,

      2,
    );

    await waitFor(() => {
      expect(
        result.current.revision,
      ).toBe(2);

      expect(
        result.current.sequence,
      ).toBe(2);
    });
  });

  /* ========================================
     Participant Presence
  ======================================== */

  it("receives mentor and student presence", async () => {
    const {
      result,
      socket,
    } = await createReadyEnvironment();

    emitPresence(socket);

    expect(
      result.current.participants,
    ).toHaveLength(2);

    expect(
      result.current.onlineCount,
    ).toBe(2);
  });

  it("excludes the current user from remote participants", async () => {
    const {
      result,
      socket,
    } = await createReadyEnvironment();

    emitPresence(socket);

    expect(
      result.current.remoteParticipants,
    ).toHaveLength(1);

    expect(
      result.current.remoteParticipants[0]?.user_id,
    ).toBe(STUDENT_ID);
  });

  it("receives a remote student cursor", async () => {
    const {
      result,
      socket,
    } = await createReadyEnvironment();

    emitPresence(socket);

    const cursor: CodeCursorUpdateResponse = {
      document_id: DOCUMENT_ID,

      user_id: STUDENT_ID,

      full_name: "Test Student",

      role: "student",

      color: PARTICIPANT_CURSOR_COLORS.student,

      position: {
        line_number: 1,

        column: 5,
      },

      selection: null,

      revision: 1,

      is_active: true,

      updated_at: new Date().toISOString(),
    };

    act(() => {
      socket.emit(
        COLLABORATION_EVENTS.CURSOR_UPDATE,

        { ...cursor },
      );
    });

    expect(
      result.current.remoteCursors,
    ).toHaveLength(1);

    expect(
      result.current.remoteCursors[0]?.user_id,
    ).toBe(STUDENT_ID);
  });

  it("sends local cursor positions", async () => {
    const {
      result,
      socket,
    } = await createReadyEnvironment();

    await waitFor(() => {
      expect(result.current.isEditable).toBe(true);
    });

    // Remove initialization WebSocket messages.
    socket.send.mockClear();

    act(() => {
      result.current.updateCursor({
        line_number: 1,
        column: 5,
      });
    });

    // Wait for the active cursor event,
    // including any cursor throttling delay.
    await waitFor(() => {
      const cursorRequest =
        socket.send.mock.calls.find(
          ([event, payload]) =>
            event ===
            COLLABORATION_EVENTS.CURSOR_UPDATE &&
            payload?.is_active === true,
        );

      expect(cursorRequest).toBeDefined();

      expect(cursorRequest?.[1]).toEqual(
        expect.objectContaining({
          document_id: DOCUMENT_ID,

          position: {
            line_number: 1,
            column: 5,
          },

          revision: 1,

          is_active: true,
        }),
      );
    });
  });

  /* ========================================
     Manual Save
  ======================================== */

  it("saves a synchronized document", async () => {
    const { result } =
      await createReadyEnvironment();

    saveDocumentMock.mockResolvedValue({
      document_id: DOCUMENT_ID,

      session_id: SESSION_ID,

      revision: 1,

      sequence: 1,

      save_status: "saved",

      saved_at: new Date().toISOString(),

      snapshot_id: null,

      message: "Document saved successfully.",
    });

    await act(async () => {
      await result.current.saveDocument();
    });

    expect(
      saveDocumentMock,
    ).toHaveBeenCalled();

    expect(
      result.current.saveStatus,
    ).toBe("saved");

    expect(
      result.current.isSaving,
    ).toBe(false);
  });

  /* ========================================
     Disconnection And Reconnection
  ======================================== */

  it("disables editing after disconnection", async () => {
    const {
      result,
      socket,
      rerender,
      initialProps,
    } = await createReadyEnvironment();

    socket.setConnected(false);

    rerender({
      ...initialProps,

      socketStatus: "disconnected",
    });

    await waitFor(() => {
      expect(
        result.current.isConnected,
      ).toBe(false);

      expect(
        result.current.isEditable,
      ).toBe(false);

      expect(
        result.current.isReadOnly,
      ).toBe(true);
    });
  });

  it("preserves pending updates during disconnection", async () => {
    const {
      result,
      socket,
      rerender,
      initialProps,
    } = await createReadyEnvironment("Hello");

    act(() => {
      result.current.yText?.insert(
        5,

        " World",
      );
    });

    socket.setConnected(false);

    rerender({
      ...initialProps,

      socketStatus: "disconnected",
    });

    await waitFor(() => {
      expect(
        result.current.isReadOnly,
      ).toBe(true);
    });

    expect(
      result.current.pendingCount,
    ).toBe(1);

    expect(
      result.current.content,
    ).toBe("Hello World");
  });

  it("requests synchronization after reconnection", async () => {
    const {
      result,
      socket,
      rerender,
      initialProps,
    } = await createReadyEnvironment();

    socket.setConnected(false);

    rerender({
      ...initialProps,

      socketStatus: "disconnected",
    });

    await waitFor(() => {
      expect(
        result.current.syncStatus,
      ).toBe("out_of_sync");
    });

    // Allow the connection polling cycle to
    // observe the disconnected socket.
    await act(async () => {
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 300);
      });
    });

    socket.setConnected(true);

    rerender({
      ...initialProps,

      socketStatus: "connected",
    });

    act(() => {
      socket.emit("room.state", {
        session_id: SESSION_ID,
      });
    });

    await waitFor(() => {
      const requests =
        socket.send.mock.calls.filter(
          (call) =>
            call[0] ===
            COLLABORATION_EVENTS.SYNC_REQUEST,
        );

      expect(
        requests.length,
      ).toBeGreaterThanOrEqual(2);
    });
  });

  /* ========================================
     Error Handling
  ======================================== */

  it("handles REST document loading errors", async () => {
    initializeDocumentMock.mockRejectedValue(
      new Error("Document loading failed"),
    );

    const { result } =
      createEnvironment();

    await waitFor(() => {
      expect(
        result.current.error,
      ).toBeTruthy();

      expect(
        result.current.isLoading,
      ).toBe(false);
    });

    expect(
      result.current.isReady,
    ).toBe(false);

    expect(
      result.current.isReadOnly,
    ).toBe(true);
  });

  it("clears the current error", async () => {
    initializeDocumentMock.mockRejectedValue(
      new Error("Document loading failed"),
    );

    const { result } =
      createEnvironment();

    await waitFor(() => {
      expect(
        result.current.error,
      ).toBeTruthy();
    });

    act(() => {
      result.current.clearError();
    });

    expect(
      result.current.error,
    ).toBeNull();
  });

  it("rejects documents without view permission", async () => {
    const response =
      createDocumentResponse();

    response.permissions.can_view = false;

    initializeDocumentMock.mockResolvedValue(
      response,
    );

    const { result } =
      createEnvironment();

    await waitFor(() => {
      expect(
        result.current.error,
      ).toBeTruthy();
    });

    expect(
      result.current.isReady,
    ).toBe(false);

    expect(
      result.current.isEditable,
    ).toBe(false);
  });

  /* ========================================
     Permission Hardening
  ======================================== */

  it("rejects a document belonging to a different session", async () => {
    const response = createDocumentResponse();
    response.document.session_id = "other-session";
    initializeDocumentMock.mockResolvedValue(response);
    const { result, socket } = createEnvironment();

    await waitFor(() => expect(result.current.error).toMatch(/session mismatch/i));
    expect(result.current.document).toBeNull();
    expect(result.current.yText).toBeNull();
    expect(socket.getListenerCount()).toBe(0);
    expect(socket.send).not.toHaveBeenCalled();
  });

  it("never starts collaboration without synchronization permission", async () => {
    const response = createDocumentResponse();
    response.permissions.can_sync = false;
    initializeDocumentMock.mockResolvedValue(response);
    const { result, socket } = createEnvironment();

    await waitFor(() => expect(result.current.syncStatus).toBe("failed"));
    act(() => result.current.resynchronize());
    expect(result.current.isReadOnly).toBe(true);
    expect(result.current.yText).toBeNull();
    expect(socket.getListenerCount()).toBe(0);
    expect(socket.send).not.toHaveBeenCalled();
  });

  it("rejects retained edit, cursor and save callbacks after permission revocation", async () => {
    const { result, socket, rerender, initialProps } = await createReadyEnvironment("Hello");
    const previous = result.current;
    const text = previous.yText;
    if (!text) throw new Error("Shared text unavailable.");

    rerender({ ...initialProps, canEdit: false });
    socket.send.mockClear();

    act(() => {
      expect(() => previous.applyEditorChanges(text, [
        { rangeOffset: 5, rangeLength: 0, text: "!" },
      ])).toThrow(/editing is currently unavailable/i);
      previous.updateCursor({ line_number: 1, column: 1 });
    });

    await act(async () => {
      expect(await previous.saveDocument()).toBe(false);
    });

    expect(result.current.content).toBe("Hello");
    expect(result.current.isReadOnly).toBe(true);
    expect(saveDocumentMock).not.toHaveBeenCalled();
    expect(socket.send).not.toHaveBeenCalled();
  });

  it("does not save when the server denies save permission", async () => {
    const response = createDocumentResponse();
    response.permissions.can_save = false;
    initializeDocumentMock.mockResolvedValue(response);
    const { result } = await createReadyEnvironment();

    await act(async () => expect(await result.current.saveDocument()).toBe(false));
    expect(saveDocumentMock).not.toHaveBeenCalled();
    expect(result.current.isEditable).toBe(true);
  });

  it("does not create a snapshot without snapshot permission", async () => {
    const response = createDocumentResponse();
    response.permissions.can_view_snapshots = false;
    initializeDocumentMock.mockResolvedValue(response);
    const { result } = await createReadyEnvironment();

    await act(async () => expect(await result.current.saveDocument(true)).toBe(false));
    expect(saveDocumentMock).not.toHaveBeenCalled();
  });

  it("ignores a late save response even if edit access is restored", async () => {
    const { result, rerender, initialProps } = await createReadyEnvironment();
    let resolve!: (value: CodeDocumentSaveResponse) => void;
    saveDocumentMock.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    let pending!: Promise<boolean>;
    act(() => { pending = result.current.saveDocument(); });
    expect(result.current.isSaving).toBe(true);

    rerender({ ...initialProps, canEdit: false });
    rerender({ ...initialProps, canEdit: true });

    await act(async () => {
      resolve({
        document_id: DOCUMENT_ID, session_id: SESSION_ID, revision: 1,
        sequence: 1, save_status: "saved", saved_at: "2026-12-19T10:00:00Z",
        snapshot_id: null, message: "Saved",
      });
      expect(await pending).toBe(false);
    });

    expect(result.current.lastSavedAt).toBeNull();
    expect(result.current.isSaving).toBe(false);
  });

  it("allows authorized read-only users to download persisted source", async () => {
    initializeDocumentMock.mockResolvedValue(createDocumentResponse(false));
    const { result } = await createReadyEnvironment();
    downloadMock.mockResolvedValueOnce({
      document_id: DOCUMENT_ID, file_name: "main.py", programming_language: "python",
      content: "print(1)", revision: 1, downloaded_at: "2026-12-19T10:00:00Z",
    });

    await act(async () => expect(await result.current.downloadDocument()).toBe(true));
    expect(downloadEditorSource).toHaveBeenCalledWith({
      fileName: "main.py", language: "python", content: "print(1)",
    });
    expect(result.current.isReadOnly).toBe(true);
  });

  it("does not request a download denied by the server", async () => {
    const response = createDocumentResponse();
    response.permissions.can_download = false;
    initializeDocumentMock.mockResolvedValue(response);
    const { result } = await createReadyEnvironment();

    await act(async () => expect(await result.current.downloadDocument()).toBe(false));
    expect(downloadMock).not.toHaveBeenCalled();
    expect(downloadEditorSource).not.toHaveBeenCalled();
  });

  it("aborts and discards a download after losing the workspace connection", async () => {
    const { result, rerender, initialProps } = await createReadyEnvironment();
    let resolve!: (value: CodeDownloadResponse) => void;
    downloadMock.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    let pending!: Promise<boolean>;
    act(() => { pending = result.current.downloadDocument(); });
    expect(result.current.isDownloading).toBe(true);
    const signal = downloadMock.mock.calls[0]?.[1]?.signal;

    // Workspace status is authoritative even if the underlying socket still reports open.
    rerender({ ...initialProps, socketStatus: "disconnected" });
    expect(signal?.aborted).toBe(true);
    expect(result.current.isDownloading).toBe(false);

    await act(async () => {
      resolve({
        document_id: DOCUMENT_ID, file_name: "main.py", programming_language: "python",
        content: "private", revision: 1, downloaded_at: "2026-12-19T10:00:00Z",
      });
      expect(await pending).toBe(false);
    });
    expect(downloadEditorSource).not.toHaveBeenCalled();
  });

  it("does not resynchronize a replaced connection", async () => {
    const { result, socket } = await createReadyEnvironment();
    act(() => socket.emit("connection.replaced", {}));
    socket.send.mockClear();
    act(() => result.current.resynchronize());

    expect(result.current.isReady).toBe(false);
    expect(result.current.isReadOnly).toBe(true);
    expect(socket.send).not.toHaveBeenCalled();
    await act(async () => expect(await result.current.saveDocument()).toBe(false));
    expect(saveDocumentMock).not.toHaveBeenCalled();
  });

  it("rejects callbacks retained from a disabled editor lifecycle", async () => {
    const { result, rerender, initialProps, socket } = await createReadyEnvironment();
    const previous = result.current;
    rerender({ ...initialProps, enabled: false });
    socket.send.mockClear();

    expect(result.current.document).toBeNull();
    expect(result.current.yText).toBeNull();
    act(() => previous.resynchronize());
    await act(async () => {
      expect(await previous.saveDocument()).toBe(false);
      expect(await previous.downloadDocument()).toBe(false);
    });
    expect(socket.send).not.toHaveBeenCalled();
    expect(saveDocumentMock).not.toHaveBeenCalled();
    expect(downloadMock).not.toHaveBeenCalled();
  });

  /* ========================================
     Resource Cleanup
  ======================================== */

  it("removes WebSocket subscriptions on unmount", async () => {
    const {
      socket,
      unmount,
    } = await createReadyEnvironment();

    expect(
      socket.getListenerCount(),
    ).toBeGreaterThan(0);

    unmount();

    expect(
      socket.getListenerCount(),
    ).toBe(0);
  });

  it("aborts the REST request on unmount", async () => {
    initializeDocumentMock.mockImplementation(
      () => new Promise(() => { }),
    );

    const { unmount } =
      createEnvironment();

    await waitFor(() => {
      expect(
        initializeDocumentMock,
      ).toHaveBeenCalled();
    });

    const request =
      initializeDocumentMock.mock.calls[0];

    const signal =
      request?.[1]?.signal;

    expect(signal).toBeDefined();

    expect(signal?.aborted).toBe(false);

    unmount();

    expect(signal?.aborted).toBe(true);
  });
});