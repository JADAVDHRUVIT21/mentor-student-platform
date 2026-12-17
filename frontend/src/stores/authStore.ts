
import { create } from "zustand";
import axios, { CanceledError } from "axios";

import authService from "../api/auth";
import tokenManager from "../lib/tokenManager";

import {
  normalizeApiError,
} from "../utils/apiError";

import {
  API_ERROR_TYPES,
} from "../types/api";

import type {
  AuthState,
  AuthResponse,
  LoginRequest,
  RegisterRequest,
  RegisterResponse,
  ForgotPasswordRequest,
  ResetPasswordRequest,
  ChangePasswordRequest,
  MessageResponse,
  UserResponse,
  UserRole,
} from "../types/auth";

/* ==========================================
   Authentication Store Actions
========================================== */

interface AuthActions {
  login: (payload: LoginRequest) => Promise<void>;

  register: (
    payload: RegisterRequest,
  ) => Promise<RegisterResponse>;

  logout: () => Promise<void>;

  forgotPassword: (
    payload: ForgotPasswordRequest,
  ) => Promise<MessageResponse>;

  resetPassword: (
    payload: ResetPasswordRequest,
  ) => Promise<MessageResponse>;

  changePassword: (
    payload: ChangePasswordRequest,
  ) => Promise<MessageResponse>;

  setAuthenticated: (
    response: AuthResponse,
  ) => void;

  setUser: (user: UserResponse) => void;

  setLoading: (isLoading: boolean) => void;

  setRefreshing: (isRefreshing: boolean) => void;

  setError: (error: string | null) => void;

  clearError: () => void;

  clearAuth: () => void;

  isAuthenticated: () => boolean;

  hasRole: (role: UserRole) => boolean;
}

/* ==========================================
   Authentication Store Type
========================================== */

type AuthStore = AuthState & AuthActions;

/* ==========================================
   Authentication Operation Coordination
========================================== */

let authGeneration = 0;

let logoutInProgress = false;

let logoutTask: Promise<void> | null = null;

type LogoutPreparationHandler =
  () => Promise<void>;

let logoutPreparation: LogoutPreparationHandler =
  async () => undefined;

/* ==========================================
   Logout Coordination Exports
========================================== */

export function isLogoutInProgress(): boolean {
  return logoutInProgress;
}

export function getAuthGeneration(): number {
  return authGeneration;
}

export function setLogoutPreparation(
  handler: LogoutPreparationHandler,
): void {
  logoutPreparation = handler;
}

/* ==========================================
   Initial Authentication State
========================================== */

const initialState: AuthState = {
  user: null,

  session: null,

  status: "initializing",

  isLoading: false,

  isRefreshing: false,

  error: null,
};

/* ==========================================
   Authentication Error Context
========================================== */

type AuthErrorContext =
  | "login"
  | "register"
  | "forgot_password"
  | "reset_password"
  | "change_password";

/* ==========================================
   Authentication Error Message Resolution
========================================== */

function getAuthErrorMessage(
  error: unknown,
  fallback: string,
  context: AuthErrorContext,
): string {
  const normalizedError =
    normalizeApiError(error, {
      fallbackMessage: fallback,
    });

  /* ========================================
     Authentication-Specific Messages
  ======================================== */

  if (
    normalizedError.type ===
    API_ERROR_TYPES.UNAUTHORIZED
  ) {
    switch (context) {
      case "login":
        return (
          "Authentication failed. Please check " +
          "your email and password."
        );

      case "reset_password":
        return (
          "Unable to verify your password reset " +
          "request. Please check your verification code."
        );

      case "change_password":
        return (
          "Authentication failed. Please verify " +
          "your current password or sign in again."
        );

      default:
        return normalizedError.message;
    }
  }

  /* ========================================
     Registration Conflict
  ======================================== */

  if (
    normalizedError.type ===
      API_ERROR_TYPES.CONFLICT &&
    context === "register"
  ) {
    return (
      "Unable to create your account because " +
      "the request conflicts with an existing resource."
    );
  }

  return normalizedError.message;
}

/* ==========================================
   Authentication Operation Cancellation

   CanceledError is imported directly from
   Axios to avoid namespace type errors.

   TypeScript automatically infers the
   correct return type.
========================================== */

function createAuthCancellationError() {
  return new CanceledError(
    "Authentication operation was cancelled.",
  );
}

/* ==========================================
   Check Current Authentication Operation
========================================== */

function isCurrentAuthOperation(
  generation: number,
): boolean {
  return (
    generation === authGeneration &&
    !logoutInProgress
  );
}

/* ==========================================
   User Response Validation
========================================== */

function isValidUser(
  value: unknown,
): value is UserResponse {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return false;
  }

  const user = value as Partial<UserResponse>;

  return (
    typeof user.id === "string" &&
    user.id.trim().length > 0 &&

    typeof user.full_name === "string" &&

    typeof user.email === "string" &&

    (
      user.role === "mentor" ||
      user.role === "student"
    ) &&

    (
      user.avatar_url === null ||
      typeof user.avatar_url === "string"
    ) &&

    (
      user.bio === null ||
      typeof user.bio === "string"
    ) &&

    user.is_active === true &&

    typeof user.created_at === "string" &&

    typeof user.updated_at === "string"
  );
}

