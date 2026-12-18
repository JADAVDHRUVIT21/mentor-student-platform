import { apiClient } from "./client";

import type {
  CodeDocumentDetailResponse,
  CodeDocumentStatusResponse,
} from "../types/collaboration";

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

function validateSessionId(
  sessionId: string,
): void {
  if (
    typeof sessionId !== "string" ||
    !UUID_PATTERN.test(sessionId)
  ) {
    throw new Error("Invalid session ID.");
  }
}

/* ==========================================
   Document Endpoint
========================================== */

function getDocumentEndpoint(
  sessionId: string,
): string {
  validateSessionId(sessionId);

  return `/sessions/${sessionId}/code`;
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
    !response.permissions ||
    response.document.session_id !== sessionId
  ) {
    throw new Error(
      "Invalid collaborative document response.",
    );
  }

  if (!UUID_PATTERN.test(response.document.id)) {
    throw new Error("Invalid document ID.");
  }

  if (
    response.document.update_format !== "yjs-v1"
  ) {
    throw new Error(
      "Unsupported collaboration update format.",
    );
  }

  if (
    response.document.programming_language !== "python" &&
    response.document.programming_language !== "javascript"
  ) {
    throw new Error(
      "Unsupported programming language.",
    );
  }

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
  const endpoint =
    getDocumentEndpoint(sessionId);

  const response =
    await apiClient.post<CodeDocumentDetailResponse>(
      `${endpoint}/initialize`,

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
  const endpoint =
    getDocumentEndpoint(sessionId);

  const response =
    await apiClient.get<CodeDocumentDetailResponse>(
      endpoint,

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
   Retrieve Document Status

   GET /sessions/{session_id}/code/status
========================================== */

export async function getCodeDocumentStatus(
  sessionId: string,

  options: CollaborationRequestOptions = {},
): Promise<CodeDocumentStatusResponse> {
  const endpoint =
    getDocumentEndpoint(sessionId);

  const response =
    await apiClient.get<CodeDocumentStatusResponse>(
      `${endpoint}/status`,

      {
        signal: options.signal,
      },
    );

  if (
    response.data.session_id !== sessionId
  ) {
    throw new Error(
      "Invalid document status response.",
    );
  }

  return response.data;
}

/* ==========================================
   Collaboration API
========================================== */

export const collaborationApi = Object.freeze({
  initializeCodeDocument,

  getCodeDocument,

  getCodeDocumentStatus,
});

export default collaborationApi;