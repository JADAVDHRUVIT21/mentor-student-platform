
import {
  CODE_SYNC_CONFIG,
  COLLABORATION_CONFIG,
} from "../../types/collaboration";

import type {
  CodeSyncResponse,
  CodeSyncChunk,
} from "../../types/collaboration";

import {
  decodeBase64,
  mergeBinaryChunks,
  calculateChecksum,
} from "../../utils/collaborationBinary";

/* ==========================================
   Synchronization Chunk Assembler
========================================== */

export class SyncAssembler {
  private readonly metadata: CodeSyncResponse;

  private readonly chunks =
    new Map<number, Uint8Array>();

  private receivedBytes = 0;

  private readonly startedAt = Date.now();

  constructor(metadata: CodeSyncResponse) {
    /* Validate synchronization format */

    if (metadata.update_format !== "yjs-v1") {
      throw new Error(
        "Unsupported synchronization format.",
      );
    }

    /* Validate synchronization size */

    if (
      !Number.isSafeInteger(
        metadata.total_size_bytes,
      ) ||
      metadata.total_size_bytes < 1 ||
      metadata.total_size_bytes >
        COLLABORATION_CONFIG.MAX_STATE_BYTES
    ) {
      throw new Error(
        "Invalid synchronization size.",
      );
    }

    /* Calculate expected chunk count */

    const expectedChunks = Math.ceil(
      metadata.total_size_bytes /
        CODE_SYNC_CONFIG.MAX_CHUNK_BYTES,
    );

    if (
      !Number.isSafeInteger(
        metadata.total_chunks,
      ) ||
      metadata.total_chunks !== expectedChunks ||
      metadata.total_chunks >
        CODE_SYNC_CONFIG.MAX_CHUNKS
    ) {
      throw new Error(
        "Invalid synchronization chunk count.",
      );
    }

    /* Validate SHA-256 checksum */

    if (
      typeof metadata.checksum !== "string" ||
      !/^[0-9a-f]{64}$/i.test(metadata.checksum)
    ) {
      throw new Error(
        "Invalid synchronization checksum.",
      );
    }

    this.metadata = { ...metadata };
  }

  /* ========================================
     Metadata
  ======================================== */

  getMetadata(): CodeSyncResponse {
    return { ...this.metadata };
  }

  /* ========================================
     Timeout
  ======================================== */

  isExpired(): boolean {
    return (
      Date.now() - this.startedAt >=
      CODE_SYNC_CONFIG.TIMEOUT_MS
    );
  }

  /* ========================================
     Receive Chunk
  ======================================== */

  addChunk(chunk: CodeSyncChunk): void {
    if (this.isExpired()) {
      throw new Error(
        "Document synchronization timed out.",
      );
    }

    /* Validate chunk identity */

    if (
      chunk.sync_id !== this.metadata.sync_id ||
      chunk.document_id !==
        this.metadata.document_id ||
      chunk.total_chunks !==
        this.metadata.total_chunks
    ) {
      throw new Error(
        "Synchronization chunk does not match.",
      );
    }

    /* Validate chunk index */

    if (
      !Number.isSafeInteger(chunk.chunk_index) ||
      chunk.chunk_index < 0 ||
      chunk.chunk_index >=
        this.metadata.total_chunks
    ) {
      throw new Error(
        "Invalid synchronization chunk index.",
      );
    }

    /* Decode binary data */

    const bytes = decodeBase64(
      chunk.data,
      CODE_SYNC_CONFIG.MAX_CHUNK_BYTES,
    );

    /* Validate expected chunk size */

    const expectedSize = Math.min(
      CODE_SYNC_CONFIG.MAX_CHUNK_BYTES,

      this.metadata.total_size_bytes -
        chunk.chunk_index *
          CODE_SYNC_CONFIG.MAX_CHUNK_BYTES,
    );

    if (bytes.byteLength !== expectedSize) {
      throw new Error(
        "Invalid synchronization chunk size.",
      );
    }

    /* Handle duplicate chunks */

    const existing = this.chunks.get(
      chunk.chunk_index,
    );

    if (existing) {
      const identical =
        existing.byteLength === bytes.byteLength &&
        existing.every(
          (byte, index) => byte === bytes[index],
        );

      if (!identical) {
        throw new Error(
          "Conflicting synchronization chunk.",
        );
      }

      return;
    }

    /* Prevent payload overflow */

    if (
      this.receivedBytes + bytes.byteLength >
      this.metadata.total_size_bytes
    ) {
      throw new Error(
        "Synchronization payload is too large.",
      );
    }

    /* Store validated chunk */

    this.chunks.set(
      chunk.chunk_index,
      bytes,
    );

    this.receivedBytes += bytes.byteLength;
  }

  /* ========================================
     Synchronization Progress
  ======================================== */

  getProgress(): number {
    if (this.isComplete()) {
      return 100;
    }

    return Math.min(
      99,

      Math.floor(
        (this.receivedBytes /
          this.metadata.total_size_bytes) *
          100,
      ),
    );
  }

  /* ========================================
     Completion Check
  ======================================== */

  isComplete(): boolean {
    return (
      this.chunks.size ===
        this.metadata.total_chunks &&
      this.receivedBytes ===
        this.metadata.total_size_bytes
    );
  }

  /* ========================================
     Assemble and Verify Document
  ======================================== */

  async assemble(): Promise<Uint8Array> {
    if (!this.isComplete()) {
      throw new Error(
        "Synchronization chunks are incomplete.",
      );
    }

    const orderedChunks: Uint8Array[] = [];

    /* Assemble chunks in correct order */

    for (
      let index = 0;
      index < this.metadata.total_chunks;
      index++
    ) {
      const chunk = this.chunks.get(index);

      if (!chunk) {
        throw new Error(
          `Missing synchronization chunk ${index}.`,
        );
      }

      orderedChunks.push(chunk);
    }

    /* Merge binary chunks */

    const result = mergeBinaryChunks(
      orderedChunks,
      COLLABORATION_CONFIG.MAX_STATE_BYTES,
    );

    /* Verify assembled payload size */

    if (
      result.byteLength !==
      this.metadata.total_size_bytes
    ) {
      throw new Error(
        "Synchronization size verification failed.",
      );
    }

    /* Verify SHA-256 checksum */

    const checksum = await calculateChecksum(
      result,
    );

    if (
      checksum.toLowerCase() !==
      this.metadata.checksum.toLowerCase()
    ) {
      throw new Error(
        "Document checksum verification failed.",
      );
    }

    return result;
  }

  /* ========================================
     Cleanup
  ======================================== */

  clear(): void {
    this.chunks.clear();

    this.receivedBytes = 0;
  }
}

export default SyncAssembler;
