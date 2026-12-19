import {
  CODE_SYNC_CONFIG,
  COLLABORATION_CONFIG,
  COLLABORATION_EVENTS,
} from "../../types/collaboration";

import type {
  PendingCodeUpdate,
  CodeUpdateRequest,
  CodeUpdateResponse,
  CodeUpdateAcknowledgement,
  DocumentSaveStatus,
} from "../../types/collaboration";

import {
  encodeBase64,
  decodeBase64,
  validateUpdate,
  verifyChecksum,
} from "../../utils/collaborationBinary";

import type {
  SessionSocket,
  SessionSocketMessage,
} from "../realtime/sessionSocket";

import type {
  CollaborationManager,
} from "./collaborationManager";

/* ==========================================
   Update Queue Options
========================================== */

export interface CollaborationUpdatesOptions {
  sessionId: string;

  socket: SessionSocket;

  manager: CollaborationManager;

  onPendingChange?: (count: number) => void;

  onSaveStatusChange?: (
    status: DocumentSaveStatus,
  ) => void;

  onRevisionChange?: (
    revision: number,
    sequence: number,
  ) => void;

  onResyncRequired?: () => void;

  onError?: (error: Error) => void;
}

/* ==========================================
   Collaboration Update Queue
========================================== */

export class CollaborationUpdates {
  private readonly options: CollaborationUpdatesOptions;

  private documentId: string | null = null;

  private revision = 0;

  private sequence = 0;

  private synchronized = false;

  private destroyed = false;

  private failed = false;

  private pendingBytes = 0;

  private generation = 0;

  private readonly pending =
    new Map<string, PendingCodeUpdate>();

  private readonly remoteBuffer =
    new Map<number, CodeUpdateResponse>();

  private remoteBufferBytes = 0;

  private processingRemote = false;

  private inFlightId: string | null = null;

  private requestId: string | null = null;

  private unsubscribe: (() => void) | null = null;

  private ackTimer:
    ReturnType<typeof setTimeout> | null = null;

  private retryTimer:
    ReturnType<typeof setTimeout> | null = null;

  private rateTimer:
    ReturnType<typeof setTimeout> | null = null;

  private sendTimes: number[] = [];

  private saveStatus: DocumentSaveStatus = "saved";

  /* ========================================
     Constructor
  ======================================== */

  constructor(options: CollaborationUpdatesOptions) {
    this.options = options;
  }

  /* ========================================
     Public State
  ======================================== */

  getPendingCount(): number {
    return this.pending.size;
  }

  getPendingBytes(): number {
    return this.pendingBytes;
  }

  getRevision(): number {
    return this.revision;
  }

  getSequence(): number {
    return this.sequence;
  }

  getSaveStatus(): DocumentSaveStatus {
    return this.saveStatus;
  }

  hasPendingUpdates(): boolean {
    return this.pending.size > 0;
  }

  /* ========================================
     State Notifications
  ======================================== */

  private setSaveStatus(
    status: DocumentSaveStatus,
  ): void {
    if (this.saveStatus === status) return;

    this.saveStatus = status;

    this.options.onSaveStatusChange?.(status);
  }

  private notifyPending(): void {
    this.options.onPendingChange?.(
      this.pending.size,
    );
  }

  private notifyRevision(): void {
    this.options.onRevisionChange?.(
      this.revision,
      this.sequence,
    );
  }

  private reportError(error: unknown): void {
    this.options.onError?.(
      error instanceof Error
        ? error
        : new Error(String(error)),
    );
  }

  /* ========================================
     Subscribe To Session Events
  ======================================== */

  start(): void {
    if (this.destroyed) {
      throw new Error(
        "Collaboration update queue is destroyed.",
      );
    }

    if (this.unsubscribe !== null) return;

    this.unsubscribe =
      this.options.socket.subscribe(
        this.handleMessage,
      );
  }

  /* ========================================
     Clear Acknowledgement Timer
  ======================================== */

