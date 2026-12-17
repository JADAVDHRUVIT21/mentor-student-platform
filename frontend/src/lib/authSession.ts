
import authService from "../api/auth";

import tokenManager from "./tokenManager";
import tokenRefreshManager from "./tokenRefresh";

import {
  initializeAuthIntegration,
} from "./authIntegration";

import useAuthStore, {
  getAuthGeneration,
  isLogoutInProgress,
} from "../stores/authStore";

import {
  normalizeApiError,
} from "../utils/apiError";

import {
  API_ERROR_TYPES,
} from "../types/api";

import type {
  NormalizedApiError,
} from "../types/api";

import type {
  AuthSession,
} from "../types/auth";

/* ==========================================
   Authentication Session State
========================================== */

let initializationTask: Promise<void> | null =
  null;

let initialized = false;

/* ==========================================
   Authentication Session Validation
========================================== */

function isUnauthorizedError(
  error: NormalizedApiError,
): boolean {
  return (
    error.type === API_ERROR_TYPES.UNAUTHORIZED ||
    error.type === API_ERROR_TYPES.FORBIDDEN
  );
}

/* ==========================================
   Session Restoration Error Message

   Uses centralized API error classification.

   Never exposes raw backend responses,
   authentication tokens or Axios internals.
========================================== */

function getSessionErrorMessage(
  error: NormalizedApiError,
): string {
  switch (error.type) {
    /* ======================================
       Invalid or Expired Session
    ====================================== */

    case API_ERROR_TYPES.UNAUTHORIZED:
    case API_ERROR_TYPES.FORBIDDEN:
      return (
        "Your session is no longer valid. " +
        "Please sign in again."
      );

    /* ======================================
       Network Connection Failure
    ====================================== */

    case API_ERROR_TYPES.NETWORK:
      return (
        error.message +
        " Please sign in again when your connection is available."
      );

    /* ======================================
       Request Timeout
    ====================================== */

    case API_ERROR_TYPES.TIMEOUT:
      return (
        "Session restoration timed out. " +
        "Please try signing in again."
      );

    /* ======================================
       Rate Limit Exceeded
    ====================================== */

    case API_ERROR_TYPES.RATE_LIMIT:
      return (
        "Too many authentication requests. " +
        "Please try again later."
      );

    /* ======================================
       Server Error
    ====================================== */

    case API_ERROR_TYPES.SERVER:
      return (
        "The authentication service is temporarily unavailable. " +
        "Please try signing in again later."
      );

    /* ======================================
       Cancelled Restoration
    ====================================== */

    case API_ERROR_TYPES.CANCELLED:
      return "";

    /* ======================================
       Unknown Session Restoration Error
    ====================================== */

    default:
      return (
        "Unable to restore your session. " +
        "Please sign in again."
      );
  }
}

/* ==========================================
   Restore Authentication Session
========================================== */

