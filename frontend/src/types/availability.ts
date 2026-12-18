/**
 * Mentor Student Platform
 * Mentor Availability API types
 *
 * Based on backend OpenAPI 3.1.0
 * API version: 1.0.0
 */

// ============================================================
// AVAILABILITY CONFIGURATION
// ============================================================

export const AVAILABILITY_CONFIG = Object.freeze({
  DEFAULT_PAGE: 1,
  DEFAULT_PAGE_SIZE: 20,
  MIN_PAGE_SIZE: 1,
  MAX_PAGE_SIZE: 100,
} as const);

// ============================================================
// CREATE AVAILABILITY REQUEST
// ============================================================

export interface MentorAvailabilityCreate {
  /**
   * ISO 8601 date-time string.
   */
  start_time: string;

  /**
   * Optional end time.
   * Backend determines the default when omitted.
   */
  end_time?: string | null;
}

// ============================================================
// UPDATE AVAILABILITY REQUEST
// ============================================================

export interface MentorAvailabilityUpdate {
  start_time?: string | null;
  end_time?: string | null;
  is_active?: boolean | null;
}

// ============================================================
// PUBLIC AVAILABILITY RESPONSE
// ============================================================

export interface MentorPublicAvailabilityResponse {
  /**
   * Availability slot UUID.
   */
  id: string;

  /**
   * Mentor user account UUID.
   * This is not the mentor professional profile UUID.
   */
  mentor_id: string;

  start_time: string;
  end_time: string;

  duration_minutes: number;
}

// ============================================================
// PRIVATE MENTOR AVAILABILITY RESPONSE
// ============================================================

export interface MentorAvailabilityResponse
  extends MentorPublicAvailabilityResponse {
  is_active: boolean;

  created_at: string;
  updated_at: string;
}

// ============================================================
// DELETE AVAILABILITY RESPONSE
// ============================================================

export interface MentorAvailabilityDeleteResponse {
  id: string;

  message?: string;
  is_active?: boolean;
}

// ============================================================
// PUBLIC AVAILABILITY QUERY PARAMETERS
// ============================================================

export interface MentorPublicAvailabilityListParams {
  start_date?: string | null;
  end_date?: string | null;

  page?: number;
  page_size?: number;
}

// ============================================================
// PRIVATE AVAILABILITY QUERY PARAMETERS
// ============================================================

export interface MentorAvailabilityListParams
  extends MentorPublicAvailabilityListParams {
  is_active?: boolean | null;
}

// ============================================================
// AVAILABILITY PAGINATION
// ============================================================

export interface AvailabilityPagination {
  total: number;

  page: number;
  page_size: number;
  total_pages: number;

  has_next: boolean;
  has_previous: boolean;
}

// ============================================================
// PRIVATE AVAILABILITY LIST RESPONSE
// ============================================================

export interface MentorAvailabilityListResponse
  extends AvailabilityPagination {
  items: MentorAvailabilityResponse[];
}

// ============================================================
// PUBLIC AVAILABILITY LIST RESPONSE
// ============================================================

export interface MentorPublicAvailabilityListResponse
  extends AvailabilityPagination {
  items: MentorPublicAvailabilityResponse[];
}

// ============================================================
// DEFAULT CREATE FORM VALUES
// ============================================================

export const AVAILABILITY_CREATE_DEFAULT_VALUES: Readonly<
  MentorAvailabilityCreate
> = Object.freeze({
  start_time: "",
  end_time: null,
});

// ============================================================
// DEFAULT PRIVATE AVAILABILITY PARAMETERS
// ============================================================

export const AVAILABILITY_LIST_DEFAULT_PARAMS: Readonly<
  MentorAvailabilityListParams
> = Object.freeze({
  page: AVAILABILITY_CONFIG.DEFAULT_PAGE,
  page_size: AVAILABILITY_CONFIG.DEFAULT_PAGE_SIZE,
});

// ============================================================
// DEFAULT PUBLIC AVAILABILITY PARAMETERS
// ============================================================

export const PUBLIC_AVAILABILITY_LIST_DEFAULT_PARAMS: Readonly<
  MentorPublicAvailabilityListParams
> = Object.freeze({
  page: AVAILABILITY_CONFIG.DEFAULT_PAGE,
  page_size: AVAILABILITY_CONFIG.DEFAULT_PAGE_SIZE,
});

// ============================================================
// FRONTEND AVAILABILITY STATUS
// ============================================================

export const AVAILABILITY_STATUS = Object.freeze({
  UPCOMING: "upcoming",
  IN_PROGRESS: "in_progress",
  PAST: "past",
  INACTIVE: "inactive",
  UNKNOWN: "unknown",
} as const);

export type AvailabilityStatus =
  (typeof AVAILABILITY_STATUS)[keyof typeof AVAILABILITY_STATUS];

// ============================================================
// AVAILABILITY STATUS LABELS
// ============================================================

export const AVAILABILITY_STATUS_LABELS: Readonly<
  Record<AvailabilityStatus, string>
> = Object.freeze({
  upcoming: "Upcoming",
  in_progress: "Current Time Slot",
  past: "Past",
  inactive: "Inactive",
  unknown: "Unknown",
});

// ============================================================
// AVAILABILITY STATUS UTILITY
// ============================================================

/**
 * Determines a display-only availability status.
 *
 * This does not determine whether a slot can be booked.
 * Booking eligibility is enforced by the backend.
 */
export function getAvailabilityStatus(
  availability: MentorAvailabilityResponse,
  now: number = Date.now(),
): AvailabilityStatus {
  if (availability.is_active === false) {
    return AVAILABILITY_STATUS.INACTIVE;
  }

  const startTime = Date.parse(availability.start_time);
  const endTime = Date.parse(availability.end_time);

  if (
    availability.is_active !== true ||
    !Number.isFinite(startTime) ||
    !Number.isFinite(endTime) ||
    !Number.isFinite(now) ||
    endTime <= startTime
  ) {
    return AVAILABILITY_STATUS.UNKNOWN;
  }

  if (now >= endTime) {
    return AVAILABILITY_STATUS.PAST;
  }

  if (now >= startTime) {
    return AVAILABILITY_STATUS.IN_PROGRESS;
  }

  return AVAILABILITY_STATUS.UPCOMING;
}

// ============================================================
// AVAILABILITY STATUS LABEL UTILITY
// ============================================================

export function getAvailabilityStatusLabel(
  status: AvailabilityStatus,
): string {
  return AVAILABILITY_STATUS_LABELS[status];
}