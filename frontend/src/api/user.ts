/**
 * Mentor Student Platform
 * User Profile API Service
 */

import { apiClient } from "./client";

import { API_ENDPOINTS } from "./endpoints";

import type {
  UserProfileUpdate,
  UserProfileResponse,
  AvatarUploadResponse,
  AvatarDeleteResponse,
} from "../types/user";

// ============================================================
// REQUEST OPTIONS
// ============================================================

export interface UserRequestOptions {
  signal?: AbortSignal;
}

// ============================================================
// AVATAR CONFIGURATION
// ============================================================

export const AVATAR_CONFIG = Object.freeze({
  MAX_SIZE_BYTES: 5 * 1024 * 1024,

  MAX_SIZE_MB: 5,

  ALLOWED_TYPES: [
    "image/jpeg",
    "image/png",
    "image/webp",
  ] as readonly string[],

  ACCEPT: "image/jpeg,image/png,image/webp",
});

// ============================================================
// AVATAR VALIDATION
// ============================================================

export function validateAvatarFile(
  file: File,
): void {
  if (!(file instanceof File)) {
    throw new Error(
      "Please select a valid image file.",
    );
  }

  if (file.size === 0) {
    throw new Error(
      "The selected image is empty.",
    );
  }

  if (
    !AVATAR_CONFIG.ALLOWED_TYPES.includes(
      file.type,
    )
  ) {
    throw new Error(
      "Only JPEG, PNG and WebP images are supported.",
    );
  }

  if (
    file.size >
    AVATAR_CONFIG.MAX_SIZE_BYTES
  ) {
    throw new Error(
      "Profile pictures must not exceed 5 MB.",
    );
  }
}

// ============================================================
// GET CURRENT USER PROFILE
// ============================================================

export async function getMyUserProfile(
  options: UserRequestOptions = {},
): Promise<UserProfileResponse> {
  const response =
    await apiClient.get<UserProfileResponse>(
      API_ENDPOINTS.USER.ME,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// UPDATE PERSONAL INFORMATION
// ============================================================

export async function updateMyUserProfile(
  payload: UserProfileUpdate,
  options: UserRequestOptions = {},
): Promise<UserProfileResponse> {
  const response =
    await apiClient.patch<UserProfileResponse>(
      API_ENDPOINTS.USER.UPDATE_PROFILE,
      payload,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// UPLOAD PROFILE PICTURE
// ============================================================

export async function uploadMyAvatar(
  file: File,
  options: UserRequestOptions = {},
): Promise<AvatarUploadResponse> {
  validateAvatarFile(file);

  const formData = new FormData();

  formData.append(
    "file",
    file,
    file.name,
  );

  const response =
    await apiClient.post<AvatarUploadResponse>(
      API_ENDPOINTS.USER.UPLOAD_AVATAR,
      formData,
      {
        signal: options.signal,

        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );

  return response.data;
}

// ============================================================
// DELETE PROFILE PICTURE
// ============================================================

export async function deleteMyAvatar(
  options: UserRequestOptions = {},
): Promise<AvatarDeleteResponse> {
  const response =
    await apiClient.delete<AvatarDeleteResponse>(
      API_ENDPOINTS.USER.DELETE_AVATAR,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

// ============================================================
// USER API SERVICE
// ============================================================

export const userApi = Object.freeze({
  getMyProfile: getMyUserProfile,

  updateProfile: updateMyUserProfile,

  uploadAvatar: uploadMyAvatar,

  deleteAvatar: deleteMyAvatar,
});

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default userApi;