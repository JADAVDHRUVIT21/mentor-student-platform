import {
  afterEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  CollaborationPresence,
} from "./collaborationPresence";

import {
  COLLABORATION_CONFIG,
  COLLABORATION_EVENTS,
  PARTICIPANT_CURSOR_COLORS,
} from "../../types/collaboration";

import type {
  CollaborationParticipant,
  CodeCursorUpdateResponse,
  CollaborationPresenceResponse,
} from "../../types/collaboration";

import type {
  SessionSocket,
  SessionSocketMessage,
} from "../realtime/sessionSocket";

/* ==========================================
   Test Constants
========================================== */

const AWARENESS_CLEANUP_INTERVAL_MS = 5_000;

const SESSION_ID =
  "11111111-1111-4111-8111-111111111111";

const DOCUMENT_ID =
  "22222222-2222-4222-8222-222222222222";

const MENTOR_ID =
  "33333333-3333-4333-8333-333333333333";

const STUDENT_ID =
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
    sessionId = SESSION_ID,
  ): void {
    const message: SessionSocketMessage = {
      version: "1.0",

      id: crypto.randomUUID(),

      type,

      session_id: sessionId,

      sender_id: STUDENT_ID,

      request_id: null,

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
   Participant Helpers
========================================== */

function createMentor(
  overrides: Partial<CollaborationParticipant> = {},
): CollaborationParticipant {
  return {
    user_id: MENTOR_ID,

    full_name: "Test Mentor",

    role: "mentor",

    avatar_url: null,

    color: PARTICIPANT_CURSOR_COLORS.mentor,

    is_online: true,

    cursor: null,

    selection: null,

    last_active_at: new Date().toISOString(),

    ...overrides,
  };
}

function createStudent(
  overrides: Partial<CollaborationParticipant> = {},
): CollaborationParticipant {
  return {
    user_id: STUDENT_ID,

    full_name: "Test Student",

    role: "student",

    avatar_url: null,

    color: PARTICIPANT_CURSOR_COLORS.student,

    is_online: true,

    cursor: null,

    selection: null,

    last_active_at: new Date().toISOString(),

    ...overrides,
  };
}

/* ==========================================
   Presence Payload Helper
========================================== */

function createPresence(
  participants: CollaborationParticipant[] = [
    createMentor(),
    createStudent(),
  ],
): CollaborationPresenceResponse {
  return {
    document_id: DOCUMENT_ID,

    session_id: SESSION_ID,

    participants,

    online_count: participants.filter(
      (participant) => participant.is_online,
    ).length,

    server_time: new Date().toISOString(),
  };
}

/* ==========================================
   Remote Cursor Helper
========================================== */

function createRemoteCursor(
  overrides: Partial<CodeCursorUpdateResponse> = {},
): CodeCursorUpdateResponse {
  return {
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

    ...overrides,
  };
}

/* ==========================================
   Collaboration Presence Tests
========================================== */

describe("CollaborationPresence", () => {
  const services: CollaborationPresence[] = [];

  /* ========================================
     Test Environment
  ======================================== */

  function createEnvironment(
    activate = true,
  ) {
    const socket = new MockSessionSocket();

    const onParticipantsChange = vi.fn();

    const onRemoteCursorsChange = vi.fn();

    const onError = vi.fn();

    const getRevision = vi.fn(() => 1);

    const presence = new CollaborationPresence({
      sessionId: SESSION_ID,

      userId: MENTOR_ID,

      socket: socket.asSocket(),

      getRevision,

      onParticipantsChange,

      onRemoteCursorsChange,

      onError,
    });

    services.push(presence);

    if (activate) {
      presence.activate(DOCUMENT_ID);
    }

    return {
      socket,
      presence,
      getRevision,
      onParticipantsChange,
      onRemoteCursorsChange,
      onError,
    };
  }

  function emitPresence(
    socket: MockSessionSocket,

    participants: CollaborationParticipant[] = [
      createMentor(),
      createStudent(),
    ],
  ): void {
    socket.emit(
      COLLABORATION_EVENTS.PRESENCE,

      {
        ...createPresence(participants),
      },
    );
  }

  function emitCursor(
    socket: MockSessionSocket,

    overrides: Partial<CodeCursorUpdateResponse> = {},
  ): void {
    socket.emit(
      COLLABORATION_EVENTS.CURSOR_UPDATE,

      {
        ...createRemoteCursor(overrides),
      },
    );
  }

  /* ========================================
     Cleanup
  ======================================== */

  afterEach(() => {
    for (const presence of services) {
      presence.destroy();
    }

    services.length = 0;

    vi.useRealTimers();
  });

  /* ========================================
     Initialization
  ======================================== */

  it("starts with empty participants and cursors", () => {
    const { presence } =
      createEnvironment(false);

    expect(
      presence.getParticipants(),
    ).toEqual([]);

    expect(
      presence.getRemoteCursors(),
    ).toEqual([]);

    expect(
      presence.getOnlineCount(),
    ).toBe(0);
  });

  it("subscribes to WebSocket messages", () => {
    const {
      presence,
      socket,
    } = createEnvironment(false);

    presence.start();

    expect(
      socket.getListenerCount(),
    ).toBe(1);
  });

  it("prevents duplicate subscriptions", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    presence.start();

    presence.start();

    expect(
      socket.getListenerCount(),
    ).toBe(1);
  });

  it("subscribes automatically when activated", () => {
    const {
      socket,
    } = createEnvironment();

    expect(
      socket.getListenerCount(),
    ).toBe(1);
  });

  /* ========================================
     Participant Presence
  ======================================== */

  it("receives mentor and student presence", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    emitPresence(socket);

    expect(
      presence.getParticipants(),
    ).toHaveLength(2);

    expect(
      presence.getOnlineCount(),
    ).toBe(2);
  });

  it("notifies listeners about participants", () => {
    const {
      socket,
      onParticipantsChange,
    } = createEnvironment();

    emitPresence(socket);

    expect(
      onParticipantsChange,
    ).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          user_id: MENTOR_ID,
          role: "mentor",
        }),

        expect.objectContaining({
          user_id: STUDENT_ID,
          role: "student",
        }),
      ]),
    );
  });

  it("tracks offline participants", () => {
    const {
      socket,
      presence,
    } = createEnvironment();

    emitPresence(socket, [
      createMentor(),

      createStudent({
        is_online: false,
      }),
    ]);

    expect(
      presence.getOnlineCount(),
    ).toBe(1);

    expect(
      presence.getParticipants().find(
        (participant) =>
          participant.user_id === STUDENT_ID,
      ),
    ).toEqual(
      expect.objectContaining({
        is_online: false,
      }),
    );
  });

  it("updates participants when presence changes", () => {
    const {
      socket,
      presence,
    } = createEnvironment();

    emitPresence(socket);

    emitPresence(socket, [
      createMentor(),
    ]);

    expect(
      presence.getParticipants(),
    ).toHaveLength(1);

    expect(
      presence.getOnlineCount(),
    ).toBe(1);
  });

  it("ignores presence from another session", () => {
    const {
      socket,
      presence,
    } = createEnvironment();

    socket.emit(
      COLLABORATION_EVENTS.PRESENCE,

      {
        ...createPresence(),

        session_id: crypto.randomUUID(),
      },

      crypto.randomUUID(),
    );

    expect(
      presence.getParticipants(),
    ).toHaveLength(0);
  });

  it("ignores presence for another document", () => {
    const {
      socket,
      presence,
    } = createEnvironment();

    socket.emit(
      COLLABORATION_EVENTS.PRESENCE,

      {
        ...createPresence(),

        document_id: crypto.randomUUID(),
      },
    );

    expect(
      presence.getParticipants(),
    ).toHaveLength(0);
  });

  it("returns independent participant objects", () => {
    const {
      socket,
      presence,
    } = createEnvironment();

    emitPresence(socket);

    const participants =
      presence.getParticipants();

    const mentor = participants.find(
      (participant) =>
        participant.user_id === MENTOR_ID,
    );

    expect(mentor).toBeDefined();

    if (!mentor) {
      throw new Error(
        "Mentor participant is missing.",
      );
    }

    mentor.full_name = "Modified name";

    expect(
      presence.getParticipants().find(
        (participant) =>
          participant.user_id === MENTOR_ID,
      )?.full_name,
    ).toBe("Test Mentor");
  });

  /* ========================================
     Local Cursor Synchronization
  ======================================== */

  it("sends local cursor positions", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    presence.updateLocalCursor({
      line_number: 2,
      column: 4,
    });

    expect(socket.send.mock.calls[0]?.[0]).toBe(
      COLLABORATION_EVENTS.CURSOR_UPDATE,
    );

    expect(socket.send.mock.calls[0]?.[1]).toEqual(
      expect.objectContaining({
        document_id: DOCUMENT_ID,

        position: {
          line_number: 2,
          column: 4,
        },

        revision: 1,

        is_active: true,
      }),
    );
  });

  it("includes the current document revision", () => {
    const {
      presence,
      socket,
      getRevision,
    } = createEnvironment();

    getRevision.mockReturnValue(7);

    presence.updateLocalCursor({
      line_number: 1,
      column: 2,
    });

    const payload =
      socket.send.mock.calls[0]?.[1];

    expect(payload).toEqual(
      expect.objectContaining({
        revision: 7,
      }),
    );
  });

  it("sends cursor selection information", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    const selection = {
      anchor: {
        line_number: 1,
        column: 1,
      },

      head: {
        line_number: 1,
        column: 8,
      },
    };

    presence.updateLocalCursor(
      {
        line_number: 1,
        column: 8,
      },

      selection,
    );

    const payload =
      socket.send.mock.calls[0]?.[1];

    expect(payload).toEqual(
      expect.objectContaining({
        selection,
      }),
    );
  });

  it("does not send cursors before activation", () => {
    const {
      presence,
      socket,
    } = createEnvironment(false);

    presence.updateLocalCursor({
      line_number: 1,
      column: 1,
    });

    expect(socket.send).not.toHaveBeenCalled();
  });

  it("does not send cursors while disabled", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    presence.setEnabled(false);

    socket.send.mockClear();

    presence.updateLocalCursor({
      line_number: 1,
      column: 1,
    });

    expect(socket.send).not.toHaveBeenCalled();
  });

  it("does not send cursors while disconnected", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    socket.setConnected(false);

    presence.updateLocalCursor({
      line_number: 1,
      column: 1,
    });

    expect(socket.send).not.toHaveBeenCalled();
  });

  it("throttles rapid cursor updates", () => {
    vi.useFakeTimers();

    const {
      presence,
      socket,
    } = createEnvironment();

    presence.updateLocalCursor({
      line_number: 1,
      column: 1,
    });

    presence.updateLocalCursor({
      line_number: 1,
      column: 2,
    });

    presence.updateLocalCursor({
      line_number: 1,
      column: 3,
    });

    expect(socket.send).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(
      COLLABORATION_CONFIG.CURSOR_UPDATE_INTERVAL_MS,
    );

    expect(socket.send).toHaveBeenCalledTimes(2);

    const payload =
      socket.send.mock.calls[1]?.[1];

    expect(payload).toEqual(
      expect.objectContaining({
        position: {
          line_number: 1,
          column: 3,
        },
      }),
    );
  });

  it("clears the local cursor", () => {
    vi.useFakeTimers();

    const {
      presence,
      socket,
    } = createEnvironment();

    presence.updateLocalCursor({
      line_number: 1,
      column: 5,
    });

    vi.advanceTimersByTime(
      COLLABORATION_CONFIG.CURSOR_UPDATE_INTERVAL_MS,
    );

    presence.clearLocalCursor();

    vi.advanceTimersByTime(
      COLLABORATION_CONFIG.CURSOR_UPDATE_INTERVAL_MS,
    );

    const calls = socket.send.mock.calls;

    const payload =
      calls[calls.length - 1]?.[1];

    expect(payload).toEqual(
      expect.objectContaining({
        is_active: false,
        position: null,
        selection: null,
      }),
    );
  });

  /* ========================================
     Remote Cursor Synchronization
  ======================================== */

  it("receives a remote student cursor", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    emitPresence(socket);

    emitCursor(socket);

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(1);

    expect(
      presence.getRemoteCursors()[0],
    ).toEqual(
      expect.objectContaining({
        user_id: STUDENT_ID,

        position: {
          line_number: 1,
          column: 5,
        },
      }),
    );
  });

  it("notifies listeners about remote cursors", () => {
    const {
      socket,
      onRemoteCursorsChange,
    } = createEnvironment();

    emitPresence(socket);

    emitCursor(socket);

    expect(
      onRemoteCursorsChange,
    ).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          user_id: STUDENT_ID,
        }),
      ]),
    );
  });

  it("updates an existing remote cursor", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    emitPresence(socket);

    emitCursor(socket, {
      updated_at: new Date(
        Date.now() - 1000,
      ).toISOString(),
    });

    emitCursor(socket, {
      position: {
        line_number: 3,
        column: 10,
      },
    });

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(1);

    expect(
      presence.getRemoteCursors()[0]?.position,
    ).toEqual({
      line_number: 3,
      column: 10,
    });
  });

  it("ignores the current user's cursor", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    emitPresence(socket);

    emitCursor(socket, {
      user_id: MENTOR_ID,

      role: "mentor",

      full_name: "Test Mentor",

      color: PARTICIPANT_CURSOR_COLORS.mentor,
    });

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(0);
  });

  it("ignores cursors from another session", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    socket.emit(
      COLLABORATION_EVENTS.CURSOR_UPDATE,

      {
        ...createRemoteCursor(),
      },

      crypto.randomUUID(),
    );

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(0);
  });

  it("ignores cursors for another document", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    emitCursor(socket, {
      document_id: crypto.randomUUID(),
    });

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(0);
  });

  it("removes inactive remote cursors", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    emitPresence(socket);

    emitCursor(socket, {
      updated_at: new Date(
        Date.now() - 1000,
      ).toISOString(),
    });

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(1);

    emitCursor(socket, {
      is_active: false,

      position: null,

      selection: null,
    });

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(0);
  });

  it("ignores older cursor updates", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    emitPresence(socket);

    emitCursor(socket, {
      position: {
        line_number: 5,
        column: 10,
      },
    });

    emitCursor(socket, {
      position: {
        line_number: 1,
        column: 1,
      },

      updated_at: new Date(
        Date.now() - 5000,
      ).toISOString(),
    });

    expect(
      presence.getRemoteCursors()[0]?.position,
    ).toEqual({
      line_number: 5,
      column: 10,
    });
  });

  it("removes cursors when participants go offline", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    emitPresence(socket);

    emitCursor(socket);

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(1);

    emitPresence(socket, [
      createMentor(),

      createStudent({
        is_online: false,
      }),
    ]);

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(0);
  });

  it("ignores cursors from offline participants", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    emitPresence(socket, [
      createMentor(),

      createStudent({
        is_online: false,
      }),
    ]);

    emitCursor(socket);

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(0);
  });

  /* ========================================
     Cursor Expiration And Refresh
  ======================================== */

  it("expires stale remote cursors", () => {
    vi.useFakeTimers();

    const {
      presence,
      socket,
    } = createEnvironment();

    emitPresence(socket);

    emitCursor(socket);

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(1);

    vi.advanceTimersByTime(
      COLLABORATION_CONFIG.AWARENESS_TIMEOUT_MS +
        AWARENESS_CLEANUP_INTERVAL_MS,
    );

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(0);
  });

  it("refreshes the active local cursor", () => {
    vi.useFakeTimers();

    const {
      presence,
      socket,
    } = createEnvironment();

    presence.updateLocalCursor({
      line_number: 2,
      column: 5,
    });

    expect(socket.send).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(
      COLLABORATION_CONFIG.AWARENESS_REFRESH_INTERVAL_MS,
    );

    expect(
      socket.send.mock.calls.length,
    ).toBeGreaterThanOrEqual(2);
  });

  /* ========================================
     Disconnection And Recovery
  ======================================== */

  it("clears presence after disconnection", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    emitPresence(socket);

    emitCursor(socket);

    socket.setConnected(false);

    presence.markDisconnected();

    expect(
      presence.getParticipants(),
    ).toHaveLength(0);

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(0);

    expect(
      presence.getOnlineCount(),
    ).toBe(0);
  });

  it("cancels pending cursor updates on disconnection", () => {
    vi.useFakeTimers();

    const {
      presence,
      socket,
    } = createEnvironment();

    presence.updateLocalCursor({
      line_number: 1,
      column: 1,
    });

    presence.updateLocalCursor({
      line_number: 1,
      column: 2,
    });

    socket.setConnected(false);

    presence.markDisconnected();

    vi.advanceTimersByTime(
      COLLABORATION_CONFIG.CURSOR_UPDATE_INTERVAL_MS,
    );

    expect(socket.send).toHaveBeenCalledTimes(1);
  });

  it("supports cursor updates after reconnection", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    socket.setConnected(false);

    presence.markDisconnected();

    socket.setConnected(true);

    presence.setEnabled(true);

    presence.updateLocalCursor({
      line_number: 2,
      column: 3,
    });

    expect(socket.send).toHaveBeenCalled();
  });

  /* ========================================
     Resource Cleanup
  ======================================== */

  it("removes subscriptions when destroyed", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    expect(
      socket.getListenerCount(),
    ).toBe(1);

    presence.destroy();

    expect(
      socket.getListenerCount(),
    ).toBe(0);
  });

  it("clears participants and cursors on destruction", () => {
    const {
      presence,
      socket,
    } = createEnvironment();

    emitPresence(socket);

    emitCursor(socket);

    presence.destroy();

    expect(
      presence.getParticipants(),
    ).toHaveLength(0);

    expect(
      presence.getRemoteCursors(),
    ).toHaveLength(0);
  });

  it("cancels cursor timers when destroyed", () => {
    vi.useFakeTimers();

    const {
      presence,
      socket,
    } = createEnvironment();

    presence.updateLocalCursor({
      line_number: 1,
      column: 1,
    });

    presence.updateLocalCursor({
      line_number: 1,
      column: 2,
    });

    presence.destroy();

    socket.send.mockClear();

    vi.advanceTimersByTime(
      COLLABORATION_CONFIG.AWARENESS_TIMEOUT_MS * 2,
    );

    expect(socket.send).not.toHaveBeenCalled();
  });

  it("supports repeated destruction safely", () => {
    const {
      presence,
    } = createEnvironment();

    expect(() => {
      presence.destroy();

      presence.destroy();
    }).not.toThrow();
  });
});