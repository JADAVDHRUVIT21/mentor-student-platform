
import type {
  UserRole,
  UserResponse,
} from "./auth";

/* ==========================================
   User Profile Update Request
========================================== */

export type UserProfileUpdate =
  | {
      full_name: string;
      bio?: string | null;
    }
  | {
      full_name?: string;
      bio: string | null;
    };

/* ==========================================
   Private User Profile Response
========================================== */

export type UserProfileResponse = UserResponse;

/* ==========================================
   Public User Profile Response
========================================== */

export interface UserPublicProfileResponse {
  id: string;
  full_name: string;
  role: UserRole;
  avatar_url: string | null;
  bio: string | null;
}

/* ==========================================
   Avatar Upload Response
========================================== */

export interface AvatarUploadResponse {
  message: string;
  avatar_url: string;
}

/* ==========================================
   Avatar Delete Response
========================================== */

export interface AvatarDeleteResponse {
  message: string;
  avatar_url: null;
}

/* ==========================================
   User Profile Validation Constants
========================================== */

export const USER_VALIDATION = {
  FULL_NAME_MIN_LENGTH: 2,
  FULL_NAME_MAX_LENGTH: 120,
  BIO_MAX_LENGTH: 1000,
} as const;