  private clearAckTimer(): void {
    if (this.ackTimer !== null) {
      clearTimeout(this.ackTimer);

      this.ackTimer = null;
    }
  }

  private clearRetryTimer(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);

      this.retryTimer = null;
    }

    if (this.rateTimer !== null) {
      clearTimeout(this.rateTimer);

      this.rateTimer = null;
    }
  }

  private resetInFlight(): void {
    this.clearAckTimer();

    this.inFlightId = null;

    this.requestId = null;
  }

  /* ========================================
     Synchronization Lifecycle
  ======================================== */

  beginSynchronization(): void {
    if (this.destroyed) return;

    this.start();

    this.generation += 1;

    this.synchronized = false;

    this.processingRemote = false;

    this.resetInFlight();

    this.clearRetryTimer();

    this.options.manager.setEditable(false);
  }

  async completeSynchronization(
    documentId: string,

    revision: number,

    sequence: number,
  ): Promise<void> {
    if (this.destroyed) return;

    if (
      this.documentId !== null &&
      this.documentId !== documentId
    ) {
      throw new Error(
        "Cannot reuse update queue for another document.",
      );
    }

    if (
      !Number.isSafeInteger(revision) ||
      !Number.isSafeInteger(sequence) ||
      revision < this.revision ||
      sequence < this.sequence
    ) {
      throw new Error(
        "Invalid synchronization revision or sequence.",
      );
    }

    this.documentId = documentId;

    this.revision = revision;

    this.sequence = sequence;

    this.synchronized = true;

    this.failed = false;

    for (const update of this.pending.values()) {
      update.retryCount = 0;
    }

    // Updates already included in the synchronized
    // server state do not need to be applied again.
    for (const [key, update] of this.remoteBuffer) {
      if (
        key <= sequence ||
        update.document_id !== documentId
      ) {
        this.removeRemoteUpdate(key);
      }
    }

    this.notifyRevision();

    await this.processRemoteUpdates();

    if (
      this.destroyed ||
      !this.synchronized ||
      this.failed
    ) {
      return;
    }

    this.flush();
  }

  /* ========================================
     Enqueue Local Yjs Update
  ======================================== */

  enqueue(update: Uint8Array): string {
    if (this.destroyed || this.failed) {
      throw new Error(
        "Collaboration update queue is unavailable.",
      );
    }

    if (
      !this.synchronized ||
      !this.documentId ||
      !this.options.socket.isConnected()
    ) {
      throw new Error(
        "Document is not synchronized.",
      );
    }

    validateUpdate(update);

    if (
      this.pending.size >=
        COLLABORATION_CONFIG.MAX_PENDING_UPDATES ||
      this.pendingBytes + update.byteLength >
        COLLABORATION_CONFIG.MAX_PENDING_UPDATE_BYTES
    ) {
      const error = new Error(
        "Pending collaboration update limit exceeded.",
      );

      this.fail(error);

      throw error;
    }

    const clientUpdateId = crypto.randomUUID();

    const pendingUpdate: PendingCodeUpdate = {
      clientUpdateId,

      update: new Uint8Array(update),

      baseRevision: this.revision,

      createdAt: Date.now(),

      retryCount: 0,
    };

    this.pending.set(
      clientUpdateId,
      pendingUpdate,
    );

    this.pendingBytes += update.byteLength;

    this.notifyPending();

    this.setSaveStatus("unsaved");

    this.flush();

    return clientUpdateId;
  }

  /* ========================================
     Client Rate Limiting
  ======================================== */

  private getSendDelay(): number {
    const now = Date.now();

    this.sendTimes = this.sendTimes.filter(
      (time) => now - time < 60_000,
    );

    const recent = this.sendTimes.filter(
      (time) => now - time < 1_000,
    );

    let delay = 0;

    if (
      recent.length >=
      COLLABORATION_CONFIG.MAX_UPDATES_PER_SECOND
    ) {
      delay = Math.max(
        delay,
        recent[0] + 1_000 - now,
      );
    }

    if (
      this.sendTimes.length >=
      COLLABORATION_CONFIG.MAX_UPDATES_PER_MINUTE
    ) {
      delay = Math.max(
        delay,
        this.sendTimes[0] + 60_000 - now,
      );
    }

    return Math.max(0, delay);
  }

  /* ========================================
     Send Next Pending Update
  ======================================== */

  flush(): void {
    if (
      this.destroyed ||
      this.failed ||
      !this.synchronized ||
      this.inFlightId !== null ||
      this.retryTimer !== null ||
      this.rateTimer !== null ||
      !this.documentId ||
      !this.options.socket.isConnected()
    ) {
      return;
    }

    const next =
      this.pending.values().next();

    if (next.done) {
      this.setSaveStatus("saved");

      return;
    }

    const delay = this.getSendDelay();

    if (delay > 0) {
      this.rateTimer = setTimeout(() => {
        this.rateTimer = null;

        this.flush();
      }, delay + 10);

      return;
    }

    const pending = next.value;

    const requestId = crypto.randomUUID();

    const payload: CodeUpdateRequest = {
      document_id: this.documentId,

      client_update_id: pending.clientUpdateId,

      update: encodeBase64(pending.update),

      update_format:
        COLLABORATION_CONFIG.UPDATE_FORMAT,

      base_revision: pending.baseRevision,
    };

    this.inFlightId = pending.clientUpdateId;

    this.requestId = requestId;

    this.setSaveStatus("saving");

    try {
      this.options.socket.send(
        COLLABORATION_EVENTS.UPDATE,

        { ...payload },

        requestId,
      );

      this.sendTimes.push(Date.now());

      this.ackTimer = setTimeout(() => {
        this.retryInFlight(
          new Error(
            "Code update acknowledgement timed out.",
          ),
        );
      }, CODE_SYNC_CONFIG.ACK_TIMEOUT_MS);
    } catch (error) {
      this.retryInFlight(error);
    }
  }

  /* ========================================
     Retry Pending Update
  ======================================== */

  private retryInFlight(
    error: unknown,
  ): void {
    const clientUpdateId = this.inFlightId;

    this.resetInFlight();

    if (
      this.destroyed ||
      clientUpdateId === null
    ) {
      return;
    }

    const pending =
      this.pending.get(clientUpdateId);

    if (!pending) return;

    if (!this.options.socket.isConnected()) {
      this.markDisconnected();

      return;
    }

    if (
      pending.retryCount >=
      CODE_SYNC_CONFIG.MAX_RETRIES
    ) {
      this.fail(error);

      return;
    }

    pending.retryCount += 1;

    this.setSaveStatus("unsaved");

    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;

      this.flush();
    }, CODE_SYNC_CONFIG.RETRY_INTERVAL_MS);
  }

  /* ========================================
     Receive Session Messages
  ======================================== */

  private readonly handleMessage = (
    message: SessionSocketMessage,
  ): void => {
    if (
      this.destroyed ||
      message.session_id !== this.options.sessionId
    ) {
      return;
    }

    try {
      switch (message.type) {
        case COLLABORATION_EVENTS.UPDATE_ACK:
          this.handleAcknowledgement(
            message,
          );

          break;

        case COLLABORATION_EVENTS.UPDATE:
          this.bufferRemoteUpdate(
            message.payload as unknown as CodeUpdateResponse,
          );

          break;

        case COLLABORATION_EVENTS.ERROR:
        case "error":
          this.handleServerError(message);

          break;

        default:
          break;
      }
    } catch (error) {
      this.fail(error);
    }
  };

  /* ========================================
     Handle Persistent Acknowledgement
  ======================================== */

  private handleAcknowledgement(
    message: SessionSocketMessage,
  ): void {
    if (
      this.inFlightId === null ||
      this.requestId === null ||
      message.request_id !== this.requestId
    ) {
      return;
    }

    const acknowledgement =
      message.payload as unknown as CodeUpdateAcknowledgement;

    if (
      acknowledgement.document_id !==
        this.documentId ||
      acknowledgement.client_update_id !==
        this.inFlightId ||
      acknowledgement.accepted !== true ||
      acknowledgement.persisted !== true ||
      !Number.isSafeInteger(
        acknowledgement.sequence,
      ) ||
      acknowledgement.sequence < 1 ||
      !Number.isSafeInteger(
        acknowledgement.revision,
      ) ||
      acknowledgement.revision < 0
    ) {
      throw new Error(
        "Invalid code update acknowledgement.",
      );
    }

    const pending = this.pending.get(
      acknowledgement.client_update_id,
    );

    if (!pending) return;

    this.pending.delete(
      acknowledgement.client_update_id,
    );

    this.pendingBytes -=
      pending.update.byteLength;

    this.resetInFlight();

    this.notifyPending();

    // A sequence gap means another persisted
    // update may not have been received.
    if (
      acknowledgement.sequence >
      this.sequence + 1
    ) {
      this.requireResynchronization();

      return;
    }

    this.sequence = Math.max(
      this.sequence,
      acknowledgement.sequence,
    );

    this.revision = Math.max(
      this.revision,
      acknowledgement.revision,
    );

    this.notifyRevision();

    this.setSaveStatus(
      this.pending.size > 0
        ? "unsaved"
        : "saved",
    );

    void this.processRemoteUpdates();

    this.flush();
  }

  /* ========================================
     Buffer Remote Update
  ======================================== */

  private bufferRemoteUpdate(
    update: CodeUpdateResponse,
  ): void {
    if (
      update.session_id !==
        this.options.sessionId ||
      (
        this.documentId !== null &&
        update.document_id !== this.documentId
      )
    ) {
      return;
    }

    if (
      update.update_format !==
        COLLABORATION_CONFIG.UPDATE_FORMAT ||
      !Number.isSafeInteger(update.sequence) ||
      update.sequence < 1 ||
      !Number.isSafeInteger(update.revision) ||
      update.revision < 0
    ) {
      throw new Error(
        "Invalid remote code update.",
      );
    }

    if (update.sequence <= this.sequence) {
      return;
    }

    const bytes = decodeBase64(
      update.update,

      COLLABORATION_CONFIG.MAX_UPDATE_BYTES,
    );

    validateUpdate(bytes);

    const existing = this.remoteBuffer.get(
      update.sequence,
    );

    if (existing) {
      if (
        existing.update !== update.update ||
        existing.checksum !== update.checksum ||
        existing.document_id !== update.document_id ||
        existing.revision !== update.revision
      ) {
        throw new Error(
          "Conflicting remote update sequence.",
        );
      }

      return;
    }

    if (
      this.remoteBuffer.size >=
        COLLABORATION_CONFIG.MAX_PENDING_UPDATES ||
      this.remoteBufferBytes + update.update.length >
        COLLABORATION_CONFIG.MAX_PENDING_UPDATE_BYTES
    ) {
      this.remoteBuffer.clear();

      this.remoteBufferBytes = 0;

      this.requireResynchronization();

      return;
    }

    this.remoteBuffer.set(
      update.sequence,

      update,
    );

    this.remoteBufferBytes +=
      update.update.length;

    if (this.synchronized) {
      void this.processRemoteUpdates();
    }
  }

  /* ========================================
     Remove Buffered Remote Update
  ======================================== */

  private removeRemoteUpdate(
    sequence: number,
  ): void {
    const update =
      this.remoteBuffer.get(sequence);

    if (!update) return;

    this.remoteBufferBytes -=
      update.update.length;

    this.remoteBuffer.delete(sequence);
  }

  /* ========================================
     Process Remote Updates In Order
  ======================================== */

  private async processRemoteUpdates():
    Promise<void> {
    if (
      this.destroyed ||
      this.failed ||
      !this.synchronized ||
      this.processingRemote
    ) {
      return;
    }

    this.processingRemote = true;

    const generation = this.generation;

    try {
      while (
        !this.destroyed &&
        this.synchronized &&
        generation === this.generation
      ) {
        // Discard updates already accounted for.
        for (const key of this.remoteBuffer.keys()) {
          if (key <= this.sequence) {
            this.removeRemoteUpdate(key);
          }
        }

        const nextSequence = this.sequence + 1;

        const update =
          this.remoteBuffer.get(nextSequence);

        if (!update) {
          // An outstanding local ACK may account
          // for the missing sequence.
          if (
            this.remoteBuffer.size > 0 &&
            this.inFlightId === null
          ) {
            this.requireResynchronization();
          }

          break;
        }

        const bytes = decodeBase64(
          update.update,

          COLLABORATION_CONFIG.MAX_UPDATE_BYTES,
        );

        const valid = await verifyChecksum(
          bytes,

          update.checksum,
        );

        if (
          this.destroyed ||
          !this.synchronized ||
          generation !== this.generation
        ) {
          return;
        }

        if (!valid) {
          throw new Error(
            "Remote update checksum mismatch.",
          );
        }

        if (update.sequence <= this.sequence) {
          this.removeRemoteUpdate(
            update.sequence,
          );

          continue;
        }

        this.options.manager.applyRemoteUpdate(
          bytes,
        );

        this.sequence = update.sequence;

        this.revision = Math.max(
          this.revision,

          update.revision,
        );

        this.removeRemoteUpdate(
          update.sequence,
        );

        this.notifyRevision();
      }
    } catch (error) {
      if (
        !this.destroyed &&
        generation === this.generation
      ) {
        this.reportError(error);

        this.requireResynchronization();
      }
    } finally {
      if (generation === this.generation) {
        this.processingRemote = false;
      }
    }
  }

  /* ========================================
     Handle Server Error
  ======================================== */

  private handleServerError(
    message: SessionSocketMessage,
  ): void {
    if (
      this.requestId === null ||
      message.request_id !== this.requestId
    ) {
      return;
    }

    const error = new Error(
      typeof message.payload.message === "string"
        ? message.payload.message
        : "Code update failed.",
    );

    if (message.payload.recoverable === true) {
      this.retryInFlight(error);

      return;
    }

    this.fail(error);
  }

  /* ========================================
     Request Resynchronization
  ======================================== */

  private requireResynchronization(): void {
    if (this.destroyed) return;

    this.beginSynchronization();

    this.setSaveStatus(
      this.pending.size > 0
        ? "unsaved"
        : "saved",
    );

    this.options.onResyncRequired?.();
  }

  /* ========================================
     Connection Lost
  ======================================== */

  markDisconnected(): void {
    if (this.destroyed) return;

    this.beginSynchronization();

    this.setSaveStatus(
      this.pending.size > 0
        ? "unsaved"
        : "saved",
    );
  }

  /* ========================================
     Failure Management
  ======================================== */

  private fail(error: unknown): void {
    if (this.destroyed) return;

    this.failed = true;

    this.synchronized = false;

    this.generation += 1;

    this.processingRemote = false;

    this.resetInFlight();

    this.clearRetryTimer();

    this.options.manager.setEditable(false);

    this.setSaveStatus("failed");

    this.reportError(error);
  }

  /* ========================================
     Destroy Update Queue
  ======================================== */

  destroy(): void {
    if (this.destroyed) return;

    this.destroyed = true;

    this.synchronized = false;

    this.generation += 1;

    this.resetInFlight();

    this.clearRetryTimer();

    if (this.unsubscribe !== null) {
      this.unsubscribe();

      this.unsubscribe = null;
    }

    this.pending.clear();

    this.remoteBuffer.clear();

    this.pendingBytes = 0;

    this.remoteBufferBytes = 0;

    this.sendTimes = [];

    this.processingRemote = false;

    this.options.manager.setEditable(false);
  }
}

export default CollaborationUpdates;