/**
 * Mentor Student Platform
 * Centralized Profile Management Hook
 */

import { useRef } from "react";

import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import userApi, {
  validateAvatarFile,
} from "../api/user";

import mentorApi from "../api/mentor";

import studentApi from "../api/student";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
  getAuthGeneration,
  isLogoutInProgress,
} from "../stores/authStore";

import { queryKeys } from "../lib/queryKeys";

import { normalizeApiError } from "../utils/apiError";

import {
  USER_VALIDATION,
} from "../types/user";

import type {
  UserProfileUpdate,
  UserProfileResponse,
  AvatarUploadResponse,
  AvatarDeleteResponse,
} from "../types/user";

import {
  MENTOR_VALIDATION,
} from "../types/mentor";

import type {
  MentorProfileCreate,
  MentorPublicProfileResponse,
} from "../types/mentor";

import {
  STUDENT_VALIDATION,
} from "../types/student";

import type {
  StudentProfileCreate,
  StudentCompleteProfileResponse,
} from "../types/student";

// ============================================================
// CONFIGURATION
// ============================================================

export const PROFILE_MANAGEMENT_CONFIG =
  Object.freeze({
    STALE_TIME: 60_000,

    MAX_URL_LENGTH: 2083,

    MAX_TAGS: 30,

    MAX_TAG_LENGTH: 80,
  });

// ============================================================
// FORM TYPES
// ============================================================

export interface PersonalProfileFormValues {
  full_name: string;

  bio: string;
}

export interface MentorProfileFormValues {
  headline: string;

  specialization: string;

  skills: string[];

  experience_years: number;

  company: string;

  job_title: string;

  github_url: string;

  linkedin_url: string;

  portfolio_url: string;

  is_available: boolean;
}

export interface StudentProfileFormValues {
  education_level: string;

  institution: string;

  field_of_study: string;

  learning_goals: string;

  skills: string[];

  interests: string[];

  github_url: string;

  linkedin_url: string;

  portfolio_url: string;
}

export type ProfileFormErrors<T> =
  Partial<Record<keyof T, string>>;

// ============================================================
// PROFILE MUTATION TYPES
// ============================================================

type ProfileMutationInput =
  | {
      type: "personal";

      payload: UserProfileUpdate;
    }
  | {
      type: "mentor";

      payload: MentorProfileCreate;

      create: boolean;
    }
  | {
      type: "student";

      payload: StudentProfileCreate;

      create: boolean;
    }
  | {
      type: "upload-avatar";

      file: File;
    }
  | {
      type: "delete-avatar";
    };

type ProfileMutationResult =
  | {
      type: "personal";

      data: UserProfileResponse;
    }
  | {
      type: "mentor";

      data: MentorPublicProfileResponse;
    }
  | {
      type: "student";

      data: StudentCompleteProfileResponse;
    }
  | {
      type: "upload-avatar";

      data: AvatarUploadResponse;
    }
  | {
      type: "delete-avatar";

      data: AvatarDeleteResponse;
    };

// ============================================================
// STRING HELPERS
// ============================================================

function characterCount(
  value: string,
): number {
  return Array.from(value).length;
}

function nullableText(
  value: string,
): string | null {
  const normalized = value.trim();

  return normalized || null;
}

function exceedsLength(
  value: string,
  maxLength: number,
): boolean {
  return (
    characterCount(value.trim()) >
    maxLength
  );
}

// ============================================================
// TAG NORMALIZATION
// ============================================================

export function normalizeProfileTags(
  values: readonly string[],
): string[] {
  const result: string[] = [];

  const seen = new Set<string>();

  for (const value of values) {
    const normalized = value.trim();

    if (!normalized) {
      continue;
    }

    const key = normalized.toLowerCase();

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);

    result.push(normalized);
  }

  return result;
}

// ============================================================
// URL VALIDATION
// ============================================================

