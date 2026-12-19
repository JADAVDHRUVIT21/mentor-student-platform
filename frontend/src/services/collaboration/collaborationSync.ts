import {
  CODE_SYNC_CONFIG,
  COLLABORATION_CONFIG,
  COLLABORATION_EVENTS,
} from "../../types/collaboration";

import type {
  CodeSyncResponse,
  CodeSyncChunk,
  CodeSyncRequest,
  DocumentSyncStatus,
} from "../../types/collaboration";

import type {
  SessionSocket,
  SessionSocketMessage,
} from "../realtime/sessionSocket";

import type {
  CollaborationManager,
} from "./collaborationManager";

import { SyncAssembler } from "./syncAssembler";

/* ==========================================
   Synchronization Controller Options
========================================== */

export interface CollaborationSyncOptions {
  sessionId: string;

  socket: SessionSocket;

  manager: CollaborationManager;

  documentId?: string | null;

  onStatusChange?: (
    status: DocumentSyncStatus,
  ) => void;

  onProgress?: (progress: number) => void;

  onSynchronized?: (
    metadata: CodeSyncResponse,
  ) => void;

  onError?: (error: Error) => void;
}

/* ==========================================
   Synchronization Controller
========================================== */

export class CollaborationSync {
  private readonly options: CollaborationSyncOptions;

  private documentId: string | null;

  private revision = 0;

  private sequence = 0;

  private status: DocumentSyncStatus = "idle";

  private requestId: string | null = null;

  private assembler: SyncAssembler | null = null;

  private timeoutTimer:
    ReturnType<typeof setTimeout> | null = null;

  private retryTimer:
    ReturnType<typeof setTimeout> | null = null;

  private unsubscribe: (() => void) | null = null;

  private retryCount = 0;

  private generation = 0;

  private assembling = false;

  private destroyed = false;

  /* ========================================
     Constructor
  ======================================== */

  constructor(options: CollaborationSyncOptions) {
    this.options = options;

    this.documentId = options.documentId ?? null;
  }

  /* ========================================
     Public State
  ======================================== */

  getStatus(): DocumentSyncStatus {
    return this.status;
  }

  getDocumentId(): string | null {
    return this.documentId;
  }

  getRevision(): number {
    return this.revision;
  }

  getSequence(): number {
    return this.sequence;
  }

  isSynchronized(): boolean {
    return (
      !this.destroyed &&
      this.status === "synced" &&
      this.options.socket.isConnected() &&
      this.options.manager.isSynchronized()
    );
  }

  /* ========================================
     Status Management
  ======================================== */

  private setStatus(
    status: DocumentSyncStatus,
  ): void {
    if (this.status === status) {
      return;
    }

    this.status = status;

    this.options.onStatusChange?.(status);
  }

  /* ========================================
     Error Reporting
  ======================================== */

  private reportError(error: unknown): void {
    const normalized =
      error instanceof Error
        ? error
        : new Error(String(error));

    this.options.onError?.(normalized);
  }

  /* ========================================
     Clear Timers
  ======================================== */

  private clearTimers(): void {
    if (this.timeoutTimer !== null) {
      clearTimeout(this.timeoutTimer);

      this.timeoutTimer = null;
    }

    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);

