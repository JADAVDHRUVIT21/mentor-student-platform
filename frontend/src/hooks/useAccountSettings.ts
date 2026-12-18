/**
 * Mentor Student Platform
 * Account Settings Management Hook
 */

import { useRef, useState } from "react";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
  selectIsAuthenticated,
  selectIsLoading,
  selectIsRefreshing,
  selectIsLoggingOut,
  getAuthGeneration,
  isLogoutInProgress,
} from "../stores/authStore";

import useThemeStore, {
  selectTheme,
  selectResolvedTheme,
  selectSetTheme,
  selectResetTheme,
} from "../stores/themeStore";

import { AUTH_VALIDATION } from "../types/auth";

import type {
  MessageResponse,
  ChangePasswordRequest,
} from "../types/auth";

import type { ThemeMode } from "../types/theme";

import { normalizeApiError } from "../utils/apiError";

// ============================================================
// CONFIGURATION
// ============================================================

export const ACCOUNT_SETTINGS_CONFIG = Object.freeze({
  PASSWORD_MIN_LENGTH:
    AUTH_VALIDATION.PASSWORD_MIN_LENGTH,

  PASSWORD_MAX_LENGTH:
    AUTH_VALIDATION.PASSWORD_MAX_LENGTH,

  PASSWORD_MAX_BYTES:
    AUTH_VALIDATION.PASSWORD_MAX_BYTES,

  CURRENT_PASSWORD_MIN_LENGTH:
    AUTH_VALIDATION.LOGIN_PASSWORD_MIN_LENGTH,
});

// ============================================================
// FORM TYPES
// ============================================================

