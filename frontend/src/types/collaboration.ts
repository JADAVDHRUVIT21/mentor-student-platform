/* ==========================================
   Collaboration Shared Types
========================================== */

export type CollaborationUpdateFormat = "yjs-v1";

export type EditorLanguage = "python" | "javascript";

export type DocumentStatus =
  | "active"
  | "locked"
  | "archived";

export type DocumentSyncStatus =
  | "idle"
  | "syncing"
  | "synced"
  | "out_of_sync"
  | "failed";

export type DocumentSaveStatus =
  | "saved"
  | "unsaved"
  | "saving"
  | "failed";

export type DocumentSnapshotType =
  | "initial"
  | "automatic"
  | "manual"
  | "recovery"
  | "final";

export type DocumentUpdateSource =
  | "client"
  | "server"
  | "recovery";

export type CollaborationParticipantRole =
  | "mentor"
  | "student";

/* ==========================================
   Collaboration Configuration
========================================== */

export const COLLABORATION_CONFIG = Object.freeze({
  PROTOCOL_VERSION: "1.0",

  DOCUMENT_VERSION: 1,

  CRDT_ENGINE: "yjs",

  UPDATE_FORMAT: "yjs-v1" as const,

  DOCUMENT_ROOT: "code",

  MAX_DOCUMENTS_PER_SESSION: 1,

  MAX_PARTICIPANTS: 2,

  MAX_FILE_NAME_LENGTH: 100,

  MAX_DOCUMENT_CHARACTERS: 100_000,

  MAX_DOCUMENT_LINES: 10_000,

  MAX_DOCUMENT_BYTES: 128 * 1024,

  MAX_UPDATE_BYTES: 128 * 1024,

  MAX_STATE_BYTES: 2 * 1024 * 1024,

  MAX_STATE_VECTOR_BYTES: 16 * 1024,

  MAX_WEBSOCKET_MESSAGE_BYTES: 256 * 1024,

  MAX_UPDATES_PER_SECOND: 30,

  MAX_UPDATES_PER_MINUTE: 900,

  MAX_PENDING_UPDATES: 500,

  MAX_PENDING_UPDATE_BYTES: 8 * 1024 * 1024,

  AUTO_SAVE_ENABLED: true,

  AUTO_SAVE_INTERVAL_MS: 5_000,

  SAVE_DEBOUNCE_MS: 1_000,

  SAVE_TIMEOUT_MS: 10_000,

  SAVE_RETRY_INTERVAL_MS: 2_000,

  MAX_SAVE_RETRIES: 3,

  SNAPSHOT_INTERVAL_MS: 60_000,

  SNAPSHOT_UPDATE_THRESHOLD: 100,

  SNAPSHOT_RETENTION_COUNT: 10,

  CURSOR_UPDATE_INTERVAL_MS: 100,

  MAX_CURSOR_UPDATES_PER_SECOND: 10,

  MAX_CURSOR_LINE: 10_000,

  MAX_CURSOR_COLUMN: 100_001,

  MAX_AWARENESS_BYTES: 4 * 1024,

  AWARENESS_TIMEOUT_MS: 30_000,

  AWARENESS_REFRESH_INTERVAL_MS: 10_000,

  RAW_AWARENESS_ENABLED: false,
});

/* ==========================================
   Supported Programming Languages
========================================== */

export const SUPPORTED_EDITOR_LANGUAGES = [
  "python",
  "javascript",
] as const;

export const EDITOR_LANGUAGE_CONFIG = Object.freeze({
  python: {
    label: "Python",
    monacoLanguage: "python",
    fileName: "main.py",
    extension: ".py",
  },

  javascript: {
    label: "JavaScript",
    monacoLanguage: "javascript",
    fileName: "main.js",
    extension: ".js",
  },
});

/* ==========================================
   Participant Colors
========================================== */

export const PARTICIPANT_CURSOR_COLORS = Object.freeze({
  mentor: "#8B5CF6",

  student: "#14B8A6",
});

/* ==========================================
   Document Permissions
========================================== */

export interface CodeDocumentPermissions {
  can_view: boolean;

