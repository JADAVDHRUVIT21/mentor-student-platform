import { apiClient } from "./client";

import { API_ENDPOINTS } from "./endpoints";

import {
  COLLABORATION_CONFIG,
  SUPPORTED_EDITOR_LANGUAGES,
} from "../types/collaboration";

import type {
  CodeDocumentDetailResponse,
  CodeDocumentStatusResponse,
  CodeDocumentSaveRequest,
  CodeDocumentSaveResponse,
  CodeSnapshotQueryParams,
  CodeSnapshotListResponse,
  CodeSnapshotDetailResponse,
  CodeDownloadResponse,
} from "../types/collaboration";

import {
  validateSourceCode,
} from "../utils/collaborationBinary";

/* ==========================================
   Request Options
========================================== */

export interface CollaborationRequestOptions {
  signal?: AbortSignal;
}

/* ==========================================
   UUID Validation
========================================== */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateUUID(
  value: string,
  fieldName: string,
): void {
  if (
    typeof value !== "string" ||
    !UUID_PATTERN.test(value)
  ) {
    throw new Error(`Invalid ${fieldName}.`);
  }
}

/* ==========================================
   Validate Session ID
========================================== */

function validateSessionId(
  sessionId: string,
): void {
  validateUUID(sessionId, "session ID");
}

/* ==========================================
   Validate Document ID
========================================== */

function validateDocumentId(
  documentId: string,
): void {
  validateUUID(documentId, "document ID");
}

/* ==========================================
   Validate Revision
========================================== */

function validateRevision(
  revision: number,
): void {
  if (
    !Number.isSafeInteger(revision) ||
    revision < 0
  ) {
    throw new Error("Invalid document revision.");
  }
}

/* ==========================================
   Validate Sequence
========================================== */

function validateSequence(
  sequence: number,
): void {
  if (
    !Number.isSafeInteger(sequence) ||
    sequence < 0
  ) {
    throw new Error("Invalid document sequence.");
  }
}

/* ==========================================
   Validate Programming Language
========================================== */

function validateLanguage(
  language: string,
): void {
  if (
    !SUPPORTED_EDITOR_LANGUAGES.some(
      (supported) => supported === language,
    )
  ) {
    throw new Error(
      "Unsupported programming language.",
    );
  }
}

/* ==========================================
   Validate Document Response
========================================== */

function validateDocumentResponse(
  response: CodeDocumentDetailResponse,
  sessionId: string,
): CodeDocumentDetailResponse {
  if (
    !response ||
    !response.document ||
    !response.permissions
  ) {
    throw new Error(
      "Invalid collaborative document response.",
    );
  }

  const document = response.document;

  if (document.session_id !== sessionId) {
    throw new Error(
      "Document session ID mismatch.",
    );
  }

  validateDocumentId(document.id);

  validateRevision(document.revision);

  validateSequence(
    document.last_update_sequence,
  );

  validateSequence(
    document.snapshot_sequence,
  );

  validateLanguage(
    document.programming_language,
  );

  if (
    document.update_format !==
    COLLABORATION_CONFIG.UPDATE_FORMAT
  ) {
    throw new Error(
      "Unsupported collaboration update format.",
    );
  }

  if (
    !Number.isSafeInteger(document.version) ||
    document.version < 1
  ) {
    throw new Error(
      "Invalid document version.",
    );
  }

  validateSourceCode(document.content);

  return response;
}

/* ==========================================
   Initialize Collaborative Document

   POST /sessions/{session_id}/code/initialize
========================================== */

export async function initializeCodeDocument(
  sessionId: string,

  options: CollaborationRequestOptions = {},
): Promise<CodeDocumentDetailResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.post<CodeDocumentDetailResponse>(
      API_ENDPOINTS.COLLABORATION.INITIALIZE(
        sessionId,
      ),

      undefined,

      {
        signal: options.signal,
      },
    );

  return validateDocumentResponse(
    response.data,
    sessionId,
  );
}

/* ==========================================
   Retrieve Collaborative Document

   GET /sessions/{session_id}/code
========================================== */

export async function getCodeDocument(
  sessionId: string,

  options: CollaborationRequestOptions = {},
): Promise<CodeDocumentDetailResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.get<CodeDocumentDetailResponse>(
      API_ENDPOINTS.COLLABORATION.DOCUMENT(
        sessionId,
      ),

      {
        signal: options.signal,
      },
    );

  return validateDocumentResponse(
    response.data,
    sessionId,
  );
}

/* ==========================================
   Save Collaborative Document

   POST /sessions/{session_id}/code/save
========================================== */

export async function saveCodeDocument(
  sessionId: string,

  payload: CodeDocumentSaveRequest = {},

  options: CollaborationRequestOptions = {},
): Promise<CodeDocumentSaveResponse> {
  validateSessionId(sessionId);

  if (
    payload.expected_revision !== undefined &&
    payload.expected_revision !== null
  ) {
    validateRevision(
      payload.expected_revision,
    );
  }

  const request: CodeDocumentSaveRequest = {
    expected_revision:
      payload.expected_revision ?? null,

    create_snapshot:
      payload.create_snapshot ?? false,
  };

  const response =
    await apiClient.post<CodeDocumentSaveResponse>(
      API_ENDPOINTS.COLLABORATION.SAVE(
        sessionId,
      ),

      request,

      {
        signal: options.signal,
      },
    );

  const data = response.data;

  if (
    !data ||
    data.session_id !== sessionId
  ) {
    throw new Error(
      "Invalid document save response.",
    );
  }

  validateDocumentId(data.document_id);

  validateRevision(data.revision);

  validateSequence(data.sequence);

  if (data.snapshot_id) {
    validateUUID(
      data.snapshot_id,
      "snapshot ID",
    );
  }

  return data;
}

