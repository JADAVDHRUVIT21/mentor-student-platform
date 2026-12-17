
import type {
  AuthSession,
  TokenResponse,
} from "../types/auth";

/* ==========================================
   Token Manager Configuration
========================================== */

const STORAGE_KEY = "mentor_platform_auth_session";

const REFRESH_BUFFER_MS = 60_000;

/* ==========================================
   Token Manager
========================================== */

class TokenManager {
  private session: AuthSession | null = null;

  /* ========================================
     Browser Storage
  ======================================== */

  private getStorage(): Storage | null {
    try {
      if (typeof window === "undefined") {
        return null;
      }

      return window.sessionStorage;
    } catch {
      return null;
    }
  }

  /* ========================================
     Session Validation
  ======================================== */

  private isValidSession(
    value: unknown,
  ): value is AuthSession {
    if (
      typeof value !== "object" ||
      value === null
    ) {
      return false;
    }

    const session = value as Partial<AuthSession>;

    return (
      typeof session.accessToken === "string" &&
      session.accessToken.trim().length > 0 &&

      typeof session.refreshToken === "string" &&
      session.refreshToken.trim().length > 0 &&

      typeof session.tokenType === "string" &&
      session.tokenType.toLowerCase() === "bearer" &&

      typeof session.expiresAt === "number" &&
      Number.isSafeInteger(session.expiresAt) &&
      session.expiresAt > 0
    );
  }

  /* ========================================
     Persist Session
  ======================================== */

  private persistSession(): void {
    try {
      const storage = this.getStorage();

      if (!storage) {
        return;
      }

      if (!this.session) {
        storage.removeItem(STORAGE_KEY);
        return;
      }

      storage.setItem(
        STORAGE_KEY,
        JSON.stringify(this.session),
      );
    } catch {
      // Keep the current session in memory
      // if browser storage is unavailable.
    }
  }

  /* ========================================
     Save Authentication Tokens
  ======================================== */

  setTokens(tokens: TokenResponse): AuthSession {
    if (
      typeof tokens.access_token !== "string" ||
      !tokens.access_token.trim() ||

      typeof tokens.refresh_token !== "string" ||
      !tokens.refresh_token.trim() ||

      typeof tokens.token_type !== "string" ||
      tokens.token_type.toLowerCase() !== "bearer" ||

      !Number.isSafeInteger(tokens.expires_in) ||
      tokens.expires_in <= 0
    ) {
      throw new Error(
        "Invalid authentication token response.",
      );
    }

    const expiresAt =
      Date.now() + tokens.expires_in * 1000;

    if (!Number.isSafeInteger(expiresAt)) {
      throw new Error(
        "Invalid authentication token expiration.",
      );
    }

    const session: AuthSession = {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      tokenType: "bearer",
      expiresAt,
    };

    this.session = session;

    this.persistSession();

    return { ...session };
  }

  /* ========================================
     Restore Existing Session
  ======================================== */

  restoreSession(): AuthSession | null {
    if (this.session) {
      return { ...this.session };
    }

    try {
      const storage = this.getStorage();

      const storedSession =
        storage?.getItem(STORAGE_KEY);

      if (!storedSession) {
        return null;
      }

      const parsed: unknown =
        JSON.parse(storedSession);

      if (!this.isValidSession(parsed)) {
        this.clearSession();
        return null;
      }

      this.session = parsed;

      return { ...parsed };
    } catch {
      this.clearSession();

      return null;
    }
  }

  /* ========================================
     Get Current Session
  ======================================== */

  getSession(): AuthSession | null {
    return this.session
      ? { ...this.session }
      : null;
  }

  /* ========================================
     Get Access Token
  ======================================== */

  getAccessToken(): string | null {
    return this.session?.accessToken ?? null;
  }

  /* ========================================
     Get Refresh Token
  ======================================== */

  getRefreshToken(): string | null {
    return this.session?.refreshToken ?? null;
  }

  /* ========================================
     Get Token Expiration
  ======================================== */

  getExpiresAt(): number | null {
    return this.session?.expiresAt ?? null;
  }

  /* ========================================
     Check Token Expiration
  ======================================== */

  isAccessTokenExpired(): boolean {
    if (!this.session) {
      return true;
    }

    return Date.now() >= this.session.expiresAt;
  }

  /* ========================================
     Get Remaining Token Lifetime
  ======================================== */

  getRemainingTime(): number {
    if (!this.session) {
      return 0;
    }

    return Math.max(
      0,
      this.session.expiresAt - Date.now(),
    );
  }

  /* ========================================
     Check Whether Refresh Is Required
  ======================================== */

  shouldRefresh(): boolean {
    if (!this.session?.refreshToken) {
      return false;
    }

    return (
      this.getRemainingTime() <= REFRESH_BUFFER_MS
    );
  }

  /* ========================================
     Check Session Availability
  ======================================== */

  hasSession(): boolean {
    return this.session !== null;
  }

  /* ========================================
     Check Access Token Availability
  ======================================== */

  hasValidAccessToken(): boolean {
    return (
      Boolean(this.getAccessToken()) &&
      !this.isAccessTokenExpired()
    );
  }

  /* ========================================
     Clear Authentication Session
  ======================================== */

  clearSession(): void {
    this.session = null;

    try {
      this.getStorage()?.removeItem(STORAGE_KEY);
    } catch {
      // In-memory authentication is cleared
      // even when browser storage is unavailable.
    }
  }
}

/* ==========================================
   Singleton Token Manager
========================================== */

export const tokenManager = new TokenManager();

/* ==========================================
   Default Export
========================================== */

export default tokenManager;