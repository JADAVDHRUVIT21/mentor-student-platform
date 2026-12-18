/**
 * Mentor Student Platform
 * Mentor API Service
 *
 * Handles authenticated mentor profile and discovery requests.
 * Based on backend OpenAPI 3.1.0.
 */

import { apiClient } from "./client";

import type {
  MentorProfileCreate,
  MentorProfileUpdate,
  MentorPublicProfileResponse,
  MentorListParams,
  MentorListResponse,
} from "../types/mentor";

// ============================================================
// MENTOR API PATHS
// ============================================================

const MENTOR_API_PATHS = Object.freeze({
  BASE: "/mentors",
  ME: "/mentors/me",

  DETAIL: (mentorId: string): string =>
    `/mentors/${encodeURIComponent(mentorId)}`,
});

// ============================================================
// REQUEST OPTIONS
// ============================================================

export interface MentorRequestOptions {
  signal?: AbortSignal;
}

// ============================================================
// UUID VALIDATION
// ============================================================

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateMentorId(mentorId: string): void {
  if (!UUID_PATTERN.test(mentorId)) {
    throw new Error("Invalid mentor profile ID.");
  }
}

// ============================================================
// QUERY PARAMETER NORMALIZATION
// ============================================================

function normalizeMentorListParams(
  params: MentorListParams = {},
): Record<string, string | number | boolean> {
  const normalized: Record<
    string,
    string | number | boolean
  > = {};

  const search = params.search?.trim();

  if (search) {
    normalized.search = search;
  }

  const specialization = params.specialization?.trim();

  if (specialization) {
    normalized.specialization = specialization;
  }

  const skill = params.skill?.trim();

  if (skill) {
    normalized.skill = skill;
  }

  if (
    params.min_experience !== undefined &&
    params.min_experience !== null
  ) {
    normalized.min_experience = params.min_experience;
  }

  if (typeof params.is_available === "boolean") {
    normalized.is_available = params.is_available;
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
// GET OWN MENTOR PROFILE
// ============================================================

export async function getMyMentorProfile(
  options: MentorRequestOptions = {},
): Promise<MentorPublicProfileResponse> {
  const response =
    await apiClient.get<MentorPublicProfileResponse>(
      MENTOR_API_PATHS.ME,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// CREATE MENTOR PROFILE
// ============================================================

export async function createMentorProfile(
  payload: MentorProfileCreate,
  options: MentorRequestOptions = {},
): Promise<MentorPublicProfileResponse> {
  const response =
    await apiClient.post<MentorPublicProfileResponse>(
      MENTOR_API_PATHS.ME,
      payload,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// UPDATE MENTOR PROFILE
// ============================================================

export async function updateMentorProfile(
  payload: MentorProfileUpdate,
  options: MentorRequestOptions = {},
): Promise<MentorPublicProfileResponse> {
  const response =
    await apiClient.patch<MentorPublicProfileResponse>(
      MENTOR_API_PATHS.ME,
      payload,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// DISCOVER MENTORS
// ============================================================

export async function listMentors(
  params: MentorListParams = {},
  options: MentorRequestOptions = {},
): Promise<MentorListResponse> {
  const response =
    await apiClient.get<MentorListResponse>(
      MENTOR_API_PATHS.BASE,
      {
        params: normalizeMentorListParams(params),
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// GET MENTOR PROFILE BY ID
// ============================================================

/**
 * Retrieves a mentor using the professional profile UUID.
 *
 * Pass mentor.id, not mentor.user_id.
 */
export async function getMentorById(
  mentorId: string,
  options: MentorRequestOptions = {},
): Promise<MentorPublicProfileResponse> {
  validateMentorId(mentorId);

  const response =
    await apiClient.get<MentorPublicProfileResponse>(
      MENTOR_API_PATHS.DETAIL(mentorId),
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// MENTOR API SERVICE
// ============================================================

export const mentorApi = Object.freeze({
  getMyProfile: getMyMentorProfile,
  createProfile: createMentorProfile,
  updateProfile: updateMentorProfile,
  listMentors,
  getMentorById,
});

export default mentorApi;