  can_edit: boolean;

  can_sync: boolean;

  can_save: boolean;

  can_download: boolean;

  can_view_snapshots: boolean;
}

/* ==========================================
   Code Document Response
========================================== */

export interface CodeDocumentResponse {
  id: string;

  session_id: string;

  file_name: string;

  programming_language: EditorLanguage;

  status: DocumentStatus;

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

/* ==========================================
   Document Detail Response
========================================== */

export interface CodeDocumentDetailResponse {
  document: CodeDocumentResponse;

  permissions: CodeDocumentPermissions;

  sync_status: DocumentSyncStatus;

  save_status: DocumentSaveStatus;

  server_time: string;
}

/* ==========================================
   CRDT Update Request
========================================== */

export interface CodeUpdateRequest {
  document_id: string;

  client_update_id: string;

  update: string;

  update_format: CollaborationUpdateFormat;

  base_revision: number;
}

/* ==========================================
   CRDT Update Response
========================================== */

export interface CodeUpdateResponse {
  document_id: string;

  session_id: string;

  client_update_id: string;

  actor_id?: string | null;

  sequence: number;

  revision: number;

  update: string;

  update_format: CollaborationUpdateFormat;

  source: DocumentUpdateSource;

  checksum: string;

  created_at: string;
}

/* ==========================================
   Update Acknowledgement
========================================== */

export interface CodeUpdateAcknowledgement {
  document_id: string;

  client_update_id: string;

  sequence: number;

  revision: number;

  accepted: true;

  duplicate: boolean;

  persisted: true;

  saved_at: string;
}

/* ==========================================
   Document Synchronization Request
========================================== */

export interface CodeSyncRequest {
  document_id?: string | null;

  state_vector?: string | null;

  last_known_sequence: number;

  last_known_revision: number;

  update_format: CollaborationUpdateFormat;
}

/* ==========================================
   Document Synchronization Response
========================================== */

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

/* ==========================================
   Synchronization Chunk
========================================== */

export interface CodeSyncChunk {
  sync_id: string;

  document_id: string;

  chunk_index: number;

  total_chunks: number;

  data: string;
}

/* ==========================================
   Synchronization Configuration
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
   Synchronization Buffer
========================================== */

export interface CodeSyncBuffer {
  requestId: string;

  metadata: CodeSyncResponse;

  chunks: Map<number, Uint8Array>;

  receivedBytes: number;

  startedAt: number;
}

/* ==========================================
   Cursor Position
========================================== */

export interface CursorPosition {
  line_number: number;

  column: number;
}

/* ==========================================
   Cursor Selection
========================================== */

export interface CursorSelection {
  anchor: CursorPosition;

  head: CursorPosition;
}

/* ==========================================
   Cursor Update Request
========================================== */

export interface CodeCursorUpdateRequest {
  document_id: string;

  position?: CursorPosition | null;

  selection?: CursorSelection | null;

  revision: number;

  is_active: boolean;
}

/* ==========================================
   Cursor Update Response
========================================== */

export interface CodeCursorUpdateResponse
  extends CodeCursorUpdateRequest {
  user_id: string;

  full_name: string;

  role: CollaborationParticipantRole;

  color: string;

  updated_at: string;
}

/* ==========================================
   Collaboration Participant
========================================== */

export interface CollaborationParticipant {
  user_id: string;

  full_name: string;

  role: CollaborationParticipantRole;

  avatar_url?: string | null;

  color: string;

  is_online: boolean;

  cursor?: CursorPosition | null;

  selection?: CursorSelection | null;

  last_active_at?: string | null;
}

/* ==========================================
   Collaboration Presence
========================================== */

export interface CollaborationPresenceResponse {
  document_id: string;

  session_id: string;

  participants: CollaborationParticipant[];

  online_count: number;

  server_time: string;
}

/* ==========================================
   Document Save Request
========================================== */

export interface CodeDocumentSaveRequest {
  expected_revision?: number | null;

  create_snapshot?: boolean;
}

/* ==========================================
   Document Save Response
========================================== */

export interface CodeDocumentSaveResponse {
  document_id: string;

