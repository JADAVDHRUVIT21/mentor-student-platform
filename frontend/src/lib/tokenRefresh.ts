
import { CanceledError } from "axios";

import authService from "../api/auth";
import tokenManager from "./tokenManager";

import useAuthStore, {
  isLogoutInProgress,
} from "../stores/authStore";

import {
  normalizeApiError,
} from "../utils/apiError";

import {
  API_ERROR_TYPES,
  HTTP_STATUS,
} from "../types/api";

import type {
  NormalizedApiError,
} from "../types/api";

import type {
  AuthSession,
} from "../types/auth";

/* ==========================================
   Token Refresh Configuration
========================================== */

const REFRESH_BUFFER_MS = 60_000;

const MIN_REFRESH_DELAY_MS = 1_000;

const REFRESH_RETRY_DELAY_MS = 10_000;

const RATE_LIMIT_RETRY_DELAY_MS = 30_000;

const MAX_TIMER_DELAY_MS = 2_147_483_647;

/* ==========================================
   Token Refresh Manager
========================================== */

class TokenRefreshManager {
  private refreshTask: Promise<AuthSession> | null =
    null;

  private refreshTimer: ReturnType<
    typeof setTimeout
  > | null = null;

  private generation = 0;

  private running = false;

  private pausedForLogout = false;

  private retryNotBefore = 0;

  private lastRefreshError: unknown = null;

  /* ========================================
     Clear Scheduled Refresh
  ======================================== */

  private clearTimer(): void {
    if (this.refreshTimer !== null) {
      clearTimeout(this.refreshTimer);

      this.refreshTimer = null;
    }
  }

  /* ========================================
     Reset Retry State
  ======================================== */

  private resetRetryState(): void {
    this.retryNotBefore = 0;

    this.lastRefreshError = null;
  }

  /* ========================================
     Create Cancellation Error
  ======================================== */

  private createCancellationError() {
    return new CanceledError(
      "Authentication refresh was cancelled.",
    );
  }

  /* ========================================
     Check Logout Status
  ======================================== */

  private isLogoutActive(): boolean {
    return (
      this.pausedForLogout ||
      isLogoutInProgress()
    );
  }

  /* ========================================
     Check Invalid Session Error
  ======================================== */

  private isInvalidSessionError(
    error: NormalizedApiError,
  ): boolean {
    return (
      error.status === HTTP_STATUS.BAD_REQUEST ||
      error.status === HTTP_STATUS.UNAUTHORIZED ||
      error.status === HTTP_STATUS.FORBIDDEN ||
      error.status === HTTP_STATUS.UNPROCESSABLE_ENTITY
    );
  }

  /* ========================================
     Resolve Safe Refresh Error Message
  ======================================== */

  private getRefreshErrorMessage(
    error: NormalizedApiError,
  ): string {
    switch (error.type) {
      case API_ERROR_TYPES.NETWORK:
        return error.message;

      case API_ERROR_TYPES.TIMEOUT:
        return (
          "Authentication refresh timed out. " +
          "Please try again."
        );

      case API_ERROR_TYPES.RATE_LIMIT:
        return (
          "Too many authentication requests. " +
          "Please try again later."
        );

      case API_ERROR_TYPES.SERVER:
        return (
          "The authentication service is " +
          "temporarily unavailable."
        );

      case API_ERROR_TYPES.UNAUTHORIZED:
      case API_ERROR_TYPES.FORBIDDEN:
        return (
          "Your session has expired. " +
          "Please sign in again."
        );

      default:
        return (
          "Unable to refresh your authentication session. " +
          "Please sign in again."
        );
    }
  }

  /* ========================================
     Resolve Refresh Retry Delay

     Respect Retry-After when supplied.

     Never shorten a server-provided delay.
  ======================================== */

