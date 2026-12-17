
import { env } from "../config/env";

/* ==========================================
   Dynamic URL Parameter Helper
========================================== */

function encodeParam(value: string | number): string {
  const normalized = String(value).trim();

  if (
    !normalized ||
    normalized === "." ||
    normalized === ".."
  ) {
    throw new Error("Invalid API endpoint parameter.");
  }

  return encodeURIComponent(normalized);
}

/* ==========================================
   Session Path Helpers
========================================== */

function sessionPath(sessionId: string): string {
  return `/sessions/${encodeParam(sessionId)}`;
}

function collaborationPath(sessionId: string): string {
  return `${sessionPath(sessionId)}/code`;
}

function chatPath(sessionId: string): string {
  return `${sessionPath(sessionId)}/chat`;
}

/* ==========================================
   Backend REST API Endpoints
========================================== */

export const API_ENDPOINTS = {
  /* ========================================
     Health Check
  ======================================== */

  HEALTH: {
    CHECK: "/health",
    DATABASE: "/health/database",
  },

  /* ========================================
     Authentication
  ======================================== */

  AUTH: {
    REGISTER: "/auth/register",
    LOGIN: "/auth/login",
    LOGOUT: "/auth/logout",
    REFRESH: "/auth/refresh",
    FORGOT_PASSWORD: "/auth/forgot-password",
    RESET_PASSWORD: "/auth/reset-password",
    ME: "/auth/me",
    CHANGE_PASSWORD: "/auth/change-password",
  },

  /* ========================================
     User Management
  ======================================== */

  USER: {
    ME: "/users/me",

    UPDATE_PROFILE: "/users/me",

    UPLOAD_AVATAR: "/users/me/avatar",

    DELETE_AVATAR: "/users/me/avatar",
  },

  /* ========================================
     Mentor Management
  ======================================== */

  MENTOR: {
    LIST: "/mentors",

    ME: "/mentors/me",

    CREATE_PROFILE: "/mentors/me",

    UPDATE_PROFILE: "/mentors/me",

    DETAIL: (mentorId: string): string =>
      `/mentors/${encodeParam(mentorId)}`,
  },

  /* ========================================
     Student Management
  ======================================== */

  STUDENT: {
    ME: "/students/me",

    CREATE_PROFILE: "/students/me",

    UPDATE_PROFILE: "/students/me",
  },

  /* ========================================
     Mentor Availability
  ======================================== */

  AVAILABILITY: {
    ME: "/availability/me",

    CREATE: "/availability/me",

    UPDATE: (availabilityId: string): string =>
      `/availability/me/${encodeParam(availabilityId)}`,

    DELETE: (availabilityId: string): string =>
      `/availability/me/${encodeParam(availabilityId)}`,

    MENTOR: (mentorId: string): string =>
      `/availability/mentor/${encodeParam(mentorId)}`,
  },

  /* ========================================
     Session Management
  ======================================== */

  SESSION: {
    CREATE: "/sessions",

    ME: "/sessions/me",

    DETAIL: (sessionId: string): string =>
      sessionPath(sessionId),

    ACCEPT: (sessionId: string): string =>
      `${sessionPath(sessionId)}/accept`,

    REJECT: (sessionId: string): string =>
      `${sessionPath(sessionId)}/reject`,

    CANCEL: (sessionId: string): string =>
      `${sessionPath(sessionId)}/cancel`,

    ACCESS: (sessionId: string): string =>
      `${sessionPath(sessionId)}/access`,

    JOIN: (sessionId: string): string =>
      `${sessionPath(sessionId)}/join`,

    START: (sessionId: string): string =>
      `${sessionPath(sessionId)}/start`,

    END: (sessionId: string): string =>
      `${sessionPath(sessionId)}/end`,

    EVENTS: (sessionId: string): string =>
      `${sessionPath(sessionId)}/events`,
  },

  /* ========================================
     Collaborative Code Editor
  ======================================== */

  COLLABORATION: {
    INITIALIZE: (sessionId: string): string =>
      `${collaborationPath(sessionId)}/initialize`,

    DOCUMENT: (sessionId: string): string =>
      collaborationPath(sessionId),

    SAVE: (sessionId: string): string =>
      `${collaborationPath(sessionId)}/save`,

    STATUS: (sessionId: string): string =>
      `${collaborationPath(sessionId)}/status`,

    SNAPSHOTS: (sessionId: string): string =>
      `${collaborationPath(sessionId)}/snapshots`,

    SNAPSHOT_DETAIL: (
      sessionId: string,
      snapshotId: string,
    ): string =>
      `${collaborationPath(sessionId)}/snapshots/${encodeParam(snapshotId)}`,

    DOWNLOAD: (sessionId: string): string =>
      `${collaborationPath(sessionId)}/download`,
  },

  /* ========================================
     Real-Time Chat
  ======================================== */

  CHAT: {
    MESSAGES: (sessionId: string): string =>
      `${chatPath(sessionId)}/messages`,

    MESSAGE_BY_SEQUENCE: (
      sessionId: string,
      sequence: number,
    ): string => {
      if (
        !Number.isSafeInteger(sequence) ||
        sequence < 1
      ) {
        throw new Error("Invalid message sequence.");
      }

      return `${chatPath(sessionId)}/messages/sequence/${sequence}`;
    },

    MESSAGE_DETAIL: (
      sessionId: string,
      messageId: string,
    ): string =>
      `${chatPath(sessionId)}/messages/${encodeParam(messageId)}`,

    SYNC: (sessionId: string): string =>
      `${chatPath(sessionId)}/sync`,

    STATUS: (sessionId: string): string =>
      `${chatPath(sessionId)}/status`,

    STATISTICS: (sessionId: string): string =>
      `${chatPath(sessionId)}/statistics`,

    LANGUAGES: (sessionId: string): string =>
      `${chatPath(sessionId)}/languages`,
  },
} as const;

/* ==========================================
   WebSocket Endpoints
========================================== */

export const WS_ENDPOINTS = {
  SESSION: (sessionId: string): string =>
    `${env.WS_BASE_URL}/sessions/${encodeParam(sessionId)}`,
} as const;

/* ==========================================
   Configuration Types
========================================== */

export type ApiEndpoints = typeof API_ENDPOINTS;

export type WebSocketEndpoints = typeof WS_ENDPOINTS;

/* ==========================================
   Default Export
========================================== */

export default API_ENDPOINTS;