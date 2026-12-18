/**
 * Mentor Student Platform
 * Session API types
 *
 * Based on backend OpenAPI 3.1.0
 * API version: 1.0.0
 */

// ============================================================
// SESSION STATUS
// ============================================================

export const SESSION_STATUS = Object.freeze({
  PENDING: "pending",
  CONFIRMED: "confirmed",
  IN_PROGRESS: "in_progress",
  COMPLETED: "completed",
  REJECTED: "rejected",
  CANCELLED: "cancelled",
  EXPIRED: "expired",
} as const);

export type SessionStatus =
  (typeof SESSION_STATUS)[keyof typeof SESSION_STATUS];

// ============================================================
// PROGRAMMING LANGUAGES
// ============================================================

export const PROGRAMMING_LANGUAGE = Object.freeze({
  PYTHON: "python",
  JAVASCRIPT: "javascript",
} as const);

export type ProgrammingLanguage =
  (typeof PROGRAMMING_LANGUAGE)[keyof typeof PROGRAMMING_LANGUAGE];

// ============================================================
// PARTICIPANT ROLES
// ============================================================

export type SessionParticipantRole = "mentor" | "student";

// ============================================================
// SESSION EVENT TYPES
// ============================================================

export const SESSION_EVENT_TYPE = Object.freeze({
  CREATED: "created",
  ACCEPTED: "accepted",
  REJECTED: "rejected",
  CANCELLED: "cancelled",
  JOINED: "joined",
  LEFT: "left",
  STARTED: "started",
  COMPLETED: "completed",
  EXPIRED: "expired",
} as const);

export type SessionEventType =
  (typeof SESSION_EVENT_TYPE)[keyof typeof SESSION_EVENT_TYPE];

// ============================================================
// VALIDATION CONSTANTS
// ============================================================

export const SESSION_VALIDATION = Object.freeze({
  TITLE_MIN_LENGTH: 3,
  TITLE_MAX_LENGTH: 150,

  DESCRIPTION_MAX_LENGTH: 2000,
  REASON_MAX_LENGTH: 500,

  DEFAULT_PAGE: 1,
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,

  DEFAULT_EVENT_PAGE_SIZE: 50,

  WAITING_ROOM_MINUTES: 5,
} as const);

// ============================================================
// SESSION PARTICIPANT
// ============================================================

export interface SessionParticipantResponse {
  id: string;
  full_name: string;
  role: SessionParticipantRole;
  avatar_url?: string | null;
}

// ============================================================
// SESSION AVAILABILITY
// ============================================================

export interface SessionAvailabilityResponse {
  id: string;

  /**
   * Mentor user account UUID.
   */
  mentor_id: string;

  start_time: string;
  end_time: string;

  duration_minutes: number;
}

// ============================================================
// CREATE SESSION REQUEST
// ============================================================

export interface SessionCreate {
  availability_id: string;

  title: string;
  description?: string | null;

  programming_language?: ProgrammingLanguage;
}

// ============================================================
// REJECT SESSION REQUEST
// ============================================================

export interface SessionRejectRequest {
  reason?: string | null;
}

// ============================================================
// CANCEL SESSION REQUEST
// ============================================================

export interface SessionCancelRequest {
  reason?: string | null;
}

// ============================================================
// SESSION DETAIL RESPONSE
// ============================================================

export interface SessionDetailResponse {
  id: string;

  mentor_id: string;
  student_id: string;
  availability_id: string;

  title: string;
  description?: string | null;

  programming_language: ProgrammingLanguage;

  scheduled_start: string;
  scheduled_end: string;

  status: SessionStatus;

  actual_start?: string | null;
  actual_end?: string | null;

  cancelled_by?: string | null;
  cancellation_reason?: string | null;

  duration_minutes: number;
  actual_duration_minutes?: number | null;

  is_active: boolean;
  is_terminal: boolean;

  created_at: string;
  updated_at: string;

  mentor: SessionParticipantResponse;
  student: SessionParticipantResponse;

  availability: SessionAvailabilityResponse;

