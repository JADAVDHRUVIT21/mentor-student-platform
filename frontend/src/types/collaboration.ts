
/* ==========================================
   Collaboration Types
========================================== */

export type CollaborationUpdateFormat = "yjs-v1";

export type EditorLanguage = string;

export interface CodeDocumentPermissions {
  can_view: boolean;
  can_edit: boolean;
  can_save?: boolean;
  can_lock?: boolean;
  can_unlock?: boolean;
  can_archive?: boolean;
}

/* ==========================================
   Collaboration Configuration
========================================== */

export const COLLABORATION_CONFIG = Object.freeze({
  MAX_STATE_BYTES: 2 * 1024 * 1024,
});

/* ==========================================
   Backend Document Types
========================================== */

export interface CodeDocumentResponse {
  id: string;
  session_id: string;
  file_name: string;
  programming_language: EditorLanguage;
  status: string;
  content: string;
  version: number;
  revision: number;
  last_update_sequence: number;
  snapshot_sequence: number;
  update_format: CollaborationUpdateFormat;

  created_by?: string | null;
  last_edited_by?: string | null;

  created_at: string;
  updated_at: string;

  last_saved_at?: string | null;
  last_snapshot_at?: string | null;
  locked_at?: string | null;
  archived_at?: string | null;

  character_count: number;
  line_count: number;
  content_size_bytes: number;
  is_editable: boolean;
}

export interface CodeDocumentDetailResponse {
  document: CodeDocumentResponse;
  permissions: CodeDocumentPermissions;
  sync_status: string;
  save_status: string;
  server_time: string;
}

/* ==========================================
   Document Synchronization
========================================== */

export interface CodeSyncRequest {
  document_id?: string | null;
  state_vector?: string | null;
  last_known_sequence: number;
  last_known_revision: number;
  update_format: CollaborationUpdateFormat;
}

export interface CodeSyncResponse {
  sync_id: string;
  document_id: string;
  session_id: string;

  programming_language: EditorLanguage;
  file_name: string;

  version: number;
  revision: number;
  sequence: number;

  update_format: CollaborationUpdateFormat;
  state_vector: string;

  full_sync: boolean;
  total_chunks: number;
  total_size_bytes: number;

  checksum: string;
  server_time: string;
}

export interface CodeSyncChunk {
  sync_id: string;
  document_id: string;
  chunk_index: number;
  total_chunks: number;
  data: string;
}

/* ==========================================
   Document Status
========================================== */

export interface CodeDocumentStatusResponse {
  document_id: string;
  session_id: string;
  status: string;
  sync_status: string;
  save_status: string;
  revision: number;
  sequence: number;
  last_saved_at?: string | null;
  server_time: string;
}

/* ==========================================
   Document Synchronization Configuration
========================================== */

const MAX_CHUNK_BYTES = 64 * 1024;

export const CODE_SYNC_CONFIG = Object.freeze({
  MAX_CHUNK_BYTES,

  MAX_CHUNKS: Math.ceil(
    COLLABORATION_CONFIG.MAX_STATE_BYTES /
      MAX_CHUNK_BYTES,
  ),

  TIMEOUT_MS: 10_000,

  RETRY_INTERVAL_MS: 2_000,

  MAX_RETRIES: 3,

  ACK_TIMEOUT_MS: 10_000,
});

/* ==========================================
   Local Synchronization Buffer
========================================== */

export interface CodeSyncBuffer {
  requestId: string;
  metadata: CodeSyncResponse;
  chunks: Map<number, Uint8Array>;
  receivedBytes: number;
  startedAt: number;
}

/* ==========================================
   Local Editor Statistics
========================================== */

export interface EditorStatistics {
  characters: number;
  lines: number;
  bytes: number;
}

export function getEditorStatistics(
  content: string,
): EditorStatistics {
  const normalized = content
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  return {
    characters: Array.from(content).length,

    lines: normalized.split("\n").length,

    bytes: new TextEncoder().encode(content).byteLength,
  };
}