async function restoreAuthenticationSession():
  Promise<void> {
  const store = useAuthStore.getState();

  /* ========================================
     Validate Initialization State
  ======================================== */

  if (
    store.status !== "initializing" ||
    isLogoutInProgress()
  ) {
    return;
  }

  /* ========================================
     Capture Authentication Generation
  ======================================== */

  const generation = getAuthGeneration();

  /* ========================================
     Validate Current Restoration Operation
  ======================================== */

  function isCurrentOperation(): boolean {
    return (
      !isLogoutInProgress() &&
      generation === getAuthGeneration() &&
      useAuthStore.getState().status ===
        "initializing"
    );
  }

  /* ========================================
     Restore Browser Session
  ======================================== */

  const restoredSession =
    tokenManager.restoreSession();

  /* ========================================
     Handle Missing Session
  ======================================== */

  if (!restoredSession) {
    if (isCurrentOperation()) {
      useAuthStore.getState().clearAuth();
    }

    return;
  }

  /* ========================================
     Create Validated Non-Nullable Session
  ======================================== */

  const session: AuthSession =
    restoredSession;

  /* ========================================
     Prevent Stale Session Restoration
  ======================================== */

  function isCurrentSession(): boolean {
    return (
      isCurrentOperation() &&
      tokenManager.getAccessToken() ===
        session.accessToken &&
      tokenManager.getRefreshToken() ===
        session.refreshToken
    );
  }

  /* ========================================
     Track Refresh Attempt
  ======================================== */

  let refreshAttempted = false;

  /* ========================================
     Initialize Authentication Loading State
  ======================================== */

  store.setLoading(true);

  store.clearError();

  try {
    /* ======================================
       Revalidate Restoration Operation
    ====================================== */

    if (!isCurrentSession()) {
      return;
    }

    /* ======================================
       Refresh Expired or Expiring Tokens
    ====================================== */

    if (
      tokenManager.isAccessTokenExpired() ||
      tokenManager.shouldRefresh()
    ) {
      refreshAttempted = true;

      await tokenRefreshManager.refreshTokens();

      return;
    }

    /* ======================================
       Validate Current User With Backend
    ====================================== */

    const user =
      await authService.getCurrentUser();

    /* ======================================
       Ignore Stale Backend Responses
    ====================================== */

    if (!isCurrentSession()) {
      return;
    }

    /* ======================================
       Check Remaining Token Lifetime
    ====================================== */

    const expiresIn = Math.floor(
      tokenManager.getRemainingTime() / 1000,
    );

    /* ======================================
       Refresh Token If Required
    ====================================== */

    if (
      expiresIn <= 0 ||
      tokenManager.shouldRefresh()
    ) {
      refreshAttempted = true;

      await tokenRefreshManager.refreshTokens();

      return;
    }

    /* ======================================
       Restore Authenticated Zustand State
    ====================================== */

    useAuthStore.getState().setAuthenticated({
      access_token: session.accessToken,

      refresh_token: session.refreshToken,

      token_type: session.tokenType,

      expires_in: expiresIn,

      user,
    });
  } catch (error: unknown) {
    /* ======================================
       Ignore Stale Restoration Operations
    ====================================== */

    if (!isCurrentOperation()) {
      return;
    }

    /* ======================================
       Normalize Original API Error
    ====================================== */

    let normalizedError =
      normalizeApiError(error);

    /* ======================================
       Handle Cancelled Restoration Silently
    ====================================== */

    if (normalizedError.isCancelled) {
      return;
    }

    /* ======================================
       Attempt Recovery After Unauthorized

       Preserve the existing authentication
       recovery policy.

       Only one explicit refresh attempt is
       allowed during session restoration.
    ====================================== */

    if (
      !refreshAttempted &&
      isUnauthorizedError(normalizedError) &&
      isCurrentSession()
    ) {
      refreshAttempted = true;

      try {
        await tokenRefreshManager.refreshTokens();

        return;
      } catch (refreshError: unknown) {
        normalizedError =
          normalizeApiError(refreshError);
      }
    }

    /* ======================================
       Ignore Stale Restoration Failures
    ====================================== */

    if (!isCurrentOperation()) {
      return;
    }

    /* ======================================
       Ignore Cancelled Refresh Operations
    ====================================== */

    if (normalizedError.isCancelled) {
      return;
    }

    /* ======================================
       Resolve Safe Session Error Message
    ====================================== */

    const message =
      getSessionErrorMessage(normalizedError);

    /* ======================================
       Stop Token Refresh Lifecycle
    ====================================== */

    tokenRefreshManager.stop();

    /* ======================================
       Revalidate Authentication Generation
    ====================================== */

    if (!isCurrentOperation()) {
      return;
    }

    /* ======================================
       Clear Failed Authentication Session
    ====================================== */

    useAuthStore.getState().clearAuth();

    /* ======================================
       Store Safe Session Error Message
    ====================================== */

    if (
      !isLogoutInProgress() &&
      getAuthGeneration() === generation + 1 &&
      useAuthStore.getState().status ===
        "unauthenticated"
    ) {
      useAuthStore.getState().setError(
        message || null,
      );
    }
  } finally {
    /* ======================================
       Complete Authentication Initialization

       Never clear authentication belonging
       to another operation or active logout.
    ====================================== */

    if (isCurrentOperation()) {
      tokenRefreshManager.stop();

      if (isCurrentOperation()) {
        useAuthStore.getState().clearAuth();
      }
    }
  }
}

/* ==========================================
   Initialize Authentication
========================================== */

export function initializeAuthentication():
  Promise<void> {
  /* ========================================
     Reuse Pending Initialization
  ======================================== */

  if (initializationTask) {
    return initializationTask;
  }

  /* ========================================
     Prevent Duplicate Initialization
  ======================================== */

  if (initialized) {
    return Promise.resolve();
  }

  /* ========================================
     Create Authentication Initialization Task
  ======================================== */

  const task = Promise.resolve()
    .then(async () => {
      /* ====================================
         Initialize Authentication Integration
      ==================================== */

      initializeAuthIntegration();

      /* ====================================
         Restore Existing Authentication
      ==================================== */

      await restoreAuthenticationSession();

      /* ====================================
         Mark Initialization As Completed
      ==================================== */

      initialized = true;
    })
    .finally(() => {
      /* ====================================
         Clear Completed Initialization Task
      ==================================== */

      if (initializationTask === task) {
        initializationTask = null;
      }
    });

  initializationTask = task;

  return task;
}

/* ==========================================
   Authentication Initialization Status
========================================== */

export function isAuthenticationInitialized():
  boolean {
  return initialized;
}

/* ==========================================
   Default Export
========================================== */

export default initializeAuthentication;