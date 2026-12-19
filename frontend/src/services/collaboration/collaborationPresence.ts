import {
  COLLABORATION_CONFIG,
  COLLABORATION_EVENTS,
  PARTICIPANT_CURSOR_COLORS,
} from "../../types/collaboration";

import type {
  CursorPosition,
  CursorSelection,
  CodeCursorUpdateRequest,
  CodeCursorUpdateResponse,
  CollaborationParticipant,
  CollaborationPresenceResponse,
} from "../../types/collaboration";

import type {
  SessionSocket,
  SessionSocketMessage,
} from "../realtime/sessionSocket";

/* ==========================================
   Presence Service Options
========================================== */

export interface CollaborationPresenceOptions {
  sessionId: string;

  userId: string;

  socket: SessionSocket;

  getRevision: () => number;

  onParticipantsChange?: (
    participants: CollaborationParticipant[],
  ) => void;

  onRemoteCursorsChange?: (
    cursors: CodeCursorUpdateResponse[],
  ) => void;

  onError?: (error: Error) => void;
}

/* ==========================================
   Internal Types
========================================== */

interface RemoteCursorEntry {
  cursor: CodeCursorUpdateResponse;

  receivedAt: number;
}

interface LocalCursorState {
  position: CursorPosition | null;

  selection: CursorSelection | null;

  isActive: boolean;
}

/* ==========================================
   Presence Service
========================================== */

export class CollaborationPresence {
  private readonly options: CollaborationPresenceOptions;

  private documentId: string | null = null;

  private enabled = false;

  private destroyed = false;

  private readonly participants =
    new Map<string, CollaborationParticipant>();

  private readonly remoteCursors =
    new Map<string, RemoteCursorEntry>();

  private localCursor: LocalCursorState = {
    position: null,

    selection: null,

    isActive: false,
  };

  private pendingCursor: LocalCursorState | null =
    null;

  private lastCursorSentAt = 0;

  private cursorTimer:
    ReturnType<typeof setTimeout> | null = null;

  private cleanupTimer:
    ReturnType<typeof setInterval> | null = null;

  private refreshTimer:
    ReturnType<typeof setInterval> | null = null;

  private unsubscribe: (() => void) | null = null;

  /* ========================================
     Constructor
  ======================================== */

  constructor(
    options: CollaborationPresenceOptions,
  ) {
    this.options = options;
  }

  /* ========================================
     Error Reporting
  ======================================== */

  private reportError(error: unknown): void {
    this.options.onError?.(
      error instanceof Error
        ? error
        : new Error(String(error)),
    );
  }

  /* ========================================
     Validation Helpers
  ======================================== */

