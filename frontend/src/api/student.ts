/**
 * Mentor Student Platform
 * Student Profile API Service
 */

import { apiClient } from "./client";

import type {
  StudentProfileCreate,
  StudentProfileUpdate,
  StudentCompleteProfileResponse,
} from "../types/student";

// ============================================================
// STUDENT API REQUEST OPTIONS
// ============================================================

export interface StudentApiRequestOptions {
  signal?: AbortSignal;
}

// ============================================================
// STUDENT API ENDPOINTS
// ============================================================

const STUDENT_ENDPOINTS = Object.freeze({
  MY_PROFILE: "/students/me",
});

// ============================================================
// GET CURRENT STUDENT PROFILE
// ============================================================

/**
 * Retrieves the authenticated student's complete profile.
 *
 * GET /api/v1/students/me
 *
 * Authentication is handled by the centralized API client.
 *
 * A missing profile may return HTTP 404.
 */

export async function getMyStudentProfile(
  options: StudentApiRequestOptions = {},
): Promise<StudentCompleteProfileResponse> {
  const response =
    await apiClient.get<StudentCompleteProfileResponse>(
      STUDENT_ENDPOINTS.MY_PROFILE,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// CREATE STUDENT PROFILE
// ============================================================

/**
 * Creates a profile for the authenticated student.
 *
 * POST /api/v1/students/me
 *
 * The backend validates the authenticated user,
 * student role and profile creation rules.
 */

export async function createStudentProfile(
  payload: StudentProfileCreate,

  options: StudentApiRequestOptions = {},
): Promise<StudentCompleteProfileResponse> {
  const response =
    await apiClient.post<StudentCompleteProfileResponse>(
      STUDENT_ENDPOINTS.MY_PROFILE,

      payload,

      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// UPDATE STUDENT PROFILE
// ============================================================

/**
 * Updates the authenticated student's existing profile.
 *
 * PATCH /api/v1/students/me
 *
 * Only explicitly provided fields are submitted.
 * Omitted fields remain unchanged according to
 * backend update semantics.
 */

export async function updateStudentProfile(
  payload: StudentProfileUpdate,

  options: StudentApiRequestOptions = {},
): Promise<StudentCompleteProfileResponse> {
  const response =
    await apiClient.patch<StudentCompleteProfileResponse>(
      STUDENT_ENDPOINTS.MY_PROFILE,

      payload,

      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// STUDENT API SERVICE
// ============================================================

export const studentApi = Object.freeze({
  getMyProfile: getMyStudentProfile,

  createProfile: createStudentProfile,

  updateProfile: updateStudentProfile,
});

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default studentApi;