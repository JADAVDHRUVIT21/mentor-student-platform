
/* ==========================================
   User Roles
========================================== */

export const USER_ROLES = {
  MENTOR: "mentor",
  STUDENT: "student",
} as const;

export type UserRole =
  (typeof USER_ROLES)[keyof typeof USER_ROLES];

/* ==========================================
   Registration Request
========================================== */

export interface RegisterRequest {
  full_name: string;
  email: string;
  password: string;
  role?: UserRole;
}

/* ==========================================
   Login Request
========================================== */

export interface LoginRequest {
  email: string;
  password: string;
}

/* ==========================================
   Refresh Token Request
========================================== */

export interface RefreshTokenRequest {
  refresh_token: string;
}

/* ==========================================
   Forgot Password Request
========================================== */

export interface ForgotPasswordRequest {
  email: string;
}

/* ==========================================
   Reset Password Request
========================================== */

export interface ResetPasswordRequest {
  email: string;
  otp: string;
  new_password: string;
}

/* ==========================================
   Change Password Request
========================================== */

export interface ChangePasswordRequest {
  current_password: string;
  new_password: string;
}

/* ==========================================
   Authenticated User Response
========================================== */

export interface UserResponse {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  avatar_url: string | null;
  bio: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

/* ==========================================
   Token Response
========================================== */

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
}

/* ==========================================
   Authentication Response
========================================== */

export interface AuthResponse
  extends TokenResponse {
  user: UserResponse;
}

/* ==========================================
   Registration Response
========================================== */

export interface RegisterResponse {
  message: string;
  email: string;
  email_confirmation_required: boolean;
}

/* ==========================================
   Generic Message Response
========================================== */

export interface MessageResponse {
  message: string;
}

/* ==========================================
   Frontend Authentication Session
========================================== */

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresAt: number;
}

/* ==========================================
   Frontend Authentication Status
========================================== */

export type AuthStatus =
  | "initializing"
  | "authenticated"
  | "unauthenticated";

/* ==========================================
   Frontend Authentication State
========================================== */

export interface AuthState {
  user: UserResponse | null;
  session: AuthSession | null;
  status: AuthStatus;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
}

/* ==========================================
   Authentication Validation Constants
========================================== */

export const AUTH_VALIDATION = {
  FULL_NAME_MIN_LENGTH: 2,
  FULL_NAME_MAX_LENGTH: 120,

  PASSWORD_MIN_LENGTH: 12,
  PASSWORD_MAX_LENGTH: 72,
  PASSWORD_MAX_BYTES: 72,

  LOGIN_PASSWORD_MIN_LENGTH: 1,

  OTP_LENGTH: 8,
  OTP_PATTERN: /^[0-9]{8}$/,
} as const;