  session_id: string;

  revision: number;

  sequence: number;

  save_status: DocumentSaveStatus;

  saved_at?: string | null;

  snapshot_id?: string | null;

  message: string;
}

/* ==========================================
   Document Snapshot Response
========================================== */

export interface CodeSnapshotResponse {
  id: string;

  document_id: string;

  snapshot_type: DocumentSnapshotType;

  version: number;

  revision: number;

  sequence: number;

  update_format: CollaborationUpdateFormat;

  checksum: string;

  created_by?: string | null;

  created_at: string;

  character_count: number;

  line_count: number;

  content_size_bytes: number;

  crdt_state_size_bytes: number;

  state_vector_size_bytes: number;
}

/* ==========================================
   Snapshot Detail Response
========================================== */

export interface CodeSnapshotDetailResponse
  extends CodeSnapshotResponse {
  content: string;
}

/* ==========================================
   Snapshot Query Parameters
========================================== */

export interface CodeSnapshotQueryParams {
  page?: number;

  page_size?: number;

  snapshot_type?: DocumentSnapshotType | null;
}

/* ==========================================
   Snapshot List Response
========================================== */

export interface CodeSnapshotListResponse {
  document_id: string;

  items: CodeSnapshotResponse[];

  total: number;

  page: number;

  page_size: number;

  total_pages: number;
}

/* ==========================================
   Code Download Response
========================================== */

export interface CodeDownloadResponse {
  document_id: string;

  file_name: string;

  programming_language: EditorLanguage;

  content: string;

  revision: number;

  downloaded_at: string;
}

/* ==========================================
   Document Status Response
========================================== */

export interface CodeDocumentStatusResponse {
  document_id: string;

  session_id: string;

  status: DocumentStatus;

  sync_status: DocumentSyncStatus;

  save_status: DocumentSaveStatus;

  revision: number;

  sequence: number;

  last_saved_at?: string | null;

  server_time: string;
}

/* ==========================================
   Collaboration Error Codes
========================================== */

export type CollaborationErrorCode =
  | "document_not_found"
  | "document_already_exists"
  | "document_locked"
  | "document_archived"
  | "document_too_large"
  | "invalid_document"
  | "invalid_update"
  | "update_too_large"
  | "invalid_state_vector"
  | "invalid_cursor"
  | "invalid_awareness"
  | "unsupported_language"
  | "unsupported_update_format"
  | "permission_denied"
  | "session_not_active"
  | "session_ended"
  | "sync_failed"
  | "sync_timeout"
  | "save_failed"
  | "save_timeout"
  | "recovery_failed"
  | "rate_limit_exceeded"
  | "cache_capacity_exceeded"
  | "service_unavailable"
  | "internal_error";

/* ==========================================
   Collaboration Error Response
========================================== */

export interface CollaborationErrorResponse {
  code: CollaborationErrorCode;

  message: string;

  document_id?: string | null;

  client_update_id?: string | null;

  recoverable: boolean;

  server_time: string;
}

/* ==========================================
   Collaboration WebSocket Events
========================================== */

export const COLLABORATION_EVENTS = Object.freeze({
  SYNC_REQUEST: "code.sync_request",

  SYNC_RESPONSE: "code.sync_response",

  SYNC_CHUNK: "code.sync_chunk",

  UPDATE: "code.update",

  UPDATE_ACK: "code.update_ack",

  CURSOR_UPDATE: "code.cursor_update",

  PRESENCE: "code.presence",

  ERROR: "code.error",
} as const);

export type CollaborationEventType =
  (typeof COLLABORATION_EVENTS)[keyof typeof COLLABORATION_EVENTS];

/* ==========================================
   Local Pending Update
========================================== */

export interface PendingCodeUpdate {
  clientUpdateId: string;

  update: Uint8Array;

  baseRevision: number;

  createdAt: number;

  retryCount: number;
}

/* ==========================================
   Local Editor Statistics
========================================== */

export interface EditorStatistics {
  characters: number;

  lines: number;

  bytes: number;
}

/* ==========================================
   Calculate Editor Statistics
========================================== */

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