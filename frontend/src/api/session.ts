/**
 * Mentor Student Platform
 * Session API Service
 *
 * Handles session booking, management, permissions,
 * waiting rooms and session event history.
 *
 * Based on backend OpenAPI 3.1.0.
 */

import { apiClient } from "./client";

import type {
  SessionCreate,
  SessionDetailResponse,
  SessionListParams,
  SessionListResponse,
  SessionActionResponse,
  SessionRejectRequest,
  SessionCancelRequest,
  SessionAccessResponse,
  SessionJoinResponse,
  SessionEventListParams,
  SessionEventListResponse,
} from "../types/session";

// ============================================================
// SESSION API PATHS
// ============================================================

const SESSION_API_PATHS = Object.freeze({
  BASE: "/sessions",

  ME: "/sessions/me",

  DETAIL: (sessionId: string): string =>
    `/sessions/${encodeURIComponent(sessionId)}`,

  ACCEPT: (sessionId: string): string =>
    `/sessions/${encodeURIComponent(sessionId)}/accept`,

  REJECT: (sessionId: string): string =>
    `/sessions/${encodeURIComponent(sessionId)}/reject`,

  CANCEL: (sessionId: string): string =>
    `/sessions/${encodeURIComponent(sessionId)}/cancel`,

  ACCESS: (sessionId: string): string =>
    `/sessions/${encodeURIComponent(sessionId)}/access`,

  JOIN: (sessionId: string): string =>
    `/sessions/${encodeURIComponent(sessionId)}/join`,

  START: (sessionId: string): string =>
    `/sessions/${encodeURIComponent(sessionId)}/start`,

  END: (sessionId: string): string =>
    `/sessions/${encodeURIComponent(sessionId)}/end`,

  EVENTS: (sessionId: string): string =>
    `/sessions/${encodeURIComponent(sessionId)}/events`,
});

// ============================================================
// REQUEST OPTIONS
// ============================================================

export interface SessionRequestOptions {
  signal?: AbortSignal;
}

// ============================================================
// UUID VALIDATION
// ============================================================

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateSessionId(sessionId: string): void {
  if (!UUID_PATTERN.test(sessionId)) {
    throw new Error("Invalid session ID.");
  }
}

function validateAvailabilityId(
  availabilityId: string,
): void {
  if (!UUID_PATTERN.test(availabilityId)) {
    throw new Error("Invalid availability ID.");
  }
}

// ============================================================
// SESSION LIST PARAMETER NORMALIZATION
// ============================================================

function normalizeSessionListParams(
  params: SessionListParams = {},
): Record<string, string | number | boolean> {
  const normalized: Record<
    string,
    string | number | boolean
  > = {};

  if (params.status != null) {
    normalized.status = params.status;
  }

  if (params.programming_language != null) {
    normalized.programming_language =
      params.programming_language;
  }

  if (params.start_date?.trim()) {
    normalized.start_date = params.start_date.trim();
  }

  if (params.end_date?.trim()) {
    normalized.end_date = params.end_date.trim();
  }

  if (typeof params.upcoming_only === "boolean") {
    normalized.upcoming_only = params.upcoming_only;
  }

  if (params.page !== undefined) {
    normalized.page = params.page;
  }

  if (params.page_size !== undefined) {
    normalized.page_size = params.page_size;
  }

  return normalized;
}

// ============================================================
// SESSION EVENT PARAMETER NORMALIZATION
// ============================================================

function normalizeSessionEventParams(
  params: SessionEventListParams = {},
): Record<string, string | number | boolean> {
  const normalized: Record<
    string,
    string | number | boolean
  > = {};

  if (params.event_type != null) {
    normalized.event_type = params.event_type;
  }

  if (typeof params.status_changes_only === "boolean") {
    normalized.status_changes_only =
      params.status_changes_only;
  }

  if (params.page !== undefined) {
    normalized.page = params.page;
  }

  if (params.page_size !== undefined) {
    normalized.page_size = params.page_size;
  }

  return normalized;
}

// ============================================================
// CREATE SESSION REQUEST
// ============================================================

/**
 * Requests a mentor session using an availability slot.
 *
 * Only authenticated students can create sessions.
 * Backend creates the session with pending status.
 */
