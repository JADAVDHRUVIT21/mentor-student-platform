/**
 * Mentor Student Platform
 * Centralized React Query cache keys
 */

import type {
  MentorListParams,
} from "../types/mentor";

import type {
  SessionListParams,
  SessionEventListParams,
} from "../types/session";

import type {
  MentorAvailabilityListParams,
  MentorPublicAvailabilityListParams,
} from "../types/availability";

// ============================================================
// QUERY KEYS
// ============================================================

export const queryKeys = {
  // ----------------------------------------------------------
  // USER
  // ----------------------------------------------------------

  user: {
    all: (userId: string) =>
      ["user", userId] as const,

    profile: (userId: string) =>
      ["user", userId, "profile"] as const,
  },

  // ----------------------------------------------------------
  // MENTOR
  // ----------------------------------------------------------

  mentors: {
    all: (userId: string) =>
      ["mentors", userId] as const,

    myProfile: (userId: string) =>
      ["mentors", userId, "me"] as const,

    lists: (userId: string) =>
      ["mentors", userId, "list"] as const,

    list: (
      userId: string,
      params: MentorListParams = {},
    ) =>
      ["mentors", userId, "list", params] as const,

    detail: (
      userId: string,
      mentorId: string,
    ) =>
      ["mentors", userId, "detail", mentorId] as const,
  },

  // ----------------------------------------------------------
  // STUDENT
  // ----------------------------------------------------------

  students: {
    all: (userId: string) =>
      ["students", userId] as const,

    myProfile: (userId: string) =>
      ["students", userId, "me"] as const,
  },

  // ----------------------------------------------------------
  // SESSIONS
  // ----------------------------------------------------------

  sessions: {
    all: (userId: string) =>
      ["sessions", userId] as const,

    lists: (userId: string) =>
      ["sessions", userId, "list"] as const,

    list: (
      userId: string,
      params: SessionListParams = {},
    ) =>
      ["sessions", userId, "list", params] as const,

    details: (userId: string) =>
      ["sessions", userId, "detail"] as const,

    detail: (
      userId: string,
      sessionId: string,
    ) =>
      [
        "sessions",
        userId,
        "detail",
        sessionId,
      ] as const,

    access: (
      userId: string,
      sessionId: string,
    ) =>
      [
        "sessions",
        userId,
        "access",
        sessionId,
      ] as const,

    events: (
      userId: string,
      sessionId: string,
      params: SessionEventListParams = {},
    ) =>
      [
        "sessions",
        userId,
        "events",
        sessionId,
        params,
      ] as const,
  },

  // ----------------------------------------------------------
  // AVAILABILITY
  // ----------------------------------------------------------

  availability: {
    all: (userId: string) =>
      ["availability", userId] as const,

    myLists: (userId: string) =>
      ["availability", userId, "me"] as const,

    myList: (
      userId: string,
      params: MentorAvailabilityListParams = {},
    ) =>
      [
        "availability",
        userId,
        "me",
        params,
      ] as const,

    mentorLists: (
      userId: string,
      mentorUserId: string,
    ) =>
      [
        "availability",
        userId,
        "mentor",
        mentorUserId,
      ] as const,

    mentorList: (
      userId: string,
      mentorUserId: string,
      params: MentorPublicAvailabilityListParams = {},
    ) =>
      [
        "availability",
        userId,
        "mentor",
        mentorUserId,
        params,
      ] as const,
  },

  // ----------------------------------------------------------
  // DASHBOARD
  // ----------------------------------------------------------

  dashboard: {
    all: (userId: string) =>
      ["dashboard", userId] as const,

    mentor: (userId: string) =>
      ["dashboard", userId, "mentor"] as const,

    student: (userId: string) =>
      ["dashboard", userId, "student"] as const,
  },
} as const;

export default queryKeys;