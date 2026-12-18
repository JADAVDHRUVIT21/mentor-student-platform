/**
 * Mentor Student Platform
 * Mentor API types
 *
 * Based on backend OpenAPI 3.1.0
 * API version: 1.0.0
 */

// ============================================================
// MENTOR VALIDATION CONSTANTS
// ============================================================

export const MENTOR_VALIDATION = Object.freeze({
  HEADLINE_MAX_LENGTH: 150,
  SPECIALIZATION_MAX_LENGTH: 120,

  SKILL_MIN_LENGTH: 1,
  SKILL_MAX_LENGTH: 80,
  MAX_SKILLS: 30,

  EXPERIENCE_MIN: 0,
  EXPERIENCE_MAX: 70,

  COMPANY_MAX_LENGTH: 150,
  JOB_TITLE_MAX_LENGTH: 150,

  URL_MAX_LENGTH: 2083,

  SEARCH_MAX_LENGTH: 150,

  DEFAULT_PAGE: 1,
  DEFAULT_PAGE_SIZE: 20,
  MAX_PAGE_SIZE: 100,
} as const);

// ============================================================
// PUBLIC MENTOR USER
// ============================================================

export interface MentorPublicUserResponse {
  id: string;
  full_name: string;
  avatar_url?: string | null;
  bio?: string | null;
}

// ============================================================
// CREATE MENTOR PROFILE
// ============================================================

export interface MentorProfileCreate {
  headline?: string | null;
  specialization?: string | null;

  skills?: string[];
  experience_years?: number;

  company?: string | null;
  job_title?: string | null;

  github_url?: string | null;
  linkedin_url?: string | null;
  portfolio_url?: string | null;

  is_available?: boolean;
}

// ============================================================
// UPDATE MENTOR PROFILE
// ============================================================

export interface MentorProfileUpdate {
  headline?: string | null;
  specialization?: string | null;

  skills?: string[] | null;
  experience_years?: number | null;

  company?: string | null;
  job_title?: string | null;

  github_url?: string | null;
  linkedin_url?: string | null;
  portfolio_url?: string | null;

  is_available?: boolean | null;
}

// ============================================================
// PUBLIC MENTOR PROFILE RESPONSE
// ============================================================

export interface MentorPublicProfileResponse {
  /**
   * Mentor professional profile UUID.
   */
  id: string;

  /**
   * Associated user account UUID.
   */
  user_id: string;

  headline?: string | null;
  specialization?: string | null;

  skills?: string[];
  experience_years?: number;

  company?: string | null;
  job_title?: string | null;

  github_url?: string | null;
  linkedin_url?: string | null;
  portfolio_url?: string | null;

  is_available?: boolean;

  created_at: string;
  updated_at: string;

  user: MentorPublicUserResponse;
}

// ============================================================
// MENTOR DISCOVERY QUERY PARAMETERS
// ============================================================

export interface MentorListParams {
  search?: string | null;
  specialization?: string | null;
  skill?: string | null;

  min_experience?: number | null;
  is_available?: boolean | null;

  page?: number;
  page_size?: number;
}

// ============================================================
// PAGINATED MENTOR LIST RESPONSE
// ============================================================

export interface MentorListResponse {
  items: MentorPublicProfileResponse[];

  total: number;

  page: number;
  page_size: number;
  total_pages: number;

  has_next: boolean;
  has_previous: boolean;
}

// ============================================================
// DEFAULT PROFILE VALUES
// ============================================================

export const MENTOR_PROFILE_DEFAULT_VALUES: Readonly<
  MentorProfileCreate
> = Object.freeze({
  headline: null,
  specialization: null,

  experience_years: 0,

  company: null,
  job_title: null,

  github_url: null,
  linkedin_url: null,
  portfolio_url: null,

  is_available: false,
});

// ============================================================
// DEFAULT DISCOVERY PARAMETERS
// ============================================================

export const MENTOR_LIST_DEFAULT_PARAMS: Readonly<
  MentorListParams
> = Object.freeze({
  page: MENTOR_VALIDATION.DEFAULT_PAGE,
  page_size: MENTOR_VALIDATION.DEFAULT_PAGE_SIZE,
});