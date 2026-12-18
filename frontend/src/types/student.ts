/**
 * Mentor Student Platform
 * Student Profile Types
 */

// ============================================================
// STUDENT VALIDATION CONSTANTS
// ============================================================

export const STUDENT_VALIDATION = Object.freeze({
  EDUCATION_LEVEL_MAX_LENGTH: 100,

  INSTITUTION_MAX_LENGTH: 150,

  FIELD_OF_STUDY_MAX_LENGTH: 150,

  LEARNING_GOALS_MAX_LENGTH: 2000,

  SKILL_MIN_LENGTH: 1,

  SKILL_MAX_LENGTH: 80,

  MAX_SKILLS: 30,

  INTEREST_MIN_LENGTH: 1,

  INTEREST_MAX_LENGTH: 80,

  MAX_INTERESTS: 30,

  URL_MAX_LENGTH: 2083,
});

// ============================================================
// STUDENT USER RESPONSE
// ============================================================

export interface StudentUserResponse {
  id: string;

  full_name: string;

  avatar_url?: string | null;

  bio?: string | null;
}

// ============================================================
// STUDENT PROFILE CREATE REQUEST
// ============================================================

export interface StudentProfileCreate {
  education_level?: string | null;

  institution?: string | null;

  field_of_study?: string | null;

  learning_goals?: string | null;

  skills?: string[];

  interests?: string[];

  github_url?: string | null;

  linkedin_url?: string | null;

  portfolio_url?: string | null;
}

// ============================================================
// STUDENT PROFILE UPDATE REQUEST
// ============================================================

export interface StudentProfileUpdate {
  education_level?: string | null;

  institution?: string | null;

  field_of_study?: string | null;

  learning_goals?: string | null;

  skills?: string[] | null;

  interests?: string[] | null;

  github_url?: string | null;

  linkedin_url?: string | null;

  portfolio_url?: string | null;
}

// ============================================================
// COMPLETE STUDENT PROFILE RESPONSE
// ============================================================

export interface StudentCompleteProfileResponse {
  id: string;

  user_id: string;

  education_level?: string | null;

  institution?: string | null;

  field_of_study?: string | null;

  learning_goals?: string | null;

  skills?: string[];

  interests?: string[];

  github_url?: string | null;

  linkedin_url?: string | null;

  portfolio_url?: string | null;

  created_at: string;

  updated_at: string;

  user: StudentUserResponse;
}

// ============================================================
// STUDENT PROFILE DEFAULT VALUES
// ============================================================

export const STUDENT_PROFILE_DEFAULT_VALUES =
  Object.freeze({
    education_level: null,

    institution: null,

    field_of_study: null,

    learning_goals: null,

    github_url: null,

    linkedin_url: null,

    portfolio_url: null,
  } satisfies StudentProfileCreate);

// ============================================================
// STUDENT PROFILE DEFAULT FACTORY
// ============================================================

/**
 * Returns a new profile object with independent arrays.
 *
 * Suitable for profile creation and form initialization.
 */

export function createStudentProfileDefaults():
  StudentProfileCreate {
  return {
    ...STUDENT_PROFILE_DEFAULT_VALUES,

    skills: [],

    interests: [],
  };
}