  private isValidUuid(value: unknown): value is string {
    return (
      typeof value === "string" &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        value,
      )
    );
  }

  private isValidPosition(
    position: unknown,
  ): position is CursorPosition {
    if (
      typeof position !== "object" ||
      position === null
    ) {
      return false;
    }

    const value =
      position as Partial<CursorPosition>;

    return (
      typeof value.line_number === "number" &&
      Number.isSafeInteger(value.line_number) &&
      value.line_number >= 1 &&
      value.line_number <=
        COLLABORATION_CONFIG.MAX_CURSOR_LINE &&
      typeof value.column === "number" &&
      Number.isSafeInteger(value.column) &&
      value.column >= 1 &&
      value.column <=
        COLLABORATION_CONFIG.MAX_CURSOR_COLUMN
    );
  }

  private isValidSelection(
    selection: unknown,
  ): selection is CursorSelection {
    if (
      typeof selection !== "object" ||
      selection === null
    ) {
      return false;
    }

    const value =
      selection as Partial<CursorSelection>;

    return (
      this.isValidPosition(value.anchor) &&
      this.isValidPosition(value.head)
    );
  }

  /* ========================================
     Clone Cursor Data
  ======================================== */

  private clonePosition(
    position: CursorPosition | null | undefined,
  ): CursorPosition | null {
    return position
      ? { ...position }
      : null;
  }

  private cloneSelection(
    selection: CursorSelection | null | undefined,
  ): CursorSelection | null {
    if (!selection) return null;

    return {
      anchor: { ...selection.anchor },

      head: { ...selection.head },
    };
  }

  /* ========================================
     Public State
  ======================================== */

  getParticipants(): CollaborationParticipant[] {
    return Array.from(
      this.participants.values(),
    ).map((participant) => ({
      ...participant,

      cursor: this.clonePosition(
        participant.cursor,
      ),

      selection: this.cloneSelection(
        participant.selection,
      ),
    }));
  }

  getRemoteCursors(): CodeCursorUpdateResponse[] {
    return Array.from(
      this.remoteCursors.values(),
    ).map(({ cursor }) => ({
      ...cursor,

      position: this.clonePosition(
        cursor.position,
      ),

      selection: this.cloneSelection(
        cursor.selection,
      ),
    }));
  }

  getOnlineCount(): number {
    return Array.from(
      this.participants.values(),
    ).filter(
      (participant) => participant.is_online,
    ).length;
  }

  /* ========================================
     State Notifications
  ======================================== */

  private notifyParticipants(): void {
    this.options.onParticipantsChange?.(
      this.getParticipants(),
    );
  }

  private notifyRemoteCursors(): void {
    this.options.onRemoteCursorsChange?.(
      this.getRemoteCursors(),
    );
  }

  /* ========================================
     Start Presence Service
  ======================================== */

  start(): void {
    if (this.destroyed) {
      throw new Error(
        "Collaboration presence service is destroyed.",
      );
    }

    if (this.unsubscribe !== null) return;

    this.unsubscribe =
      this.options.socket.subscribe(
        this.handleMessage,
      );

    this.cleanupTimer = setInterval(() => {
      this.cleanupStaleCursors();
    }, 5_000);

    this.refreshTimer = setInterval(() => {
      if (
        this.enabled &&
        this.localCursor.isActive &&
        this.localCursor.position &&
        this.options.socket.isConnected()
      ) {
        this.queueCursor(
          this.localCursor,
        );
      }
    }, COLLABORATION_CONFIG.AWARENESS_REFRESH_INTERVAL_MS);
  }

  /* ========================================
     Activate Presence
  ======================================== */

  activate(documentId: string): void {
    if (this.destroyed) return;

    if (!this.isValidUuid(documentId)) {
      throw new Error(
        "Invalid collaboration document identifier.",
      );
    }

    if (
      this.documentId !== null &&
      this.documentId !== documentId
    ) {
      this.participants.clear();

      this.remoteCursors.clear();

      this.notifyParticipants();

      this.notifyRemoteCursors();
    }

    this.documentId = documentId;

    this.enabled = true;

    this.start();
  }

  /* ========================================
     Cursor Sending Permissions
  ======================================== */

  setEnabled(enabled: boolean): void {
    if (this.destroyed) return;

    if (!enabled && this.enabled) {
      this.clearLocalCursor();
    }

    this.enabled = enabled;

    if (!enabled) {
      this.clearCursorTimer();

      this.pendingCursor = null;
    }
  }

  /* ========================================
     Update Local Cursor
  ======================================== */

  updateLocalCursor(
    position: CursorPosition,

    selection: CursorSelection | null = null,
  ): void {
    if (
      this.destroyed ||
      !this.enabled
    ) {
      return;
    }

    if (!this.isValidPosition(position)) {
      this.reportError(
        new Error("Invalid local cursor position."),
      );

      return;
    }

    if (
      selection !== null &&
      !this.isValidSelection(selection)
    ) {
      this.reportError(
        new Error("Invalid local cursor selection."),
      );

      return;
    }

    this.localCursor = {
      position: this.clonePosition(position),

      selection: this.cloneSelection(selection),

      isActive: true,
    };

    this.queueCursor(
      this.localCursor,
    );
  }

  /* ========================================
     Clear Local Cursor
  ======================================== */

  clearLocalCursor(): void {
    if (this.destroyed) return;

    this.clearCursorTimer();

    this.pendingCursor = null;

    this.localCursor = {
      position: null,

      selection: null,

      isActive: false,
    };

    if (this.enabled) {
      this.queueCursor(
        this.localCursor,
      );
    }
  }

  /* ========================================
     Cursor Timer
  ======================================== */

  private clearCursorTimer(): void {
    if (this.cursorTimer !== null) {
      clearTimeout(this.cursorTimer);

      this.cursorTimer = null;
    }
  }

  /* ========================================
     Throttle Cursor Updates
  ======================================== */

  private queueCursor(
    cursor: LocalCursorState,
  ): void {
    if (
      this.destroyed ||
      !this.enabled ||
      !this.documentId
    ) {
      return;
    }

    this.pendingCursor = {
      position: this.clonePosition(
        cursor.position,
      ),

      selection: this.cloneSelection(
        cursor.selection,
      ),

      isActive: cursor.isActive,
    };

    if (this.cursorTimer !== null) {
      return;
    }

    const elapsed =
      Date.now() - this.lastCursorSentAt;

    const delay = Math.max(
      0,

      COLLABORATION_CONFIG.CURSOR_UPDATE_INTERVAL_MS -
        elapsed,
    );

    if (delay === 0) {
      this.flushCursor();

      return;
    }

    this.cursorTimer = setTimeout(() => {
      this.cursorTimer = null;

      this.flushCursor();
    }, delay);
  }

  /* ========================================
     Send Cursor Update
  ======================================== */

  private flushCursor(): void {
    if (
      this.destroyed ||
      !this.enabled ||
      !this.documentId ||
      !this.pendingCursor ||
      !this.options.socket.isConnected()
    ) {
      return;
    }

    const cursor = this.pendingCursor;

    this.pendingCursor = null;

    try {
      const revision =
        this.options.getRevision();

      if (
        !Number.isSafeInteger(revision) ||
        revision < 0
      ) {
        throw new Error(
          "Invalid cursor revision.",
        );
      }

      const payload: CodeCursorUpdateRequest = {
        document_id: this.documentId,

        position: cursor.isActive
          ? cursor.position
          : null,

        selection: cursor.isActive
          ? cursor.selection
          : null,

        revision,

        is_active: cursor.isActive,
      };

      this.options.socket.send(
        COLLABORATION_EVENTS.CURSOR_UPDATE,

        { ...payload },
      );

      this.lastCursorSentAt = Date.now();
    } catch (error) {
      this.reportError(error);
    }
  }

  /* ========================================
     Receive WebSocket Events
  ======================================== */

  private readonly handleMessage = (
    message: SessionSocketMessage,
  ): void => {
    if (
      this.destroyed ||
      message.session_id !==
        this.options.sessionId
    ) {
      return;
    }

    try {
      switch (message.type) {
        case COLLABORATION_EVENTS.PRESENCE:
          this.handlePresence(
            message.payload as unknown as
              CollaborationPresenceResponse,
          );

          break;

        case COLLABORATION_EVENTS.CURSOR_UPDATE:
          this.handleRemoteCursor(
            message.payload as unknown as
              CodeCursorUpdateResponse,
          );

          break;

        default:
          break;
      }
    } catch (error) {
      this.reportError(error);
    }
  };

  /* ========================================
     Validate Participant
  ======================================== */

  private validateParticipant(
    participant: CollaborationParticipant,
  ): void {
    if (
      !this.isValidUuid(participant.user_id) ||
      typeof participant.full_name !== "string" ||
      (
        participant.role !== "mentor" &&
        participant.role !== "student"
      ) ||
      typeof participant.is_online !== "boolean"
    ) {
      throw new Error(
        "Invalid collaboration participant.",
      );
    }

    if (
      participant.cursor != null &&
      !this.isValidPosition(
        participant.cursor,
      )
    ) {
      throw new Error(
        "Invalid participant cursor.",
      );
    }

    if (
      participant.selection != null &&
      !this.isValidSelection(
        participant.selection,
      )
    ) {
      throw new Error(
        "Invalid participant selection.",
      );
    }
  }

  /* ========================================
     Handle Participant Presence
  ======================================== */

  private handlePresence(
    presence: CollaborationPresenceResponse,
  ): void {
    if (
      !this.documentId ||
      presence.document_id !== this.documentId ||
      presence.session_id !== this.options.sessionId
    ) {
      return;
    }

    if (
      !Array.isArray(presence.participants) ||
      presence.participants.length >
        COLLABORATION_CONFIG.MAX_PARTICIPANTS
    ) {
      throw new Error(
        "Invalid collaboration presence.",
      );
    }

    const nextParticipants =
      new Map<string, CollaborationParticipant>();

    for (const participant of presence.participants) {
      this.validateParticipant(
        participant,
      );

      if (
        nextParticipants.has(
          participant.user_id,
        )
      ) {
        throw new Error(
          "Duplicate collaboration participant.",
        );
      }

      nextParticipants.set(
        participant.user_id,

        {
          ...participant,

          color:
            PARTICIPANT_CURSOR_COLORS[
              participant.role
            ],

          cursor: participant.is_online
            ? this.clonePosition(
                participant.cursor,
              )
            : null,

          selection: participant.is_online
            ? this.cloneSelection(
                participant.selection,
              )
            : null,
        },
      );
    }

    this.participants.clear();

    for (const [userId, participant] of nextParticipants) {
      this.participants.set(
        userId,
        participant,
      );
    }

    for (const userId of this.remoteCursors.keys()) {
      const participant =
        this.participants.get(userId);

      if (
        !participant ||
        !participant.is_online ||
        !participant.cursor
      ) {
        this.remoteCursors.delete(userId);
      }
    }

    this.notifyParticipants();

    this.notifyRemoteCursors();
  }

  /* ========================================
     Handle Remote Cursor
  ======================================== */

  private handleRemoteCursor(
    cursor: CodeCursorUpdateResponse,
  ): void {
    if (
      !this.documentId ||
      cursor.document_id !== this.documentId ||
      cursor.user_id === this.options.userId
    ) {
      return;
    }

    if (
      !this.isValidUuid(cursor.user_id) ||
      typeof cursor.full_name !== "string" ||
      (
        cursor.role !== "mentor" &&
        cursor.role !== "student"
      ) ||
      typeof cursor.is_active !== "boolean" ||
      !Number.isSafeInteger(cursor.revision) ||
      cursor.revision < 0 ||
      typeof cursor.updated_at !== "string" ||
      !Number.isFinite(
        Date.parse(cursor.updated_at),
      )
    ) {
      throw new Error(
        "Invalid remote cursor update.",
      );
    }

    const existing =
      this.remoteCursors.get(cursor.user_id);

    if (
      existing &&
      Date.parse(cursor.updated_at) <
        Date.parse(existing.cursor.updated_at)
    ) {
      return;
    }

    const participant =
      this.participants.get(cursor.user_id);

    if (
      participant &&
      !participant.is_online
    ) {
      return;
    }

    if (!cursor.is_active) {
      if (
        cursor.position != null ||
        cursor.selection != null
      ) {
        throw new Error(
          "Inactive cursor contains position data.",
        );
      }

      this.remoteCursors.delete(
        cursor.user_id,
      );

      if (participant) {
        participant.cursor = null;

        participant.selection = null;

        this.notifyParticipants();
      }

      this.notifyRemoteCursors();

      return;
    }

    if (
      !this.isValidPosition(cursor.position) ||
      (
        cursor.selection != null &&
        !this.isValidSelection(
          cursor.selection,
        )
      )
    ) {
      throw new Error(
        "Invalid remote cursor position or selection.",
      );
    }

    if (
      !existing &&
      this.remoteCursors.size >=
        COLLABORATION_CONFIG.MAX_PARTICIPANTS - 1
    ) {
      return;
    }

    const normalized: CodeCursorUpdateResponse = {
      ...cursor,

      color:
        PARTICIPANT_CURSOR_COLORS[
          cursor.role
        ],

      position: this.clonePosition(
        cursor.position,
      ),

      selection: this.cloneSelection(
        cursor.selection,
      ),
    };

    this.remoteCursors.set(
      cursor.user_id,

      {
        cursor: normalized,

        receivedAt: Date.now(),
      },
    );

    if (participant) {
      participant.cursor =
        this.clonePosition(cursor.position);

      participant.selection =
        this.cloneSelection(cursor.selection);

      participant.last_active_at =
        cursor.updated_at;

      this.notifyParticipants();
    }

    this.notifyRemoteCursors();
  }

  /* ========================================
     Remove Stale Remote Cursors
  ======================================== */

  private cleanupStaleCursors(): void {
    if (this.destroyed) return;

    const now = Date.now();

    let changed = false;

    for (const [userId, entry] of this.remoteCursors) {
      if (
        now - entry.receivedAt >=
        COLLABORATION_CONFIG.AWARENESS_TIMEOUT_MS
      ) {
        this.remoteCursors.delete(userId);

        const participant =
          this.participants.get(userId);

        if (participant) {
          participant.cursor = null;

          participant.selection = null;
        }

        changed = true;
      }
    }

    if (changed) {
      this.notifyParticipants();

      this.notifyRemoteCursors();
    }
  }

  /* ========================================
     Handle Disconnection
  ======================================== */

  markDisconnected(): void {
    if (this.destroyed) return;

    this.enabled = false;

    this.clearCursorTimer();

    this.pendingCursor = null;

    this.localCursor = {
      position: null,

      selection: null,

      isActive: false,
    };

    this.remoteCursors.clear();

    this.participants.clear();

    this.notifyParticipants();

    this.notifyRemoteCursors();
  }

  /* ========================================
     Destroy Presence Service
  ======================================== */

  destroy(): void {
    if (this.destroyed) return;

    this.destroyed = true;

    this.enabled = false;

    this.clearCursorTimer();

    if (this.cleanupTimer !== null) {
      clearInterval(this.cleanupTimer);

      this.cleanupTimer = null;
    }

    if (this.refreshTimer !== null) {
      clearInterval(this.refreshTimer);

      this.refreshTimer = null;
    }

    if (this.unsubscribe !== null) {
      this.unsubscribe();

      this.unsubscribe = null;
    }

    this.pendingCursor = null;

    this.participants.clear();

    this.remoteCursors.clear();

    this.documentId = null;
  }
}

export default CollaborationPresence;