export interface ChangePasswordFormValues {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export type ChangePasswordFormErrors = Partial<
  Record<keyof ChangePasswordFormValues, string>
>;

export type PasswordStrengthLevel =
  | "empty"
  | "weak"
  | "fair"
  | "good"
  | "strong";

export interface PasswordStrength {
  score: number;
  level: PasswordStrengthLevel;
  label: string;
  percentage: number;
  requirements: {
    minimumLength: boolean;
    maximumLength: boolean;
    lowercase: boolean;
    uppercase: boolean;
    number: boolean;
    specialCharacter: boolean;
  };
}

// ============================================================
// DEFAULT FORM VALUES
// ============================================================

export function createPasswordFormValues():
  ChangePasswordFormValues {
  return {
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  };
}

// ============================================================
// PASSWORD BYTE LENGTH
// ============================================================

export function getPasswordByteLength(
  password: string,
): number {
  return new TextEncoder().encode(password).length;
}

export function getPasswordCharacterLength(
  password: string,
): number {
  return Array.from(password).length;
}

// ============================================================
// PASSWORD STRENGTH
// ============================================================

export function getPasswordStrength(
  password: string,
): PasswordStrength {
  const characterLength =
    getPasswordCharacterLength(password);

  const byteLength =
    getPasswordByteLength(password);

  const requirements = {
    minimumLength:
      characterLength >=
      ACCOUNT_SETTINGS_CONFIG.PASSWORD_MIN_LENGTH,

    maximumLength:
      characterLength <=
        ACCOUNT_SETTINGS_CONFIG.PASSWORD_MAX_LENGTH &&
      byteLength <=
        ACCOUNT_SETTINGS_CONFIG.PASSWORD_MAX_BYTES,

    lowercase: /[a-z]/.test(password),

    uppercase: /[A-Z]/.test(password),

    number: /[0-9]/.test(password),

    specialCharacter:
      /[^a-zA-Z0-9\s]/.test(password),
  };

  if (!password) {
    return {
      score: 0,
      level: "empty",
      label: "Enter a new password",
      percentage: 0,
      requirements,
    };
  }

  let score = 0;

  if (requirements.minimumLength) {
    score += 2;
  }

  if (characterLength >= 16) {
    score += 1;
  }

  if (requirements.lowercase) {
    score += 1;
  }

  if (requirements.uppercase) {
    score += 1;
  }

  if (requirements.number) {
    score += 1;
  }

  if (requirements.specialCharacter) {
    score += 1;
  }

  if (
    !requirements.minimumLength ||
    !requirements.maximumLength
  ) {
    return {
      score: 1,
      level: "weak",
      label: "Weak",
      percentage: 25,
      requirements,
    };
  }

  if (score <= 3) {
    return {
      score,
      level: "weak",
      label: "Weak",
      percentage: 25,
      requirements,
    };
  }

  if (score <= 4) {
    return {
      score,
      level: "fair",
      label: "Fair",
      percentage: 50,
      requirements,
    };
  }

  if (score <= 5) {
    return {
      score,
      level: "good",
      label: "Good",
      percentage: 75,
      requirements,
    };
  }

  return {
    score,
    level: "strong",
    label: "Strong",
    percentage: 100,
    requirements,
  };
}

// ============================================================
// PASSWORD FORM VALIDATION
// ============================================================

export function validateChangePassword(
  values: ChangePasswordFormValues,
): ChangePasswordFormErrors {
  const errors: ChangePasswordFormErrors = {};

  const currentLength =
    getPasswordCharacterLength(
      values.currentPassword,
    );

  const currentBytes =
    getPasswordByteLength(
      values.currentPassword,
    );

  const newLength =
    getPasswordCharacterLength(
      values.newPassword,
    );

  const newBytes =
    getPasswordByteLength(
      values.newPassword,
    );

  // Current password

  if (
    currentLength <
    ACCOUNT_SETTINGS_CONFIG.CURRENT_PASSWORD_MIN_LENGTH
  ) {
    errors.currentPassword =
      "Enter your current password.";
  } else if (
    currentLength >
      ACCOUNT_SETTINGS_CONFIG.PASSWORD_MAX_LENGTH ||
    currentBytes >
      ACCOUNT_SETTINGS_CONFIG.PASSWORD_MAX_BYTES
  ) {
    errors.currentPassword =
      "Current password cannot exceed 72 bytes.";
  }

  // New password

  if (!values.newPassword) {
    errors.newPassword =
      "Enter a new password.";
  } else if (
    newLength <
    ACCOUNT_SETTINGS_CONFIG.PASSWORD_MIN_LENGTH
  ) {
    errors.newPassword =
      "New password must contain at least 12 characters.";
  } else if (
    newLength >
      ACCOUNT_SETTINGS_CONFIG.PASSWORD_MAX_LENGTH ||
    newBytes >
      ACCOUNT_SETTINGS_CONFIG.PASSWORD_MAX_BYTES
  ) {
    errors.newPassword =
      "New password cannot exceed 72 bytes.";
  } else if (
    values.newPassword === values.currentPassword
  ) {
    errors.newPassword =
      "Choose a password different from your current password.";
  }

  // Password confirmation

  if (!values.confirmPassword) {
    errors.confirmPassword =
      "Confirm your new password.";
  } else if (
    values.confirmPassword !== values.newPassword
  ) {
    errors.confirmPassword =
      "Passwords do not match.";
  }

  return errors;
}

// ============================================================
// ACCOUNT SETTINGS HOOK
// ============================================================

export function useAccountSettings() {
  // Authentication state

  const user = useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const isAuthenticated =
    useAuthStore(selectIsAuthenticated);

  const isAuthLoading =
    useAuthStore(selectIsLoading);

  const isRefreshing =
    useAuthStore(selectIsRefreshing);

  const isLoggingOut =
    useAuthStore(selectIsLoggingOut);

  const changePasswordAction = useAuthStore(
    (state) => state.changePassword,
  );

  const logoutAction = useAuthStore(
    (state) => state.logout,
  );

  // Existing theme infrastructure

  const theme = useThemeStore(selectTheme);

  const resolvedTheme = useThemeStore(
    selectResolvedTheme,
  );

  const setThemeAction = useThemeStore(
    selectSetTheme,
  );

  const resetThemeAction = useThemeStore(
    selectResetTheme,
  );

  // Local operation state

  const [isChangingPassword, setIsChangingPassword] =
    useState(false);

  const [isSigningOut, setIsSigningOut] =
    useState(false);

  const [passwordError, setPasswordError] =
    useState<string | null>(null);

  const [logoutError, setLogoutError] =
    useState<string | null>(null);

  const operationLock = useRef(false);

  const userId = user?.id ?? null;

  const isEnabled =
    authStatus === "authenticated" &&
    isAuthenticated &&
    user !== null &&
    user.is_active &&
    (
      user.role === "mentor" ||
      user.role === "student"
    );

  const isBusy =
    isAuthLoading ||
    isRefreshing ||
    isChangingPassword ||
    isSigningOut ||
    isLoggingOut;

  // ==========================================================
  // VERIFY CURRENT ACCOUNT
  // ==========================================================

  function isCurrentAccount(
    expectedUserId: string,
    generation: number,
  ): boolean {
    const current = useAuthStore.getState();

    return (
      getAuthGeneration() === generation &&
      !isLogoutInProgress() &&
      selectAuthStatus(current) ===
        "authenticated" &&
      selectIsAuthenticated(current) &&
      current.user?.id === expectedUserId &&
      current.user.is_active
    );
  }

  // ==========================================================
  // CHANGE PASSWORD
  // ==========================================================

  async function changePassword(
    values: ChangePasswordFormValues,
  ): Promise<MessageResponse> {
    const current = useAuthStore.getState();

    if (
      !isEnabled ||
      !userId ||
      isBusy ||
      operationLock.current ||
      isLogoutInProgress() ||
      current.isLoading ||
      current.isRefreshing
    ) {
      throw new Error(
        "Password change is currently unavailable.",
      );
    }

    const validation =
      validateChangePassword(values);

    if (Object.keys(validation).length > 0) {
      throw new Error(
        "Please correct the password form errors.",
      );
    }

    const generation = getAuthGeneration();

    if (!isCurrentAccount(userId, generation)) {
      throw new Error(
        "Your authentication session has changed.",
      );
    }

    operationLock.current = true;

    setIsChangingPassword(true);
    setPasswordError(null);

    const payload: ChangePasswordRequest = {
      current_password: values.currentPassword,
      new_password: values.newPassword,
    };

    try {
      const response =
        await changePasswordAction(payload);

      if (
        !isCurrentAccount(userId, generation)
      ) {
        throw new Error(
          "Your authentication session has changed.",
        );
      }

      return response;
    } catch (error: unknown) {
      if (
        isCurrentAccount(userId, generation)
      ) {
        const message =
          useAuthStore.getState().error ??
          normalizeApiError(error).message;

        setPasswordError(message);
      }

      throw error;
    } finally {
      operationLock.current = false;

      setIsChangingPassword(false);
    }
  }

  // ==========================================================
  // SECURE LOGOUT
  // ==========================================================

  async function logout(): Promise<void> {
    const current = useAuthStore.getState();

    if (
      !isEnabled ||
      !userId ||
      isBusy ||
      operationLock.current ||
      isLogoutInProgress() ||
      current.isLoading ||
      current.isRefreshing
    ) {
      return;
    }

    const generation = getAuthGeneration();

    if (!isCurrentAccount(userId, generation)) {
      return;
    }

    operationLock.current = true;

    setIsSigningOut(true);
    setLogoutError(null);

    try {
      await logoutAction();

      const latest = useAuthStore.getState();

      if (
        selectAuthStatus(latest) ===
        "authenticated"
      ) {
        throw new Error(
          "Unable to complete sign out.",
        );
      }
    } catch (error: unknown) {
      const latest = useAuthStore.getState();

      if (
        latest.user?.id === userId
      ) {
        setLogoutError(
          normalizeApiError(error).message,
        );
      }

      throw error;
    } finally {
      operationLock.current = false;

      setIsSigningOut(false);
    }
  }

  // ==========================================================
  // APPEARANCE SETTINGS
  // ==========================================================

  function setTheme(mode: ThemeMode): void {
    if (
      !isEnabled ||
      isLogoutInProgress()
    ) {
      return;
    }

    setThemeAction(mode);
  }

  function resetTheme(): void {
    if (
      !isEnabled ||
      isLogoutInProgress()
    ) {
      return;
    }

    resetThemeAction();
  }

  // ==========================================================
  // CLEAR LOCAL ERRORS
  // ==========================================================

  function clearPasswordError(): void {
    setPasswordError(null);
  }

  function clearLogoutError(): void {
    setLogoutError(null);
  }

  // ==========================================================
  // PUBLIC HOOK INTERFACE
  // ==========================================================

  return {
    // Account information

    user,
    userId,
    authStatus,
    isAuthenticated,
    isEnabled,

    // Authentication state

    isAuthLoading,
    isRefreshing,
    isBusy,

    // Password management

    changePassword,
    isChangingPassword,
    passwordError,
    clearPasswordError,

    // Logout management

    logout,
    isSigningOut,
    isLoggingOut,
    logoutError,
    clearLogoutError,

    // Appearance management

    theme,
    resolvedTheme,
    setTheme,
    resetTheme,
  };
}

// ============================================================
// EXPORTED HOOK RETURN TYPE
// ============================================================

export type AccountSettingsData =
  ReturnType<typeof useAccountSettings>;

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default useAccountSettings;