/* ==========================================
   Retrieve Document Status

   GET /sessions/{session_id}/code/status
========================================== */

export async function getCodeDocumentStatus(
  sessionId: string,

  options: CollaborationRequestOptions = {},
): Promise<CodeDocumentStatusResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.get<CodeDocumentStatusResponse>(
      API_ENDPOINTS.COLLABORATION.STATUS(
        sessionId,
      ),

      {
        signal: options.signal,
      },
    );

  const data = response.data;

  if (
    !data ||
    data.session_id !== sessionId
  ) {
    throw new Error(
      "Invalid document status response.",
    );
  }

  validateDocumentId(data.document_id);

  validateRevision(data.revision);

  validateSequence(data.sequence);

  return data;
}

/* ==========================================
   Validate Snapshot Query Parameters
========================================== */

function validateSnapshotQuery(
  query: CodeSnapshotQueryParams,
): void {
  if (
    query.page !== undefined &&
    (
      !Number.isSafeInteger(query.page) ||
      query.page < 1
    )
  ) {
    throw new Error(
      "Invalid snapshot page.",
    );
  }

  if (
    query.page_size !== undefined &&
    (
      !Number.isSafeInteger(query.page_size) ||
      query.page_size < 1 ||
      query.page_size > 100
    )
  ) {
    throw new Error(
      "Snapshot page size must be between 1 and 100.",
    );
  }

  const supportedTypes = [
    "initial",
    "automatic",
    "manual",
    "recovery",
    "final",
  ];

  if (
    query.snapshot_type != null &&
    !supportedTypes.includes(
      query.snapshot_type,
    )
  ) {
    throw new Error(
      "Invalid snapshot type.",
    );
  }
}

/* ==========================================
   List Document Snapshots

   GET /sessions/{session_id}/code/snapshots
========================================== */

export async function getCodeSnapshots(
  sessionId: string,

  query: CodeSnapshotQueryParams = {},

  options: CollaborationRequestOptions = {},
): Promise<CodeSnapshotListResponse> {
  validateSessionId(sessionId);

  validateSnapshotQuery(query);

  const response =
    await apiClient.get<CodeSnapshotListResponse>(
      API_ENDPOINTS.COLLABORATION.SNAPSHOTS(
        sessionId,
      ),

      {
        params: {
          page: query.page ?? 1,

          page_size: query.page_size ?? 20,

          snapshot_type:
            query.snapshot_type ?? undefined,
        },

        signal: options.signal,
      },
    );

  const data = response.data;

  if (
    !data ||
    !Array.isArray(data.items)
  ) {
    throw new Error(
      "Invalid snapshot list response.",
    );
  }

  validateDocumentId(data.document_id);

  for (const snapshot of data.items) {
    validateUUID(
      snapshot.id,
      "snapshot ID",
    );

    if (
      snapshot.document_id !== data.document_id
    ) {
      throw new Error(
        "Snapshot document ID mismatch.",
      );
    }

    validateRevision(snapshot.revision);

    validateSequence(snapshot.sequence);
  }

  return data;
}

/* ==========================================
   Retrieve Individual Snapshot

   GET /sessions/{session_id}/code/snapshots/{snapshot_id}
========================================== */

export async function getCodeSnapshot(
  sessionId: string,

  snapshotId: string,

  options: CollaborationRequestOptions = {},
): Promise<CodeSnapshotDetailResponse> {
  validateSessionId(sessionId);

  validateUUID(
    snapshotId,
    "snapshot ID",
  );

  const response =
    await apiClient.get<CodeSnapshotDetailResponse>(
      API_ENDPOINTS.COLLABORATION.SNAPSHOT_DETAIL(
        sessionId,
        snapshotId,
      ),

      {
        signal: options.signal,
      },
    );

  const data = response.data;

  if (
    !data ||
    data.id !== snapshotId
  ) {
    throw new Error(
      "Invalid snapshot detail response.",
    );
  }

  validateDocumentId(data.document_id);

  validateRevision(data.revision);

  validateSequence(data.sequence);

  validateSourceCode(data.content);

  if (
    data.update_format !==
    COLLABORATION_CONFIG.UPDATE_FORMAT
  ) {
    throw new Error(
      "Unsupported snapshot update format.",
    );
  }

  return data;
}

/* ==========================================
   Retrieve Source Code for Download

   GET /sessions/{session_id}/code/download
========================================== */

export async function downloadCodeDocument(
  sessionId: string,

  options: CollaborationRequestOptions = {},
): Promise<CodeDownloadResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.get<CodeDownloadResponse>(
      API_ENDPOINTS.COLLABORATION.DOWNLOAD(
        sessionId,
      ),

      {
        signal: options.signal,
      },
    );

  const data = response.data;

  if (
    !data ||
    typeof data.file_name !== "string" ||
    data.file_name.trim().length === 0
  ) {
    throw new Error(
      "Invalid code download response.",
    );
  }

  validateDocumentId(data.document_id);

  validateRevision(data.revision);

  validateLanguage(
    data.programming_language,
  );

  validateSourceCode(data.content);

  return data;
}

/* ==========================================
   Collaboration API
========================================== */

export const collaborationApi = Object.freeze({
  initializeCodeDocument,

  getCodeDocument,

  saveCodeDocument,

  getCodeDocumentStatus,

  getCodeSnapshots,

  getCodeSnapshot,

  downloadCodeDocument,
});

/* ==========================================
   Default Export
========================================== */

export default collaborationApi;