  private getRefreshRetryDelay(
    error: NormalizedApiError,
  ): number | null {
    /*
     * Refresh tokens can rotate after use.
     * A network failure or timeout does not
     * prove that the server rejected the
     * original refresh request.
     *
     * Do not automatically replay ambiguous
     * refresh failures.
     */

    if (
      error.status !== HTTP_STATUS.TOO_MANY_REQUESTS
    ) {
      return null;
    }

    if (error.retryAfter !== null) {
      const delay = error.retryAfter * 1000;

      if (
        !Number.isSafeInteger(delay) ||
        delay < 0 ||
        delay > Number.MAX_SAFE_INTEGER - Date.now()
      ) {
        return null;
      }

      return Math.max(
        MIN_REFRESH_DELAY_MS,
        delay,
      );
    }

    return Math.max(
      REFRESH_RETRY_DELAY_MS,
      RATE_LIMIT_RETRY_DELAY_MS,
    );
  }

  /* ========================================
     Check Current Refresh Operation
  ======================================== */

  private isCurrentOperation(
    generation: number,
    refreshToken: string,
  ): boolean {
    return (
      generation === this.generation &&
      tokenManager.getRefreshToken() ===
        refreshToken
    );
  }

  /* ========================================
     Schedule Automatic Refresh
  ======================================== */

