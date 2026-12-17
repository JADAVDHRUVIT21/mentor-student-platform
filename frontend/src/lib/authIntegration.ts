
import {
  setAccessTokenProvider,
  setUnauthorizedHandler,
  setAuthLifecycleProviders,
  resetAuthLifecycleProviders,
} from "../api/client";

import tokenManager from "./tokenManager";
import tokenRefreshManager from "./tokenRefresh";

import useAuthStore, {
  isLogoutInProgress,
  setLogoutPreparation,
  getAuthGeneration,
} from "../stores/authStore";

/* ==========================================
   Authentication Integration State
========================================== */

let initialized = false;

let unsubscribe: (() => void) | null = null;

/* ==========================================
   Initialize Authentication Integration
========================================== */

export function initializeAuthIntegration(): void {
  if (initialized) {
    return;
  }

  initialized = true;

  /* ========================================
     Configure Axios Access Token Provider
  ======================================== */

  setAccessTokenProvider(() => {
    return tokenManager.getAccessToken();
  });

  /* ========================================
     Configure Authentication Lifecycle
  ======================================== */

  setAuthLifecycleProviders(
    getAuthGeneration,
    isLogoutInProgress,
  );

  /* ========================================
     Configure Secure Logout Preparation
  ======================================== */

  setLogoutPreparation(async () => {
    await tokenRefreshManager.prepareForLogout();
  });

  /* ========================================
     Configure Unauthorized Request Handler
  ======================================== */

  setUnauthorizedHandler(async (error) => {
    const state = useAuthStore.getState();

    /* ======================================
       Prevent Refresh During Logout
    ====================================== */

    if (
      !initialized ||
      isLogoutInProgress() ||
      tokenRefreshManager.isPausedForLogout()
    ) {
      return;
    }

    /* ======================================
       Validate Authentication State
    ====================================== */

    if (
      !tokenManager.hasSession() ||
      state.status !== "authenticated"
    ) {
      return;
    }

    /* ======================================
       Capture Authentication Generation
    ====================================== */

    const generation = getAuthGeneration();

    /* ======================================
       Validate Failed Request Token
    ====================================== */

    const currentToken =
      tokenManager.getAccessToken();

    const requestToken =
      error.config?.headers?.get(
        "Authorization",
      );

    if (
      !currentToken ||
      requestToken !== `Bearer ${currentToken}`
    ) {
      return;
    }

    /* ======================================
       Refresh Authentication Tokens
    ====================================== */

    try {
      await tokenRefreshManager.refreshTokens();

      if (
        !initialized ||
        isLogoutInProgress() ||
        generation !== getAuthGeneration()
      ) {
        return;
      }
    } catch {
      // The refresh manager handles invalid
      // sessions and temporary network errors.
      // Preserve the original API error.
    }
  });

  /* ========================================
     Synchronize Authentication Lifecycle
  ======================================== */

  unsubscribe = useAuthStore.subscribe(
    (state, previousState) => {
      /* ====================================
         Protect Active Logout Coordination
      ==================================== */

      if (
        !initialized ||
        isLogoutInProgress()
      ) {
        return;
      }

      /* ====================================
         Stop Refresh After Session Cleanup
      ==================================== */

      if (
        state.status === "unauthenticated"
      ) {
        if (
          tokenRefreshManager.isRunning() ||
          tokenRefreshManager.isRefreshing() ||
          tokenRefreshManager.isPausedForLogout()
        ) {
          tokenRefreshManager.stop();
        }

        return;
      }

      /* ====================================
         Detect Authentication Session Changes
      ==================================== */

      const sessionChanged =
        state.session?.accessToken !==
          previousState.session?.accessToken ||
        state.session?.refreshToken !==
          previousState.session?.refreshToken;

      const statusChanged =
        state.status !== previousState.status;

      /* ====================================
         Start Refresh After Authentication
      ==================================== */

      if (
        state.status === "authenticated" &&
        state.session &&
        (sessionChanged || statusChanged)
      ) {
        tokenRefreshManager.start();
      }
    },
  );

  /* ========================================
     Handle Existing Authenticated Session
  ======================================== */

  const state = useAuthStore.getState();

  if (
    !isLogoutInProgress() &&
    state.status === "authenticated" &&
    tokenManager.hasSession()
  ) {
    tokenRefreshManager.start();
  }
}

/* ==========================================
   Ensure Valid Authentication Token
========================================== */

export async function getValidAccessToken():
  Promise<string> {
  if (!initialized) {
    throw new Error(
      "Authentication integration is not initialized.",
    );
  }

  /* ========================================
     Prevent Token Access During Logout
  ======================================== */

  if (
    isLogoutInProgress() ||
    tokenRefreshManager.isPausedForLogout()
  ) {
    throw new Error(
      "Authentication is unavailable during logout.",
    );
  }

  /* ========================================
     Validate Authentication State
  ======================================== */

  if (
    !useAuthStore.getState().isAuthenticated()
  ) {
    throw new Error(
      "Authentication is required.",
    );
  }

  /* ========================================
     Capture Authentication Generation
  ======================================== */

  const generation = getAuthGeneration();

  /* ========================================
     Retrieve Valid Access Token
  ======================================== */

  const accessToken =
    await tokenRefreshManager
      .ensureValidAccessToken();

  /* ========================================
     Revalidate Authentication After Await
  ======================================== */

  if (
    !initialized ||
    isLogoutInProgress() ||
    tokenRefreshManager.isPausedForLogout() ||
    generation !== getAuthGeneration() ||
    !useAuthStore.getState().isAuthenticated() ||
    tokenManager.getAccessToken() !== accessToken
  ) {
    throw new Error(
      "Authentication session has changed.",
    );
  }

  return accessToken;
}

/* ==========================================
   Authentication Integration Cleanup
========================================== */

export function disposeAuthIntegration(): void {
  if (!initialized) {
    return;
  }

  /* ========================================
     Prevent Cleanup During Active Logout
  ======================================== */

  if (isLogoutInProgress()) {
    return;
  }

  initialized = false;

  /* ========================================
     Remove Authentication Subscription
  ======================================== */

  if (unsubscribe) {
    unsubscribe();

    unsubscribe = null;
  }

  /* ========================================
     Stop Automatic Token Refresh
  ======================================== */

  tokenRefreshManager.stop();

  /* ========================================
     Reset Logout Preparation Handler
  ======================================== */

  setLogoutPreparation(
    async () => undefined,
  );

  /* ========================================
     Reset Authentication Lifecycle Providers
  ======================================== */

  resetAuthLifecycleProviders();

  /* ========================================
     Reset Axios Authentication Integration
  ======================================== */

  setAccessTokenProvider(() => null);

  setUnauthorizedHandler(
    () => undefined,
  );
}

/* ==========================================
   Integration Status
========================================== */

export function isAuthIntegrationInitialized():
  boolean {
  return initialized;
}