  cancellation_actor?: SessionParticipantResponse | null;
}

// ============================================================
// SESSION LIST QUERY PARAMETERS
// ============================================================

export interface SessionListParams {
  status?: SessionStatus | null;

  programming_language?: ProgrammingLanguage | null;

  start_date?: string | null;
  end_date?: string | null;

  upcoming_only?: boolean;

  page?: number;
  page_size?: number;
}

// ============================================================
// SESSION LIST RESPONSE
// ============================================================

export interface SessionListResponse {
  items: SessionDetailResponse[];

  total: number;

  page: number;
  page_size: number;
  total_pages: number;

  has_next: boolean;
  has_previous: boolean;
}

// ============================================================
// SESSION ACTION RESPONSE
// ============================================================

export interface SessionActionResponse {
  message: string;
  session: SessionDetailResponse;
}

// ============================================================
// SESSION ACCESS PERMISSIONS
// ============================================================

export interface SessionAccessPermissions {
  can_join?: boolean;

  can_start?: boolean;
  can_end?: boolean;

  can_cancel?: boolean;

  can_accept?: boolean;
  can_reject?: boolean;

  can_chat?: boolean;
  can_edit_code?: boolean;
  can_use_video?: boolean;
}

// ============================================================
// SESSION ACCESS RESPONSE
// ============================================================

export interface SessionAccessResponse {
  session_id: string;

  status: SessionStatus;
  role: SessionParticipantRole;

  scheduled_start: string;
  scheduled_end: string;

  join_available_at: string;
  server_time: string;

  permissions: SessionAccessPermissions;

  message?: string | null;
}

// ============================================================
// SESSION JOIN RESPONSE
// ============================================================

export interface SessionJoinResponse {
  message: string;

  session_id: string;
  room_id: string;
  user_id: string;

  role: SessionParticipantRole;
  status: SessionStatus;

  programming_language: ProgrammingLanguage;

  scheduled_start: string;
  scheduled_end: string;

  server_time: string;

  is_waiting_room: boolean;

  permissions: SessionAccessPermissions;
}

// ============================================================
// SESSION EVENT DETAIL
// ============================================================

export interface SessionEventDetailResponse {
  id: string;
  session_id: string;

  actor_id?: string | null;

  event_type: SessionEventType;

  previous_status?: SessionStatus | null;
  new_status?: SessionStatus | null;

  event_data?: Record<string, unknown>;

  is_status_change: boolean;
  has_actor: boolean;

  created_at: string;

  actor?: SessionParticipantResponse | null;
}

// ============================================================
// SESSION EVENT QUERY PARAMETERS
// ============================================================

export interface SessionEventListParams {
  event_type?: SessionEventType | null;

  status_changes_only?: boolean;

  page?: number;
  page_size?: number;
}

// ============================================================
// SESSION EVENT LIST RESPONSE
// ============================================================

export interface SessionEventListResponse {
  session_id: string;

  items: SessionEventDetailResponse[];

  total: number;

  page: number;
  page_size: number;
  total_pages: number;

  has_next: boolean;
  has_previous: boolean;
}

// ============================================================
// SESSION STATUS LABELS
// ============================================================

export const SESSION_STATUS_LABELS: Readonly<
  Record<SessionStatus, string>
> = Object.freeze({
  pending: "Pending",
  confirmed: "Confirmed",
  in_progress: "In Progress",
  completed: "Completed",
  rejected: "Rejected",
  cancelled: "Cancelled",
  expired: "Expired",
});

// ============================================================
// PROGRAMMING LANGUAGE LABELS
// ============================================================

export const PROGRAMMING_LANGUAGE_LABELS: Readonly<
  Record<ProgrammingLanguage, string>
> = Object.freeze({
  python: "Python",
  javascript: "JavaScript",
});

// ============================================================
// SESSION EVENT LABELS
// ============================================================

export const SESSION_EVENT_LABELS: Readonly<
  Record<SessionEventType, string>