export async function createSession(
  payload: SessionCreate,
  options: SessionRequestOptions = {},
): Promise<SessionDetailResponse> {
  validateAvailabilityId(payload.availability_id);

  const response =
    await apiClient.post<SessionDetailResponse>(
      SESSION_API_PATHS.BASE,
      payload,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// GET MY SESSIONS
// ============================================================

/**
 * Retrieves sessions belonging to the authenticated user.
 *
 * Supports both mentor and student accounts.
 */
export async function getMySessions(
  params: SessionListParams = {},
  options: SessionRequestOptions = {},
): Promise<SessionListResponse> {
  const response =
    await apiClient.get<SessionListResponse>(
      SESSION_API_PATHS.ME,
      {
        params: normalizeSessionListParams(params),
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// GET SESSION DETAILS
// ============================================================

export async function getSessionById(
  sessionId: string,
  options: SessionRequestOptions = {},
): Promise<SessionDetailResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.get<SessionDetailResponse>(
      SESSION_API_PATHS.DETAIL(sessionId),
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// ACCEPT SESSION
// ============================================================

/**
 * Allows the assigned mentor to accept a pending session.
 */
export async function acceptSession(
  sessionId: string,
  options: SessionRequestOptions = {},
): Promise<SessionActionResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.post<SessionActionResponse>(
      SESSION_API_PATHS.ACCEPT(sessionId),
      undefined,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// REJECT SESSION
// ============================================================

/**
 * Allows the assigned mentor to reject a pending session.
 * An optional rejection reason can be provided.
 */
export async function rejectSession(
  sessionId: string,
  payload?: SessionRejectRequest | null,
  options: SessionRequestOptions = {},
): Promise<SessionActionResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.post<SessionActionResponse>(
      SESSION_API_PATHS.REJECT(sessionId),
      payload ?? undefined,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// CANCEL SESSION
// ============================================================

/**
 * Allows an assigned participant to cancel an eligible
 * pending or confirmed session.
 */
export async function cancelSession(
  sessionId: string,
  payload?: SessionCancelRequest | null,
  options: SessionRequestOptions = {},
): Promise<SessionActionResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.post<SessionActionResponse>(
      SESSION_API_PATHS.CANCEL(sessionId),
      payload ?? undefined,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// GET SESSION ACCESS PERMISSIONS
// ============================================================

/**
 * Retrieves authoritative session permissions.
 *
 * Permissions depend on participant role, session status
 * and backend server time.
 */
export async function getSessionAccess(
  sessionId: string,
  options: SessionRequestOptions = {},
): Promise<SessionAccessResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.get<SessionAccessResponse>(
      SESSION_API_PATHS.ACCESS(sessionId),
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// JOIN SESSION
// ============================================================

/**
 * Authorizes a participant to join a session or waiting room.
 *
 * This does not establish the WebSocket connection.
 */
export async function joinSession(
  sessionId: string,
  options: SessionRequestOptions = {},
): Promise<SessionJoinResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.post<SessionJoinResponse>(
      SESSION_API_PATHS.JOIN(sessionId),
      undefined,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// START SESSION
// ============================================================

/**
 * Allows the assigned mentor to start a confirmed session
 * during its permitted scheduling window.
 */
export async function startSession(
  sessionId: string,
  options: SessionRequestOptions = {},
): Promise<SessionActionResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.post<SessionActionResponse>(
      SESSION_API_PATHS.START(sessionId),
      undefined,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// END SESSION
// ============================================================

/**
 * Allows the assigned mentor to complete a running session.
 */
export async function endSession(
  sessionId: string,
  options: SessionRequestOptions = {},
): Promise<SessionActionResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.post<SessionActionResponse>(
      SESSION_API_PATHS.END(sessionId),
      undefined,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// GET SESSION EVENT HISTORY
// ============================================================

/**
 * Retrieves the chronological session audit history.
 */
export async function getSessionEvents(
  sessionId: string,
  params: SessionEventListParams = {},
  options: SessionRequestOptions = {},
): Promise<SessionEventListResponse> {
  validateSessionId(sessionId);

  const response =
    await apiClient.get<SessionEventListResponse>(
      SESSION_API_PATHS.EVENTS(sessionId),
      {
        params: normalizeSessionEventParams(params),
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// SESSION API SERVICE
// ============================================================

export const sessionApi = Object.freeze({
  createSession,

  getMySessions,
  getSessionById,

  acceptSession,
  rejectSession,
  cancelSession,

  getSessionAccess,

  joinSession,
  startSession,
  endSession,

  getSessionEvents,
});

export default sessionApi;