export function isValidProfileUrl(
  value: string,
): boolean {
  const normalized = value.trim();

  if (!normalized) {
    return true;
  }

  if (
    normalized.length >
    PROFILE_MANAGEMENT_CONFIG.MAX_URL_LENGTH
  ) {
    return false;
  }

  try {
    const url = new URL(normalized);

    return (
      (
        url.protocol === "https:" ||
        url.protocol === "http:"
      ) &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

// ============================================================
// TAG VALIDATION
// ============================================================

function validateTags(
  values: readonly string[],
  maxItems: number,
  maxLength: number,
): string | undefined {
  const normalized =
    normalizeProfileTags(values);

  if (normalized.length > maxItems) {
    return `You can add up to ${maxItems} items.`;
  }

  if (
    normalized.some(
      (value) =>
        characterCount(value) > maxLength,
    )
  ) {
    return `Each item must contain at most ${maxLength} characters.`;
  }

  return undefined;
}

// ============================================================
// PERSONAL FORM DEFAULTS
// ============================================================

export function createPersonalProfileValues(
  profile?: UserProfileResponse | null,
): PersonalProfileFormValues {
  return {
    full_name: profile?.full_name ?? "",

    bio: profile?.bio ?? "",
  };
}

// ============================================================
// MENTOR FORM DEFAULTS
// ============================================================

export function createMentorProfileValues(
  profile?: MentorPublicProfileResponse | null,
): MentorProfileFormValues {
  return {
    headline: profile?.headline ?? "",

    specialization:
      profile?.specialization ?? "",

    skills: [
      ...(profile?.skills ?? []),
    ],

    experience_years:
      profile?.experience_years ?? 0,

    company: profile?.company ?? "",

    job_title: profile?.job_title ?? "",

    github_url: profile?.github_url ?? "",

    linkedin_url:
      profile?.linkedin_url ?? "",

    portfolio_url:
      profile?.portfolio_url ?? "",

    is_available:
      profile?.is_available ?? false,
  };
}

// ============================================================
// STUDENT FORM DEFAULTS
// ============================================================

export function createStudentProfileValues(
  profile?: StudentCompleteProfileResponse | null,
): StudentProfileFormValues {
  return {
    education_level:
      profile?.education_level ?? "",

    institution:
      profile?.institution ?? "",

    field_of_study:
      profile?.field_of_study ?? "",

    learning_goals:
      profile?.learning_goals ?? "",

    skills: [
      ...(profile?.skills ?? []),
    ],

    interests: [
      ...(profile?.interests ?? []),
    ],

    github_url:
      profile?.github_url ?? "",

    linkedin_url:
      profile?.linkedin_url ?? "",

    portfolio_url:
      profile?.portfolio_url ?? "",
  };
}

// ============================================================
// PERSONAL INFORMATION VALIDATION
// ============================================================

export function validatePersonalProfile(
  values: PersonalProfileFormValues,
): ProfileFormErrors<PersonalProfileFormValues> {
  const errors:
    ProfileFormErrors<PersonalProfileFormValues> =
      {};

  const nameLength =
    characterCount(
      values.full_name.trim(),
    );

  if (
    nameLength <
    USER_VALIDATION.FULL_NAME_MIN_LENGTH
  ) {
    errors.full_name =
      "Please enter at least 2 characters.";
  } else if (
    nameLength >
    USER_VALIDATION.FULL_NAME_MAX_LENGTH
  ) {
    errors.full_name =
      "Full name cannot exceed 120 characters.";
  }

  if (
    exceedsLength(
      values.bio,
      USER_VALIDATION.BIO_MAX_LENGTH,
    )
  ) {
    errors.bio =
      "Biography cannot exceed 1000 characters.";
  }

  return errors;
}

// ============================================================
// MENTOR PROFILE VALIDATION
// ============================================================

export function validateMentorProfile(
  values: MentorProfileFormValues,
): ProfileFormErrors<MentorProfileFormValues> {
  const errors:
    ProfileFormErrors<MentorProfileFormValues> =
      {};

  const fields = [
    [
      "headline",
      MENTOR_VALIDATION.HEADLINE_MAX_LENGTH,
    ],

    [
      "specialization",
      MENTOR_VALIDATION.SPECIALIZATION_MAX_LENGTH,
    ],

    [
      "company",
      MENTOR_VALIDATION.COMPANY_MAX_LENGTH,
    ],

    [
      "job_title",
      MENTOR_VALIDATION.JOB_TITLE_MAX_LENGTH,
    ],
  ] as const;

  for (const [field, maxLength] of fields) {
    if (
      exceedsLength(
        values[field],
        maxLength,
      )
    ) {
      errors[field] =
        `Cannot exceed ${maxLength} characters.`;
    }
  }

  if (
    !Number.isInteger(
      values.experience_years,
    ) ||
    values.experience_years <
      MENTOR_VALIDATION.EXPERIENCE_MIN ||
    values.experience_years >
      MENTOR_VALIDATION.EXPERIENCE_MAX
  ) {
    errors.experience_years =
      "Experience must be a whole number between 0 and 70.";
  }

  const skillsError = validateTags(
    values.skills,

    MENTOR_VALIDATION.MAX_SKILLS,

    MENTOR_VALIDATION.SKILL_MAX_LENGTH,
  );

  if (skillsError) {
    errors.skills = skillsError;
  }

  const urlFields = [
    "github_url",
    "linkedin_url",
    "portfolio_url",
  ] as const;

  for (const field of urlFields) {
    if (
      !isValidProfileUrl(values[field])
    ) {
      errors[field] =
        "Enter a valid HTTP or HTTPS URL.";
    }
  }

  return errors;
}

// ============================================================
// STUDENT PROFILE VALIDATION
// ============================================================

export function validateStudentProfile(
  values: StudentProfileFormValues,
): ProfileFormErrors<StudentProfileFormValues> {
  const errors:
    ProfileFormErrors<StudentProfileFormValues> =
      {};

  const fields = [
    [
      "education_level",
      STUDENT_VALIDATION.EDUCATION_LEVEL_MAX_LENGTH,
    ],

    [
      "institution",
      STUDENT_VALIDATION.INSTITUTION_MAX_LENGTH,
    ],

    [
      "field_of_study",
      STUDENT_VALIDATION.FIELD_OF_STUDY_MAX_LENGTH,
    ],

    [
      "learning_goals",
      STUDENT_VALIDATION.LEARNING_GOALS_MAX_LENGTH,
    ],
  ] as const;

  for (const [field, maxLength] of fields) {
    if (
      exceedsLength(
        values[field],
        maxLength,
      )
    ) {
      errors[field] =
        `Cannot exceed ${maxLength} characters.`;
    }
  }

  const skillsError = validateTags(
    values.skills,

    STUDENT_VALIDATION.MAX_SKILLS,

    STUDENT_VALIDATION.SKILL_MAX_LENGTH,
  );

  if (skillsError) {
    errors.skills = skillsError;
  }

  const interestsError = validateTags(
    values.interests,

    STUDENT_VALIDATION.MAX_INTERESTS,

    STUDENT_VALIDATION.INTEREST_MAX_LENGTH,
  );

  if (interestsError) {
    errors.interests = interestsError;
  }

  const urlFields = [
    "github_url",
    "linkedin_url",
    "portfolio_url",
  ] as const;

  for (const field of urlFields) {
    if (
      !isValidProfileUrl(values[field])
    ) {
      errors[field] =
        "Enter a valid HTTP or HTTPS URL.";
    }
  }

  return errors;
}

// ============================================================
// PERSONAL REQUEST PAYLOAD
// ============================================================

function buildPersonalPayload(
  values: PersonalProfileFormValues,
): UserProfileUpdate {
  return {
    full_name: values.full_name.trim(),

    bio: nullableText(values.bio),
  };
}

// ============================================================
// MENTOR REQUEST PAYLOAD
// ============================================================

function buildMentorPayload(
  values: MentorProfileFormValues,
): MentorProfileCreate {
  return {
    headline:
      nullableText(values.headline),

    specialization:
      nullableText(values.specialization),

    skills:
      normalizeProfileTags(values.skills),

    experience_years:
      values.experience_years,

    company:
      nullableText(values.company),

    job_title:
      nullableText(values.job_title),

    github_url:
      nullableText(values.github_url),

    linkedin_url:
      nullableText(values.linkedin_url),

    portfolio_url:
      nullableText(values.portfolio_url),

    is_available:
      values.is_available,
  };
}

// ============================================================
// STUDENT REQUEST PAYLOAD
// ============================================================

function buildStudentPayload(
  values: StudentProfileFormValues,
): StudentProfileCreate {
  return {
    education_level:
      nullableText(values.education_level),

    institution:
      nullableText(values.institution),

    field_of_study:
      nullableText(values.field_of_study),

    learning_goals:
      nullableText(values.learning_goals),

    skills:
      normalizeProfileTags(values.skills),

    interests:
      normalizeProfileTags(values.interests),

    github_url:
      nullableText(values.github_url),

    linkedin_url:
      nullableText(values.linkedin_url),

    portfolio_url:
      nullableText(values.portfolio_url),
  };
}

// ============================================================
// VALIDATION ERROR HELPER
// ============================================================

function assertValidForm<T>(
  errors: ProfileFormErrors<T>,
): void {
  const messages = Object.values(errors);

  if (messages.length > 0) {
    throw new Error(
      String(messages[0]),
    );
  }
}

// ============================================================
// PROFILE MANAGEMENT HOOK
// ============================================================

export function useProfileManagement() {
  const queryClient = useQueryClient();

  const user = useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const userId = user?.id ?? "";

  const generation =
    getAuthGeneration();

  const mutationLock =
    useRef(false);

  const isMentor =
    user?.role === "mentor";

  const isStudent =
    user?.role === "student";

  const isEnabled =
    authStatus === "authenticated" &&
    Boolean(userId) &&
    user?.is_active === true &&
    (isMentor || isStudent) &&
    !isLogoutInProgress();

  // ==========================================================
  // AUTHENTICATION CONTEXT GUARD
  // ==========================================================

  function isCurrentContext(): boolean {
    const current =
      useAuthStore.getState();

    return (
      isEnabled &&
      !isLogoutInProgress() &&
      getAuthGeneration() === generation &&
      selectAuthStatus(current) === "authenticated" &&
      current.user?.id === userId &&
      current.user?.role === user?.role &&
      current.user?.is_active === true
    );
  }

  function assertCurrentContext(): void {
    if (!isCurrentContext()) {
      throw new Error(
        "Your authentication session has changed. Please sign in again.",
      );
    }
  }

  // ==========================================================
  // PERSONAL PROFILE QUERY
  // ==========================================================

  const personalProfileQuery = useQuery({
    queryKey:
      queryKeys.user.profile(userId),

    enabled: isEnabled,

    staleTime:
      PROFILE_MANAGEMENT_CONFIG.STALE_TIME,

    retry: false,

    queryFn: async ({ signal }) => {
      assertCurrentContext();

      const profile =
        await userApi.getMyProfile({
          signal,
        });

      assertCurrentContext();

      if (profile.id !== userId) {
        throw new Error(
          "Invalid user profile response.",
        );
      }

      return profile;
    },
  });

  // ==========================================================
  // MENTOR PROFILE QUERY
  // ==========================================================

  const mentorProfileQuery = useQuery({
    queryKey:
      queryKeys.mentors.myProfile(userId),

    enabled:
      isEnabled && isMentor,

    staleTime:
      PROFILE_MANAGEMENT_CONFIG.STALE_TIME,

    retry: false,

    queryFn: async ({ signal }) => {
      assertCurrentContext();

      try {
        const profile =
          await mentorApi.getMyProfile({
            signal,
          });

        assertCurrentContext();

        if (profile.user_id !== userId) {
          throw new Error(
            "Invalid mentor profile response.",
          );
        }

        return profile;
      } catch (error) {
        assertCurrentContext();

        if (
          normalizeApiError(error).status === 404
        ) {
          return null;
        }

        throw error;
      }
    },
  });

  // ==========================================================
  // STUDENT PROFILE QUERY
  // ==========================================================

  const studentProfileQuery = useQuery({
    queryKey:
      queryKeys.students.myProfile(userId),

    enabled:
      isEnabled && isStudent,

    staleTime:
      PROFILE_MANAGEMENT_CONFIG.STALE_TIME,

    retry: false,

    queryFn: async ({ signal }) => {
      assertCurrentContext();

      try {
        const profile =
          await studentApi.getMyProfile({
            signal,
          });

        assertCurrentContext();

        if (profile.user_id !== userId) {
          throw new Error(
            "Invalid student profile response.",
          );
        }

        return profile;
      } catch (error) {
        assertCurrentContext();

        if (
          normalizeApiError(error).status === 404
        ) {
          return null;
        }

        throw error;
      }
    },
  });

  // ==========================================================
  // DERIVED PROFILE STATE
  // ==========================================================

  const personalProfile =
    personalProfileQuery.data ??
    user ??
    null;

  const mentorProfile =
    mentorProfileQuery.data ?? null;

  const studentProfile =
    studentProfileQuery.data ?? null;

  const roleProfileQuery =
    isMentor
      ? mentorProfileQuery
      : studentProfileQuery;

  const hasMentorProfile =
    mentorProfile !== null;

  const hasStudentProfile =
    studentProfile !== null;

  const hasRoleProfile =
    isMentor
      ? hasMentorProfile
      : hasStudentProfile;

  const isRoleProfileMissing =
    isEnabled &&
    roleProfileQuery.isSuccess &&
    roleProfileQuery.data === null;

  // ==========================================================
  // CACHE INVALIDATION
  // ==========================================================

  async function invalidateProfileCaches():
    Promise<void> {
    if (!isCurrentContext()) {
      return;
    }

    await Promise.all([
      queryClient.invalidateQueries({
        queryKey:
          queryKeys.user.all(userId),
      }),

      queryClient.invalidateQueries({
        queryKey: ["mentors"],
      }),

      queryClient.invalidateQueries({
        queryKey:
          queryKeys.students.all(userId),
      }),

      queryClient.invalidateQueries({
        queryKey:
          queryKeys.dashboard.all(userId),
      }),

      queryClient.invalidateQueries({
        queryKey:
          queryKeys.sessions.all(userId),
      }),
    ]);
  }

  // ==========================================================
  // PROFILE MUTATION
  // ==========================================================

  const profileMutation = useMutation<
    ProfileMutationResult,
    Error,
    ProfileMutationInput
  >({
    mutationKey: [
      "profile-management",
      userId,
    ],

    scope: {
      id: `profile-management:${userId}`,
    },

    retry: false,

    mutationFn: async (input) => {
      assertCurrentContext();

      let result: ProfileMutationResult;

      switch (input.type) {
        case "personal": {
          const data =
            await userApi.updateProfile(
              input.payload,
            );

          if (data.id !== userId) {
            throw new Error(
              "Invalid user profile response.",
            );
          }

          result = {
            type: "personal",
            data,
          };

          break;
        }

        case "mentor": {
          if (!isMentor) {
            throw new Error(
              "Mentor access is required.",
            );
          }

          const data = input.create
            ? await mentorApi.createProfile(
                input.payload,
              )
            : await mentorApi.updateProfile(
                input.payload,
              );

          if (data.user_id !== userId) {
            throw new Error(
              "Invalid mentor profile response.",
            );
          }

          result = {
            type: "mentor",
            data,
          };

          break;
        }

        case "student": {
          if (!isStudent) {
            throw new Error(
              "Student access is required.",
            );
          }

          const data = input.create
            ? await studentApi.createProfile(
                input.payload,
              )
            : await studentApi.updateProfile(
                input.payload,
              );

          if (data.user_id !== userId) {
            throw new Error(
              "Invalid student profile response.",
            );
          }

          result = {
            type: "student",
            data,
          };

          break;
        }

        case "upload-avatar": {
          validateAvatarFile(input.file);

          const data =
            await userApi.uploadAvatar(
              input.file,
            );

          result = {
            type: "upload-avatar",
            data,
          };

          break;
        }

        case "delete-avatar": {
          const data =
            await userApi.deleteAvatar();

          result = {
            type: "delete-avatar",
            data,
          };

          break;
        }
      }

      assertCurrentContext();

      return result;
    },

    onSuccess: async (result) => {
      if (!isCurrentContext()) {
        return;
      }

      switch (result.type) {
        case "personal": {
          useAuthStore
            .getState()
            .setUser(result.data);

          queryClient.setQueryData(
            queryKeys.user.profile(userId),
            result.data,
          );

          break;
        }

        case "mentor": {
          queryClient.setQueryData(
            queryKeys.mentors.myProfile(userId),
            result.data,
          );

          break;
        }

        case "student": {
          queryClient.setQueryData(
            queryKeys.students.myProfile(userId),
            result.data,
          );

          break;
        }

        case "upload-avatar":
        case "delete-avatar": {
          const currentUser =
            useAuthStore.getState().user;

          if (
            currentUser &&
            currentUser.id === userId
          ) {
            const updatedUser = {
              ...currentUser,

              avatar_url:
                result.data.avatar_url,
            };

            useAuthStore
              .getState()
              .setUser(updatedUser);

            queryClient.setQueryData(
              queryKeys.user.profile(userId),

              (
                previous:
                  | UserProfileResponse
                  | undefined,
              ) => ({
                ...(previous ?? updatedUser),

                avatar_url:
                  result.data.avatar_url,
              }),
            );
          }

          break;
        }
      }

      await invalidateProfileCaches();
    },

    onError: async () => {
      await invalidateProfileCaches();
    },
  });

  // ==========================================================
  // SAFE MUTATION EXECUTION
  // ==========================================================

  async function executeMutation(
    input: ProfileMutationInput,
  ): Promise<ProfileMutationResult> {
    assertCurrentContext();

    if (
      mutationLock.current ||
      profileMutation.isPending
    ) {
      throw new Error(
        "Another profile update is already in progress.",
      );
    }

    mutationLock.current = true;

    try {
      const result =
        await profileMutation.mutateAsync(
          input,
        );

      assertCurrentContext();

      return result;
    } finally {
      mutationLock.current = false;
    }
  }

  // ==========================================================
  // SAVE PERSONAL INFORMATION
  // ==========================================================

  async function savePersonalProfile(
    values: PersonalProfileFormValues,
  ): Promise<UserProfileResponse> {
    assertValidForm(
      validatePersonalProfile(values),
    );

    const result =
      await executeMutation({
        type: "personal",

        payload:
          buildPersonalPayload(values),
      });

    if (result.type !== "personal") {
      throw new Error(
        "Unexpected profile response.",
      );
    }

    return result.data;
  }

  // ==========================================================
  // SAVE MENTOR PROFILE
  // ==========================================================

  async function saveMentorProfile(
    values: MentorProfileFormValues,
  ): Promise<MentorPublicProfileResponse> {
    assertCurrentContext();

    if (!isMentor) {
      throw new Error(
        "Mentor access is required.",
      );
    }

    assertValidForm(
      validateMentorProfile(values),
    );

    const existing =
      queryClient.getQueryData<
        MentorPublicProfileResponse | null
      >(
        queryKeys.mentors.myProfile(userId),
      );

    if (
      existing === undefined ||
      mentorProfileQuery.isError
    ) {
      throw new Error(
        "Refresh your mentor profile before saving.",
      );
    }

    const result =
      await executeMutation({
        type: "mentor",

        payload:
          buildMentorPayload(values),

        create: existing === null,
      });

    if (result.type !== "mentor") {
      throw new Error(
        "Unexpected mentor profile response.",
      );
    }

    return result.data;
  }

  // ==========================================================
  // SAVE STUDENT PROFILE
  // ==========================================================

  async function saveStudentProfile(
    values: StudentProfileFormValues,
  ): Promise<StudentCompleteProfileResponse> {
    assertCurrentContext();

    if (!isStudent) {
      throw new Error(
        "Student access is required.",
      );
    }

    assertValidForm(
      validateStudentProfile(values),
    );

    const existing =
      queryClient.getQueryData<
        StudentCompleteProfileResponse | null
      >(
        queryKeys.students.myProfile(userId),
      );

    if (
      existing === undefined ||
      studentProfileQuery.isError
    ) {
      throw new Error(
        "Refresh your student profile before saving.",
      );
    }

    const result =
      await executeMutation({
        type: "student",

        payload:
          buildStudentPayload(values),

        create: existing === null,
      });

    if (result.type !== "student") {
      throw new Error(
        "Unexpected student profile response.",
      );
    }

    return result.data;
  }

  // ==========================================================
  // UPLOAD AVATAR
  // ==========================================================

  async function uploadAvatar(
    file: File,
  ): Promise<AvatarUploadResponse> {
    validateAvatarFile(file);

    const result =
      await executeMutation({
        type: "upload-avatar",

        file,
      });

    if (
      result.type !== "upload-avatar"
    ) {
      throw new Error(
        "Unexpected avatar upload response.",
      );
    }

    return result.data;
  }

  // ==========================================================
  // DELETE AVATAR
  // ==========================================================

  async function deleteAvatar():
    Promise<AvatarDeleteResponse> {
    const result =
      await executeMutation({
        type: "delete-avatar",
      });

    if (
      result.type !== "delete-avatar"
    ) {
      throw new Error(
        "Unexpected avatar deletion response.",
      );
    }

    return result.data;
  }

  // ==========================================================
  // REFRESH PROFILE
  // ==========================================================

  async function refreshPersonalProfile():
    Promise<void> {
    assertCurrentContext();

    const result =
      await personalProfileQuery.refetch();

    assertCurrentContext();

    if (
      result.isSuccess &&
      result.data?.id === userId
    ) {
      useAuthStore
        .getState()
        .setUser(result.data);
    }
  }

  async function refreshRoleProfile():
    Promise<void> {
    assertCurrentContext();

    if (isMentor) {
      await mentorProfileQuery.refetch();
    } else if (isStudent) {
      await studentProfileQuery.refetch();
    }

    assertCurrentContext();
  }

  async function refreshProfile():
    Promise<void> {
    await Promise.all([
      refreshPersonalProfile(),

      refreshRoleProfile(),
    ]);
  }

  // ==========================================================
  // QUERY STATES
  // ==========================================================

  const isLoading =
    isEnabled &&
    (
      personalProfileQuery.isPending ||
      roleProfileQuery.isPending
    );

  const isFetching =
    isEnabled &&
    (
      personalProfileQuery.isFetching ||
      roleProfileQuery.isFetching
    );

  const isError =
    personalProfileQuery.isError ||
    roleProfileQuery.isError;

  const personalProfileError =
    personalProfileQuery.error
      ? normalizeApiError(
          personalProfileQuery.error,
        )
      : null;

  const roleProfileError =
    roleProfileQuery.error
      ? normalizeApiError(
          roleProfileQuery.error,
        )
      : null;

  const mutationError =
    profileMutation.error
      ? normalizeApiError(
          profileMutation.error,
        )
      : null;

  const activeMutation =
    profileMutation.isPending
      ? profileMutation.variables?.type ??
        null
      : null;

  // ==========================================================
  // PUBLIC HOOK INTERFACE
  // ==========================================================

  return {
    // Authentication

    user,

    userId,

    isEnabled,

    isMentor,

    isStudent,

    // Profile data

    personalProfile,

    mentorProfile,

    studentProfile,

    hasMentorProfile,

    hasStudentProfile,

    hasRoleProfile,

    isRoleProfileMissing,

    // Form values

    personalFormValues:
      createPersonalProfileValues(
        personalProfile,
      ),

    mentorFormValues:
      createMentorProfileValues(
        mentorProfile,
      ),

    studentFormValues:
      createStudentProfileValues(
        studentProfile,
      ),

    // Profile operations

    savePersonalProfile,

    saveMentorProfile,

    saveStudentProfile,

    uploadAvatar,

    deleteAvatar,

    // Query states

    isLoading,

    isFetching,

    isError,

    isPersonalProfileLoading:
      personalProfileQuery.isPending,

    isPersonalProfileFetching:
      personalProfileQuery.isFetching,

    isPersonalProfileError:
      personalProfileQuery.isError,

    isRoleProfileLoading:
      roleProfileQuery.isPending,

    isRoleProfileFetching:
      roleProfileQuery.isFetching,

    isRoleProfileError:
      roleProfileQuery.isError,

    personalProfileError,

    roleProfileError,

    // Mutation states

    activeMutation,

    isMutating:
      profileMutation.isPending,

    isSavingPersonalProfile:
      activeMutation === "personal",

    isSavingMentorProfile:
      activeMutation === "mentor",

    isSavingStudentProfile:
      activeMutation === "student",

    isUploadingAvatar:
      activeMutation === "upload-avatar",

    isDeletingAvatar:
      activeMutation === "delete-avatar",

    mutationError,

    resetMutationErrors:
      profileMutation.reset,

    // Refresh operations

    refreshProfile,

    refreshPersonalProfile,

    refreshRoleProfile,

    // React Query objects

    personalProfileQuery,

    mentorProfileQuery,

    studentProfileQuery,

    roleProfileQuery,

    profileMutation,
  };
}

// ============================================================
// EXPORTED HOOK RETURN TYPE
// ============================================================

export type ProfileManagementData =
  ReturnType<typeof useProfileManagement>;

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default useProfileManagement;