> = Object.freeze({
  created: "Session Requested",
  accepted: "Session Accepted",
  rejected: "Session Rejected",
  cancelled: "Session Cancelled",
  joined: "Participant Joined",
  left: "Participant Left",
  started: "Session Started",
  completed: "Session Completed",
  expired: "Session Expired",
});

// ============================================================
// TERMINAL SESSION STATUSES
// ============================================================

export const TERMINAL_SESSION_STATUSES: readonly SessionStatus[] =
  Object.freeze([
    SESSION_STATUS.COMPLETED,
    SESSION_STATUS.REJECTED,
    SESSION_STATUS.CANCELLED,
    SESSION_STATUS.EXPIRED,
  ]);

// ============================================================
// DEFAULT SESSION FORM VALUES
// ============================================================

export const SESSION_CREATE_DEFAULT_VALUES: Readonly<
  SessionCreate
> = Object.freeze({
  availability_id: "",
  title: "",
  description: null,
  programming_language: PROGRAMMING_LANGUAGE.PYTHON,
});

// ============================================================
// DEFAULT SESSION LIST PARAMETERS
// ============================================================

export const SESSION_LIST_DEFAULT_PARAMS: Readonly<
  SessionListParams
> = Object.freeze({
  page: SESSION_VALIDATION.DEFAULT_PAGE,
  page_size: SESSION_VALIDATION.DEFAULT_PAGE_SIZE,
  upcoming_only: false,
});

// ============================================================
// DEFAULT SESSION EVENT PARAMETERS
// ============================================================

export const SESSION_EVENT_DEFAULT_PARAMS: Readonly<
  SessionEventListParams
> = Object.freeze({
  page: SESSION_VALIDATION.DEFAULT_PAGE,
  page_size: SESSION_VALIDATION.DEFAULT_EVENT_PAGE_SIZE,
  status_changes_only: false,
});

// ============================================================
// DEFAULT SESSION PERMISSIONS
// ============================================================

export const DEFAULT_SESSION_PERMISSIONS: Readonly<
  Required<SessionAccessPermissions>
> = Object.freeze({
  can_join: false,

  can_start: false,
  can_end: false,

  can_cancel: false,

  can_accept: false,
  can_reject: false,

  can_chat: false,
  can_edit_code: false,
  can_use_video: false,
});

// ============================================================
// SESSION STATUS UTILITIES
// ============================================================

export function isSessionStatus(
  value: unknown,
): value is SessionStatus {
  return (
    typeof value === "string" &&
    Object.values(SESSION_STATUS).some(
      (status) => status === value,
    )
  );
}

export function isProgrammingLanguage(
  value: unknown,
): value is ProgrammingLanguage {
  return (
    typeof value === "string" &&
    Object.values(PROGRAMMING_LANGUAGE).some(
      (language) => language === value,
    )
  );
}

export function isTerminalSessionStatus(
  status: SessionStatus,
): boolean {
  return TERMINAL_SESSION_STATUSES.includes(status);
}

export function getSessionStatusLabel(
  status: SessionStatus,
): string {
  return SESSION_STATUS_LABELS[status];
}

export function getProgrammingLanguageLabel(
  language: ProgrammingLanguage,
): string {
  return PROGRAMMING_LANGUAGE_LABELS[language];
}

export function getSessionEventLabel(
  eventType: SessionEventType,
): string {
  return SESSION_EVENT_LABELS[eventType];
}

// ============================================================
// SESSION PERMISSION NORMALIZATION
// ============================================================

export function normalizeSessionPermissions(
  permissions?: SessionAccessPermissions | null,
): Required<SessionAccessPermissions> {
  return {
    can_join: permissions?.can_join === true,

    can_start: permissions?.can_start === true,
    can_end: permissions?.can_end === true,

    can_cancel: permissions?.can_cancel === true,

    can_accept: permissions?.can_accept === true,
    can_reject: permissions?.can_reject === true,

    can_chat: permissions?.can_chat === true,
    can_edit_code: permissions?.can_edit_code === true,
    can_use_video: permissions?.can_use_video === true,
  };
}