  private scheduleRefresh(
    retryDelay?: number,
  ): void {
    this.clearTimer();

    if (
      !this.running ||
      this.isLogoutActive() ||
      !tokenManager.hasSession()
    ) {
      return;
    }

    const remainingTime =
      tokenManager.getRemainingTime();

    const cooldownRemaining = Math.max(
      0,
      this.retryNotBefore - Date.now(),
    );

    const delay = Math.max(
      MIN_REFRESH_DELAY_MS,

      cooldownRemaining,

      retryDelay ??
        Math.max(
          MIN_REFRESH_DELAY_MS,
          remainingTime - REFRESH_BUFFER_MS,
        ),
    );

    const safeDelay = Math.min(
      delay,
      MAX_TIMER_DELAY_MS,
    );

    const scheduledGeneration =
      this.generation;

    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;

      if (
        !this.running ||
        this.isLogoutActive() ||
        scheduledGeneration !== this.generation
      ) {
        return;
      }

      /* ====================================
         Respect Remaining Retry Cooldown
      ==================================== */

      const remainingCooldown =
        this.retryNotBefore - Date.now();

      if (remainingCooldown > 0) {
        this.scheduleRefresh(
          remainingCooldown,
        );

        return;
      }

      /* ====================================
         Execute Scheduled Token Refresh
      ==================================== */

      void this.ensureValidAccessToken().catch(
        () => {
          // Refresh errors are handled below.
          // Never log raw authentication errors.
        },
      );
    }, safeDelay);
  }

  /* ========================================
     Perform Token Refresh
  ======================================== */

  private async performRefresh(
    generation: number,
    refreshToken: string,
  ): Promise<AuthSession> {
    if (
      this.isLogoutActive() ||
      !this.isCurrentOperation(
        generation,
        refreshToken,
      )
    ) {
      throw this.createCancellationError();
    }

    useAuthStore
      .getState()
      .setRefreshing(true);

    try {
      const response =
        await authService.refresh(refreshToken);

      /* ====================================
         Prevent Stale Refresh Responses
      ==================================== */

      if (
        !this.isCurrentOperation(
          generation,
          refreshToken,
        )
      ) {
        throw this.createCancellationError();
      }

      /* ====================================
         Validate Authenticated User
      ==================================== */

      const currentUser =
        useAuthStore.getState().user;

      if (
        currentUser &&
        response.user?.id !== currentUser.id
      ) {
        if (!this.isLogoutActive()) {
          this.stop();

          useAuthStore.getState().clearAuth();

          useAuthStore.getState().setError(
            "Authentication user mismatch.",
          );
        }

        throw new Error(
          "Authentication user mismatch.",
        );
      }

      /* ====================================
         Handle Refresh During Logout

         Preserve rotated tokens for backend
         logout without restoring user state.
      ==================================== */

      if (this.isLogoutActive()) {
        tokenManager.setTokens(response);

        throw this.createCancellationError();
      }

      /* ====================================
         Save Rotated Authentication Tokens
      ==================================== */

      this.resetRetryState();

      try {
        useAuthStore
          .getState()
          .setAuthenticated(response);
      } catch {
        this.stop();

        useAuthStore.getState().clearAuth();

        useAuthStore.getState().setError(
          "Invalid authentication refresh response. Please sign in again.",
        );

        throw new Error(
          "Invalid authentication refresh response.",
        );
      }

      const session =
        tokenManager.getSession();

      if (!session) {
        this.stop();

        useAuthStore.getState().clearAuth();

        useAuthStore.getState().setError(
          "Unable to restore authentication session.",
        );

        throw new Error(
          "Unable to restore authentication session.",
        );
      }

      /* ====================================
         Schedule Next Automatic Refresh
      ==================================== */

      this.scheduleRefresh();

      return session;
    } catch (error: unknown) {
      /* ====================================
         Preserve Tokens During Logout
      ==================================== */

      if (this.isLogoutActive()) {
        throw error;
      }

      /* ====================================
         Ignore Stale Refresh Failures
      ==================================== */

      if (
        !this.isCurrentOperation(
          generation,
          refreshToken,
        )
      ) {
        throw this.createCancellationError();
      }

      /* ====================================
         Normalize API Error
      ==================================== */

      const normalizedError =
        normalizeApiError(error);

      /* ====================================
         Handle Cancelled Refresh

         A cancelled request may already
         have reached the backend.
      ==================================== */

      if (normalizedError.isCancelled) {
        this.stop();

        useAuthStore.getState().clearAuth();

        throw error;
      }

      /* ====================================
         Handle Invalid Authentication Session
      ==================================== */

      if (
        this.isInvalidSessionError(
          normalizedError,
        )
      ) {
        this.stop();

        useAuthStore.getState().clearAuth();

        useAuthStore.getState().setError(
          "Your session has expired. Please sign in again.",
        );

        throw error;
      }

      /* ====================================
         Resolve Safe Error Message
      ==================================== */

      const message =
        this.getRefreshErrorMessage(
          normalizedError,
        );

      /* ====================================
         Resolve Safe Retry Delay
      ==================================== */

      const retryDelay =
        this.getRefreshRetryDelay(
          normalizedError,
        );

      /* ====================================
         Handle Rate-Limited Refresh
      ==================================== */

      if (retryDelay !== null) {
        this.retryNotBefore =
          Date.now() + retryDelay;

        this.lastRefreshError = error;

        useAuthStore.getState().setError(
          message,
        );

        this.scheduleRefresh(
          retryDelay,
        );

        throw error;
      }

      /* ====================================
         Handle Ambiguous or Permanent Failure

         Avoid replaying potentially consumed
         refresh tokens.
      ==================================== */

      this.stop();

      useAuthStore.getState().clearAuth();

      useAuthStore.getState().setError(
        message,
      );

      throw error;
    } finally {
      /* ====================================
         Clear Current Refresh Loading State
      ==================================== */

      if (generation === this.generation) {
        useAuthStore
          .getState()
          .setRefreshing(false);
      }
    }
  }

  /* ========================================
     Refresh Authentication Tokens
  ======================================== */

  refreshTokens(): Promise<AuthSession> {
    /* ======================================
       Prevent Refresh During Logout
    ====================================== */

    if (this.isLogoutActive()) {
      return Promise.reject(
        this.createCancellationError(),
      );
    }

    /* ======================================
       Reuse Existing Refresh Request
    ====================================== */

    if (this.refreshTask) {
      return this.refreshTask;
    }

    /* ======================================
       Respect Active Retry Cooldown
    ====================================== */

    if (
      this.retryNotBefore > Date.now()
    ) {
      return Promise.reject(
        this.lastRefreshError ??
          new Error(
            "Authentication refresh is temporarily rate limited.",
          ),
      );
    }

    /* ======================================
       Validate Refresh Token
    ====================================== */

    const refreshToken =
      tokenManager.getRefreshToken();

    if (!refreshToken) {
      return Promise.reject(
        new Error(
          "No refresh token available.",
        ),
      );
    }

    this.clearTimer();

    const generation = this.generation;

    /* ======================================
       Create Shared Refresh Task
    ====================================== */

    const task = Promise.resolve()
      .then(() =>
        this.performRefresh(
          generation,
          refreshToken,
        ),
      )
      .finally(() => {
        if (this.refreshTask === task) {
          this.refreshTask = null;
        }
      });

    this.refreshTask = task;

    return task;
  }

  /* ========================================
     Ensure Valid Access Token
  ======================================== */

  async ensureValidAccessToken():
    Promise<string> {
    if (this.isLogoutActive()) {
      throw this.createCancellationError();
    }

    const generation = this.generation;

    /* ======================================
       Wait For Existing Refresh
    ====================================== */

    if (this.refreshTask) {
      const session = await this.refreshTask;

      if (
        this.isLogoutActive() ||
        generation !== this.generation ||
        tokenManager.getAccessToken() !==
          session.accessToken
      ) {
        throw this.createCancellationError();
      }

      return session.accessToken;
    }

    /* ======================================
       Validate Authentication Session
    ====================================== */

    if (!tokenManager.hasSession()) {
      throw new Error(
        "Authentication session is unavailable.",
      );
    }

    /* ======================================
       Respect Refresh Cooldown

       An unexpired access token may still
       be used while refresh is rate limited.
    ====================================== */

    if (
      this.retryNotBefore > Date.now() &&
      !tokenManager.isAccessTokenExpired()
    ) {
      const accessToken =
        tokenManager.getAccessToken();

      if (accessToken) {
        this.scheduleRefresh(
          this.retryNotBefore - Date.now(),
        );

        return accessToken;
      }
    }

    /* ======================================
       Refresh Expired or Expiring Token
    ====================================== */

    if (
      tokenManager.isAccessTokenExpired() ||
      tokenManager.shouldRefresh()
    ) {
      const session =
        await this.refreshTokens();

      if (
        this.isLogoutActive() ||
        generation !== this.generation ||
        tokenManager.getAccessToken() !==
          session.accessToken
      ) {
        throw this.createCancellationError();
      }

      return session.accessToken;
    }

    /* ======================================
       Retrieve Current Access Token
    ====================================== */

    const accessToken =
      tokenManager.getAccessToken();

    if (!accessToken) {
      throw new Error(
        "Access token is unavailable.",
      );
    }

    this.scheduleRefresh();

    return accessToken;
  }

  /* ========================================
     Prepare Token Refresh For Logout
  ======================================== */

  async prepareForLogout(): Promise<void> {
    this.pausedForLogout = true;

    this.running = false;

    this.clearTimer();

    /* ======================================
       Wait For Existing Refresh Request
    ====================================== */

    const pendingRefresh = this.refreshTask;

    if (pendingRefresh) {
      try {
        await pendingRefresh;
      } catch {
        // Logout must continue even when
        // the refresh request fails.
      }
    }

    /* ======================================
       Invalidate Previous Refresh Operations
    ====================================== */

    this.generation += 1;

    this.refreshTask = null;

    this.resetRetryState();

    useAuthStore
      .getState()
      .setRefreshing(false);
  }

  /* ========================================
     Start Automatic Refresh
  ======================================== */

  start(): void {
    if (isLogoutInProgress()) {
      return;
    }

    this.pausedForLogout = false;

    this.running = true;

    this.scheduleRefresh();
  }

  /* ========================================
     Stop Automatic Refresh
  ======================================== */

  stop(): void {
    this.running = false;

    this.pausedForLogout = false;

    this.generation += 1;

    this.clearTimer();

    this.refreshTask = null;

    this.resetRetryState();

    useAuthStore
      .getState()
      .setRefreshing(false);
  }

  /* ========================================
     Refresh Status
  ======================================== */

  isRefreshing(): boolean {
    return this.refreshTask !== null;
  }

  isRunning(): boolean {
    return this.running;
  }

  isPausedForLogout(): boolean {
    return this.pausedForLogout;
  }
}

/* ==========================================
   Token Refresh Singleton
========================================== */

export const tokenRefreshManager =
  new TokenRefreshManager();

/* ==========================================
   Default Export
========================================== */

export default tokenRefreshManager;