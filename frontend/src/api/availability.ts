/**
 * Mentor Student Platform
 * Availability API Service
 *
 * Handles mentor availability management and
 * public bookable availability retrieval.
 *
 * Based on backend OpenAPI 3.1.0.
 */

import { apiClient } from "./client";

import type {
  MentorAvailabilityCreate,
  MentorAvailabilityUpdate,
  MentorAvailabilityResponse,
  MentorAvailabilityDeleteResponse,
  MentorAvailabilityListParams,
  MentorAvailabilityListResponse,
  MentorPublicAvailabilityListParams,
  MentorPublicAvailabilityListResponse,
} from "../types/availability";

// ============================================================
// AVAILABILITY API PATHS
// ============================================================

const AVAILABILITY_API_PATHS = Object.freeze({
  ME: "/availability/me",

  DETAIL: (availabilityId: string): string =>
    `/availability/me/${encodeURIComponent(availabilityId)}`,

  MENTOR: (mentorId: string): string =>
    `/availability/mentor/${encodeURIComponent(mentorId)}`,
});

// ============================================================
// REQUEST OPTIONS
// ============================================================

export interface AvailabilityRequestOptions {
  signal?: AbortSignal;
}

// ============================================================
// UUID VALIDATION
// ============================================================

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateAvailabilityId(
  availabilityId: string,
): void {
  if (!UUID_PATTERN.test(availabilityId)) {
    throw new Error("Invalid availability ID.");
  }
}

function validateMentorUserId(
  mentorId: string,
): void {
  if (!UUID_PATTERN.test(mentorId)) {
    throw new Error("Invalid mentor user ID.");
  }
}

// ============================================================
// PUBLIC AVAILABILITY PARAMETER NORMALIZATION
// ============================================================

function normalizePublicAvailabilityParams(
  params: MentorPublicAvailabilityListParams = {},
): Record<string, string | number | boolean> {
  const normalized: Record<
    string,
    string | number | boolean
  > = {};

  if (params.start_date?.trim()) {
    normalized.start_date = params.start_date.trim();
  }

  if (params.end_date?.trim()) {
    normalized.end_date = params.end_date.trim();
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
// PRIVATE AVAILABILITY PARAMETER NORMALIZATION
// ============================================================

function normalizeAvailabilityParams(
  params: MentorAvailabilityListParams = {},
): Record<string, string | number | boolean> {
  const normalized =
    normalizePublicAvailabilityParams(params);

  if (typeof params.is_active === "boolean") {
    normalized.is_active = params.is_active;
  }

  return normalized;
}

// ============================================================
// CREATE AVAILABILITY
// ============================================================

/**
 * Creates an availability slot for the authenticated mentor.
 *
 * The backend validates scheduling rules and overlapping slots.
 */
export async function createAvailability(
  payload: MentorAvailabilityCreate,
  options: AvailabilityRequestOptions = {},
): Promise<MentorAvailabilityResponse> {
  const response =
    await apiClient.post<MentorAvailabilityResponse>(
      AVAILABILITY_API_PATHS.ME,
      payload,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// GET MY AVAILABILITY
// ============================================================

/**
 * Retrieves availability slots belonging to the
 * authenticated mentor.
 *
 * Supports date filtering, active status and pagination.
 */
export async function getMyAvailability(
  params: MentorAvailabilityListParams = {},
  options: AvailabilityRequestOptions = {},
): Promise<MentorAvailabilityListResponse> {
  const response =
    await apiClient.get<MentorAvailabilityListResponse>(
      AVAILABILITY_API_PATHS.ME,
      {
        params: normalizeAvailabilityParams(params),
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// UPDATE AVAILABILITY
// ============================================================

/**
 * Updates an existing availability slot.
 *
 * Slots with active bookings cannot be modified.
 */
export async function updateAvailability(
  availabilityId: string,
  payload: MentorAvailabilityUpdate,
  options: AvailabilityRequestOptions = {},
): Promise<MentorAvailabilityResponse> {
  validateAvailabilityId(availabilityId);

  const response =
    await apiClient.patch<MentorAvailabilityResponse>(
      AVAILABILITY_API_PATHS.DETAIL(availabilityId),
      payload,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// DEACTIVATE AVAILABILITY
// ============================================================

/**
 * Deactivates an availability slot.
 *
 * The backend performs a soft deletion rather than
 * permanently removing the database record.
 */
export async function deleteAvailability(
  availabilityId: string,
  options: AvailabilityRequestOptions = {},
): Promise<MentorAvailabilityDeleteResponse> {
  validateAvailabilityId(availabilityId);

  const response =
    await apiClient.delete<MentorAvailabilityDeleteResponse>(
      AVAILABILITY_API_PATHS.DETAIL(availabilityId),
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// GET MENTOR BOOKABLE AVAILABILITY
// ============================================================

/**
 * Retrieves future, active and unreserved availability
 * slots for a selected mentor.
 *
 * IMPORTANT:
 * Pass the mentor's user account UUID (mentor.user_id),
 * not the professional profile UUID (mentor.id).
 *
 * This endpoint requires authentication.
 */
export async function getMentorAvailability(
  mentorId: string,
  params: MentorPublicAvailabilityListParams = {},
  options: AvailabilityRequestOptions = {},
): Promise<MentorPublicAvailabilityListResponse> {
  validateMentorUserId(mentorId);

  const response =
    await apiClient.get<MentorPublicAvailabilityListResponse>(
      AVAILABILITY_API_PATHS.MENTOR(mentorId),
      {
        params: normalizePublicAvailabilityParams(params),
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// AVAILABILITY API SERVICE
// ============================================================

export const availabilityApi = Object.freeze({
  createAvailability,
  getMyAvailability,
  updateAvailability,
  deleteAvailability,
  getMentorAvailability,
});

export default availabilityApi;