/* ==========================================
   Zustand Authentication Store
========================================== */

export const useAuthStore = create<AuthStore>(
  (set, get) => {
    /* ======================================
       Shared Authentication Action Runner
    ====================================== */

    async function runAction<T>(
      action: () => Promise<T>,
      fallback: string,
      context: AuthErrorContext,
    ): Promise<T> {
      /* ====================================
         Prevent Actions During Logout
      ==================================== */

      if (logoutInProgress) {
        throw createAuthCancellationError();
      }

      /* ====================================
         Prevent Concurrent Auth Actions
      ==================================== */

      if (get().isLoading) {
        throw new Error(
          "An authentication request is already in progress.",
        );
      }

      const generation = authGeneration;

      set({
        isLoading: true,
        error: null,
      });

      try {
        const result = await action();

        /* ==================================
           Reject Stale Authentication Result
        ================================== */

        if (
          !isCurrentAuthOperation(generation)
        ) {
          throw createAuthCancellationError();
        }

        return result;
      } catch (error: unknown) {
        /* ==================================
           Reject Stale Authentication Errors
        ================================== */

        if (
          !isCurrentAuthOperation(generation)
        ) {
          throw createAuthCancellationError();
        }

        /* ==================================
           Normalize API Error
        ================================== */

        const normalizedError =
          normalizeApiError(error, {
            fallbackMessage: fallback,
          });

        /* ==================================
           Handle Cancelled Requests Silently
        ================================== */

        if (normalizedError.isCancelled) {
          if (axios.isCancel(error)) {
            throw error;
          }

          throw createAuthCancellationError();
        }

        /* ==================================
           Resolve Safe Authentication Message
        ================================== */

        const message =
          getAuthErrorMessage(
            error,
            fallback,
            context,
          );

        /* ==================================
           Update Current Authentication State
        ================================== */

        if (
          isCurrentAuthOperation(generation)
        ) {
          set({ error: message });
        }

        /* ==================================
           Preserve Original Axios Error

           Retains HTTP status, validation
           details and Retry-After headers.

           Never display raw Axios errors
           directly in UI components.
        ================================== */

        if (axios.isAxiosError(error)) {
          throw error;
        }

        /* ==================================
           Sanitize Non-Axios Errors
        ================================== */

        throw new Error(message);
      } finally {
        /* ==================================
           Clear Current Loading State
        ================================== */

        if (
          isCurrentAuthOperation(generation)
        ) {
          set({ isLoading: false });
        }
      }
    }

    return {
      ...initialState,

      /* ====================================
         Set Authenticated Session
      ==================================== */

      setAuthenticated: (
        response: AuthResponse,
      ): void => {
        if (logoutInProgress) {
          throw createAuthCancellationError();
        }

        if (!isValidUser(response.user)) {
          throw new Error(
            "Invalid or inactive user account.",
          );
        }

        const session =
          tokenManager.setTokens(response);

        set({
          user: response.user,
          session,
          status: "authenticated",
          isLoading: false,
          isRefreshing: false,
          error: null,
        });
      },

      /* ====================================
         Login
      ==================================== */

      login: async (
        payload: LoginRequest,
      ): Promise<void> => {
        if (
          logoutInProgress ||
          get().isLoading ||
          get().isRefreshing ||
          get().status !== "unauthenticated"
        ) {
          throw new Error(
            "Unable to start a new login session.",
          );
        }

        const generation = ++authGeneration;

        await runAction(
          async () => {
            const response =
              await authService.login(payload);

            /* ==============================
               Reject Stale Login Response
            ============================== */

            if (
              !isCurrentAuthOperation(
                generation,
              )
            ) {
              throw createAuthCancellationError();
            }

            get().setAuthenticated(response);
          },

          "Unable to sign in. Please try again.",

          "login",
        );
      },

      /* ====================================
         Registration
      ==================================== */

      register: async (
        payload: RegisterRequest,
      ): Promise<RegisterResponse> => {
        return runAction(
          () => authService.register(payload),

          "Unable to create your account. Please try again.",

          "register",
        );
      },

      /* ====================================
         Secure Logout
      ==================================== */

      logout: (): Promise<void> => {
        if (logoutTask) {
          return logoutTask;
        }

        if (logoutInProgress) {
          return Promise.resolve();
        }

        logoutInProgress = true;

        authGeneration += 1;

        let logoutWarning: string | null = null;

        const hadSession =
          tokenManager.hasSession();

        const task = Promise.resolve()
          .then(async () => {
            /* ==============================
               Coordinate Pending Refresh
            ============================== */

            try {
              await logoutPreparation();
            } catch {
              logoutWarning =
                "Signed out locally, but session cleanup could not be fully confirmed.";
            }

            /* ==============================
               Request Backend Logout
            ============================== */

            try {
              if (tokenManager.hasSession()) {
                await authService.logout();
              } else if (hadSession) {
                logoutWarning =
                  "Signed out locally, but server logout could not be confirmed.";
              }
            } catch {
              logoutWarning =
                "Signed out locally, but server logout could not be confirmed.";
            }
          })
          .finally(() => {
            /* ==============================
               Always Clear Local Session
            ============================== */

            try {
              get().clearAuth();
            } catch {
              logoutWarning =
                "Local session cleanup could not be fully confirmed. Close this tab and sign in again.";
            } finally {
              logoutInProgress = false;

              logoutTask = null;

              set({
                isLoading: false,
                isRefreshing: false,
                error: logoutWarning,
              });
            }
          });

        logoutTask = task;

        set({
          isLoading: true,
          error: null,
        });

        return task;
      },

      /* ====================================
         Forgot Password
      ==================================== */

      forgotPassword: async (
        payload: ForgotPasswordRequest,
      ): Promise<MessageResponse> => {
        return runAction(
          () => authService.forgotPassword(payload),

          "Unable to request password recovery.",

          "forgot_password",
        );
      },

      /* ====================================
         Reset Password
      ==================================== */

      resetPassword: async (
        payload: ResetPasswordRequest,
      ): Promise<MessageResponse> => {
        return runAction(
          () => authService.resetPassword(payload),

          "Unable to reset your password.",

          "reset_password",
        );
      },

      /* ====================================
         Change Password
      ==================================== */

      changePassword: async (
        payload: ChangePasswordRequest,
      ): Promise<MessageResponse> => {
        return runAction(
          () => authService.changePassword(payload),

          "Unable to change your password.",

          "change_password",
        );
      },

      /* ====================================
         Update Current User
      ==================================== */

      setUser: (user: UserResponse): void => {
        const currentUser = get().user;

        if (
          logoutInProgress ||
          !isValidUser(user) ||
          get().status !== "authenticated" ||
          currentUser?.id !== user.id
        ) {
          throw new Error(
            "Invalid authenticated user update.",
          );
        }

        set({ user });
      },

      /* ====================================
         Loading State
      ==================================== */

      setLoading: (
        isLoading: boolean,
      ): void => {
        if (logoutInProgress) {
          return;
        }

        set({ isLoading });
      },

      /* ====================================
         Refreshing State
      ==================================== */

      setRefreshing: (
        isRefreshing: boolean,
      ): void => {
        if (
          logoutInProgress &&
          isRefreshing
        ) {
          return;
        }

        set({ isRefreshing });
      },

      /* ====================================
         Error Management
      ==================================== */

      setError: (
        error: string | null,
      ): void => {
        if (logoutInProgress) {
          return;
        }

        set({ error });
      },

      clearError: (): void => {
        set({ error: null });
      },

      /* ====================================
         Clear Authentication
      ==================================== */

      clearAuth: (): void => {
        authGeneration += 1;

        try {
          tokenManager.clearSession();
        } finally {
          set({
            user: null,
            session: null,
            status: "unauthenticated",
            isLoading: logoutInProgress,
            isRefreshing: false,
            error: null,
          });
        }
      },

      /* ====================================
         Authentication Status
      ==================================== */

      isAuthenticated: (): boolean => {
        const state = get();

        return (
          !logoutInProgress &&
          state.status === "authenticated" &&
          state.user !== null &&
          state.user.is_active &&
          tokenManager.hasSession()
        );
      },

      /* ====================================
         Role-Based Authentication
      ==================================== */

      hasRole: (role: UserRole): boolean => {
        return (
          get().isAuthenticated() &&
          get().user?.role === role
        );
      },
    };
  },
);

/* ==========================================
   Authentication Selectors
========================================== */

export const selectUser = (
  state: AuthStore,
): UserResponse | null => state.user;

export const selectAuthStatus = (
  state: AuthStore,
) => state.status;

export const selectIsAuthenticated = (
  state: AuthStore,
): boolean =>
  !logoutInProgress &&
  state.status === "authenticated" &&
  state.user !== null &&
  state.user.is_active &&
  state.session !== null;

export const selectIsMentor = (
  state: AuthStore,
): boolean =>
  selectIsAuthenticated(state) &&
  state.user?.role === "mentor";

export const selectIsStudent = (
  state: AuthStore,
): boolean =>
  selectIsAuthenticated(state) &&
  state.user?.role === "student";

export const selectIsLoading = (
  state: AuthStore,
): boolean => state.isLoading;

export const selectIsRefreshing = (
  state: AuthStore,
): boolean => state.isRefreshing;

export const selectAuthError = (
  state: AuthStore,
): string | null => state.error;

/* ==========================================
   Logout Status Selector
========================================== */

export const selectIsLoggingOut = (
  state: AuthStore,
): boolean =>
  state.isLoading && logoutInProgress;

/* ==========================================
   Default Export
========================================== */

export default useAuthStore;