      this.retryTimer = null;
    }
  }

  /* ========================================
     Reset Synchronization Request
  ======================================== */

  private resetRequest(): void {
    this.generation += 1;

    this.clearTimers();

    this.requestId = null;

    this.assembler = null;

    this.assembling = false;
  }

  /* ========================================
     Subscribe To WebSocket Events
  ======================================== */

  start(): void {
    if (this.destroyed) {
      throw new Error(
        "Synchronization controller is destroyed.",
      );
    }

    if (this.unsubscribe !== null) {
      return;
    }

    this.unsubscribe =
      this.options.socket.subscribe(
        this.handleMessage,
      );
  }

  /* ========================================
     Request Synchronization
  ======================================== */

  synchronize(): void {
    if (this.destroyed) {
      return;
    }

    this.start();

    this.retryCount = 0;

    this.sendSyncRequest();
  }

  /* ========================================
     Send Synchronization Request
  ======================================== */

  private sendSyncRequest(): void {
    if (this.destroyed) {
      return;
    }

    this.resetRequest();

    this.options.manager.setEditable(false);

    this.options.manager.setSynchronized(false);

    this.options.onProgress?.(0);

    if (!this.options.socket.isConnected()) {
      this.setStatus("out_of_sync");

      return;
    }

    this.setStatus("syncing");

    try {
      const payload: CodeSyncRequest = {
        document_id: this.documentId,

        last_known_sequence: this.sequence,

        last_known_revision: this.revision,

        update_format:
          COLLABORATION_CONFIG.UPDATE_FORMAT,

        state_vector:
          this.options.manager.getEncodedStateVector(),
      };

      const requestId = crypto.randomUUID();

      this.requestId = requestId;

      const generation = this.generation;

      this.options.socket.send(
        COLLABORATION_EVENTS.SYNC_REQUEST,

        { ...payload },

        requestId,
      );

      this.timeoutTimer = setTimeout(() => {
        if (
          this.destroyed ||
          generation !== this.generation
        ) {
          return;
        }

        this.handleFailure(
          new Error(
            "Document synchronization timed out.",
          ),
        );
      }, CODE_SYNC_CONFIG.TIMEOUT_MS);
    } catch (error) {
      this.handleFailure(error);
    }
  }

  /* ========================================
     Receive WebSocket Messages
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

    if (
      this.requestId === null ||
      message.request_id !== this.requestId
    ) {
      return;
    }

    try {
      switch (message.type) {
        case COLLABORATION_EVENTS.SYNC_RESPONSE:
          this.handleSyncResponse(
            message.payload as unknown as CodeSyncResponse,
          );

          break;

        case COLLABORATION_EVENTS.SYNC_CHUNK:
          this.handleSyncChunk(
            message.payload as unknown as CodeSyncChunk,
          );

          break;

        case COLLABORATION_EVENTS.ERROR:
          this.handleServerError(
            message.payload,
          );

          break;

        case "error":
          this.handleServerError(
            message.payload,
          );

          break;

        default:
          break;
      }
    } catch (error) {
      this.handleFailure(error);
    }
  };

  /* ========================================
     Validate Synchronization Metadata
  ======================================== */

  private validateMetadata(
    metadata: CodeSyncResponse,
  ): void {
    if (
      metadata.session_id !== this.options.sessionId
    ) {
      throw new Error(
        "Synchronization session mismatch.",
      );
    }

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      typeof metadata.document_id !== "string" ||
      !uuidPattern.test(metadata.document_id) ||
      typeof metadata.sync_id !== "string" ||
      !uuidPattern.test(metadata.sync_id)
    ) {
      throw new Error(
        "Invalid synchronization identifiers.",
      );
    }

    if (
      this.documentId !== null &&
      metadata.document_id !== this.documentId
    ) {
      throw new Error(
        "Synchronization document mismatch.",
      );
    }

    if (
      !Number.isSafeInteger(metadata.revision) ||
      metadata.revision < this.revision
    ) {
      throw new Error(
        "Invalid synchronization revision.",
      );
    }

    if (
      !Number.isSafeInteger(metadata.sequence) ||
      metadata.sequence < this.sequence
    ) {
      throw new Error(
        "Invalid synchronization sequence.",
      );
    }

    if (
      metadata.update_format !==
      COLLABORATION_CONFIG.UPDATE_FORMAT
    ) {
      throw new Error(
        "Unsupported synchronization format.",
      );
    }

    if (
      metadata.programming_language !== "python" &&
      metadata.programming_language !== "javascript"
    ) {
      throw new Error(
        "Unsupported programming language.",
      );
    }

    if (
      typeof metadata.file_name !== "string" ||
      metadata.file_name.length === 0 ||
      metadata.file_name.length >
        COLLABORATION_CONFIG.MAX_FILE_NAME_LENGTH
    ) {
      throw new Error(
        "Invalid document file name.",
      );
    }
  }

  /* ========================================
     Handle Synchronization Response
  ======================================== */

  private handleSyncResponse(
    metadata: CodeSyncResponse,
  ): void {
    if (this.status !== "syncing") {
      return;
    }

    if (this.assembler !== null) {
      throw new Error(
        "Duplicate synchronization response.",
      );
    }

    this.validateMetadata(metadata);

    this.assembler = new SyncAssembler(
      metadata,
    );

    this.options.onProgress?.(0);
  }

  /* ========================================
     Handle Synchronization Chunk
  ======================================== */

  private handleSyncChunk(
    chunk: CodeSyncChunk,
  ): void {
    if (
      this.status !== "syncing" ||
      this.assembling
    ) {
      return;
    }

    const assembler = this.assembler;

    if (assembler === null) {
      throw new Error(
        "Synchronization metadata is missing.",
      );
    }

    assembler.addChunk(chunk);

    this.options.onProgress?.(
      Math.min(99, assembler.getProgress()),
    );

    if (assembler.isComplete()) {
      this.assembling = true;

      void this.completeSynchronization(
        assembler,

        this.generation,
      );
    }
  }

  /* ========================================
     Complete Synchronization
  ======================================== */

  private async completeSynchronization(
    assembler: SyncAssembler,

    generation: number,
  ): Promise<void> {
    try {
      const state = await assembler.assemble();

      if (
        this.destroyed ||
        generation !== this.generation ||
        assembler !== this.assembler
      ) {
        return;
      }

      if (!this.options.socket.isConnected()) {
        this.markDisconnected();

        return;
      }

      const metadata = assembler.getMetadata();

      this.options.manager.applySynchronizationState(
        state,
      );

      this.documentId = metadata.document_id;

      this.revision = metadata.revision;

      this.sequence = metadata.sequence;

      this.retryCount = 0;

      this.resetRequest();

      this.setStatus("synced");

      this.options.onProgress?.(100);

      this.options.onSynchronized?.(
        metadata,
      );

      // Editing remains disabled until the
      // update queue and permissions are ready.
    } catch (error) {
      if (
        this.destroyed ||
        generation !== this.generation
      ) {
        return;
      }

      this.handleFailure(error);
    }
  }

  /* ========================================
     Handle Server Error
  ======================================== */

  private handleServerError(
    payload: Record<string, unknown>,
  ): void {
    const message =
      typeof payload.message === "string"
        ? payload.message
        : "Collaboration synchronization failed.";

    const recoverable =
      payload.recoverable === true;

    this.handleFailure(
      new Error(message),

      recoverable,
    );
  }

  /* ========================================
     Failure And Retry Management
  ======================================== */

  private handleFailure(
    error: unknown,

    recoverable = true,
  ): void {
    if (this.destroyed) {
      return;
    }

    this.resetRequest();

    this.options.manager.setEditable(false);

    this.options.manager.setSynchronized(false);

    this.reportError(error);

    if (
      !recoverable ||
      this.retryCount >= CODE_SYNC_CONFIG.MAX_RETRIES
    ) {
      this.setStatus("failed");

      return;
    }

    if (!this.options.socket.isConnected()) {
      this.setStatus("out_of_sync");

      return;
    }

    this.retryCount += 1;

    this.setStatus("out_of_sync");

    const generation = this.generation;

    this.retryTimer = setTimeout(() => {
      if (
        this.destroyed ||
        generation !== this.generation
      ) {
        return;
      }

      this.sendSyncRequest();
    }, CODE_SYNC_CONFIG.RETRY_INTERVAL_MS);
  }

  /* ========================================
     Handle Disconnection
  ======================================== */

  markDisconnected(): void {
    if (this.destroyed) {
      return;
    }

    this.resetRequest();

    this.options.manager.setEditable(false);

    this.options.manager.setSynchronized(false);

    this.options.onProgress?.(0);

    this.setStatus("out_of_sync");
  }

  /* ========================================
     Handle Reconnection
  ======================================== */

  reconnect(): void {
    if (
      this.destroyed ||
      !this.options.socket.isConnected()
    ) {
      return;
    }

    this.synchronize();
  }

  /* ========================================
     Destroy Synchronization Controller
  ======================================== */

  destroy(): void {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;

    this.resetRequest();

    if (this.unsubscribe !== null) {
      this.unsubscribe();

      this.unsubscribe = null;
    }

    this.options.manager.setEditable(false);

    this.options.manager.setSynchronized(false);

    this.setStatus("idle");
  }
}

export default CollaborationSync;