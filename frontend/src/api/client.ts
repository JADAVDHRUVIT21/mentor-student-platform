import axios, {
  AxiosHeaders,
  type AxiosError,
  type InternalAxiosRequestConfig,
} from "axios";

import { env } from "../config/env";

/* ==========================================
   Authentication Integration Types
========================================== */

type AccessTokenProvider = () => string | null;

type UnauthorizedHandler = (
  error: AxiosError,
) => void | Promise<void>;

type AuthGenerationProvider = () => number;

type LogoutStatusProvider = () => boolean;

/* ==========================================
   Extended API Request Configuration
========================================== */

interface AuthRequestConfig
  extends InternalAxiosRequestConfig {
  _authRetry?: boolean;

  _authGeneration?: number;

  _managedAuthorization?: boolean;

  _authLifecycleEpoch?: number;
}

/* ==========================================
   Authentication Integration
========================================== */

let accessTokenProvider: AccessTokenProvider =
  () => null;

let unauthorizedHandler: UnauthorizedHandler =
  () => undefined;

let authGenerationProvider: AuthGenerationProvider =
  () => 0;

let logoutStatusProvider: LogoutStatusProvider =
  () => false;

let authLifecycleConfigured = false;

let authLifecycleEpoch = 0;

/* ==========================================
   Access Token Provider
========================================== */

export function setAccessTokenProvider(
  provider: AccessTokenProvider,
): void {
  accessTokenProvider = provider;
}

/* ==========================================
   Unauthorized Request Handler
========================================== */

export function setUnauthorizedHandler(
  handler: UnauthorizedHandler,
): void {
  unauthorizedHandler = handler;
}

/* ==========================================
   Authentication Lifecycle Providers
========================================== */

export function setAuthLifecycleProviders(
  generationProvider: AuthGenerationProvider,
  logoutProvider: LogoutStatusProvider,
): void {
  authGenerationProvider = generationProvider;

  logoutStatusProvider = logoutProvider;

  authLifecycleEpoch += 1;

  authLifecycleConfigured = true;
}

/* ==========================================
   Reset Authentication Lifecycle Providers
========================================== */

export function resetAuthLifecycleProviders():
  void {
  authLifecycleEpoch += 1;

  authLifecycleConfigured = false;

  authGenerationProvider = () => 0;

  logoutStatusProvider = () => false;
}

/* ==========================================
   Centralized Axios Instance
========================================== */

export const apiClient = axios.create({
  baseURL: env.API_BASE_URL,

  timeout: env.API_TIMEOUT,

  headers: {
    Accept: "application/json",
  },

  withCredentials: false,
});

/* ==========================================
   Backend URL Configuration
========================================== */

const trustedApiUrl = new URL(
  env.API_BASE_URL,
);

const trustedApiPath =
  trustedApiUrl.pathname.replace(
    /\/+$/,
    "",
  );

/* ==========================================
   Resolve Request URL
========================================== */

function resolveRequestUrl(
  config: InternalAxiosRequestConfig,
): URL {
  return new URL(
    apiClient.getUri(config),
    `${env.API_BASE_URL}/`,
  );
}

/* ==========================================
   Backend URL Validation
========================================== */

function validateRequestUrl(
  config: InternalAxiosRequestConfig,
): void {
  const requestUrl =
    resolveRequestUrl(config);

  const isTrustedOrigin =
    requestUrl.origin ===
    trustedApiUrl.origin;

  const isTrustedPath =
    requestUrl.pathname === trustedApiPath ||
    requestUrl.pathname.startsWith(
      `${trustedApiPath}/`,
    );

  if (
    !isTrustedOrigin ||
    !isTrustedPath ||
    requestUrl.username ||
    requestUrl.password
  ) {
    throw new Error(
      "API request targets an unauthorized endpoint.",
    );
  }
}

/* ==========================================
   Identify Logout Request
========================================== */

function isLogoutRequest(
  config: InternalAxiosRequestConfig,
): boolean {
  const requestUrl =
    resolveRequestUrl(config);

  const method =
    config.method?.toUpperCase();

  return (
    method === "POST" &&
    requestUrl.origin ===
      trustedApiUrl.origin &&
    requestUrl.pathname ===
      `${trustedApiPath}/auth/logout`
  );
}

/* ==========================================
   Check Safe Retry Method
========================================== */

function isSafeRetryMethod(
  config: InternalAxiosRequestConfig,
): boolean {
  const method =
    config.method?.toUpperCase() ?? "GET";

  return (
    method === "GET" ||
    method === "HEAD"
  );
}

/* ==========================================
   Check Request Cancellation
========================================== */

function isCancelledRequest(
  config: InternalAxiosRequestConfig,
): boolean {
  return (
    config.signal?.aborted === true ||
    Boolean(config.cancelToken?.reason)
  );
}

/* ==========================================
   Check Current Authentication Generation
========================================== */

function isCurrentAuthGeneration(
  config: AuthRequestConfig,
): boolean {
  return (
    authLifecycleConfigured &&
    config._authLifecycleEpoch === authLifecycleEpoch &&
    config._authGeneration !== undefined &&
    config._authGeneration ===
      authGenerationProvider()
  );
}

/* ==========================================
   Request Interceptor
========================================== */

apiClient.interceptors.request.use(
  (
    config: InternalAxiosRequestConfig,
  ): InternalAxiosRequestConfig => {
    const requestConfig =
      config as AuthRequestConfig;

    /* ======================================
       Validate Trusted Backend URL
    ====================================== */

    validateRequestUrl(requestConfig);

    /* ======================================
       Check Request Cancellation
    ====================================== */

    if (isCancelledRequest(requestConfig)) {
      throw new axios.CanceledError(
        "API request was cancelled.",
      );
    }

    /* ======================================
       Protect Requests During Logout
    ====================================== */

    if (
      logoutStatusProvider() &&
      !isLogoutRequest(requestConfig)
    ) {
      throw new axios.CanceledError(
        "API requests are unavailable during logout.",
      );
    }

    /* ======================================
       Prevent Cross-Session Request Retry
    ====================================== */

    if (
      requestConfig._authRetry &&
      !isCurrentAuthGeneration(
        requestConfig,
      )
    ) {
      throw new axios.CanceledError(
        "Authentication session has changed.",
      );
    }

    /* ======================================
       Capture Authentication Generation
    ====================================== */

    if (!requestConfig._authRetry) {
      requestConfig._authGeneration =
        authGenerationProvider();

      requestConfig._authLifecycleEpoch = authLifecycleEpoch;
    }

    /* ======================================
       Configure Authorization Header
    ====================================== */

    const headers = AxiosHeaders.from(
      requestConfig.headers,
    );

    const accessToken =
      accessTokenProvider();

    /* ======================================
       Attach Latest Token For Retried Request
    ====================================== */

    if (requestConfig._authRetry) {
      if (
        !accessToken ||
        !requestConfig._managedAuthorization
      ) {
        throw new axios.CanceledError(
          "Authentication session is unavailable.",
        );
      }

      headers.set(
        "Authorization",
        `Bearer ${accessToken}`,
      );
    } else {
      /* ====================================
         Attach Managed Authorization
      ==================================== */

      requestConfig._managedAuthorization =
        false;

      if (
        accessToken &&
        !headers.has("Authorization")
      ) {
        headers.set(
          "Authorization",
          `Bearer ${accessToken}`,
        );

        requestConfig._managedAuthorization =
          true;
      }
    }

    requestConfig.headers = headers;

    return requestConfig;
  },

  (error: unknown) =>
    Promise.reject(error),
);

/* ==========================================
   Unauthorized Request Coordination
========================================== */

interface UnauthorizedOperation {
  generation: number;

  epoch: number;

  accessToken: string;

  task: Promise<void>;
}

let unauthorizedOperation:
  UnauthorizedOperation | null = null;

/* ==========================================
   Handle Unauthorized Request
========================================== */

async function handleUnauthorized(
  error: AxiosError,
  generation: number,
  accessToken: string,
): Promise<void> {
  const epoch = authLifecycleEpoch;

  /* ========================================
     Reuse Matching Refresh Operation
  ======================================== */

  if (
    unauthorizedOperation &&
    unauthorizedOperation.epoch === epoch &&
    unauthorizedOperation.generation ===
      generation &&
    unauthorizedOperation.accessToken ===
      accessToken
  ) {
    await unauthorizedOperation.task;

    return;
  }

  /* ========================================
     Create Unauthorized Operation
  ======================================== */

  const operation: UnauthorizedOperation = {
    generation,

    epoch,

    accessToken,

    task: Promise.resolve(),
  };

  operation.task = Promise.resolve()
    .then(async () => {
      /* ====================================
         Revalidate Before Refresh
      ==================================== */

      if (
        !authLifecycleConfigured ||
        epoch !== authLifecycleEpoch ||
        logoutStatusProvider() ||
        authGenerationProvider() !==
          generation ||
        accessTokenProvider() !==
          accessToken
      ) {
        return;
      }

      await unauthorizedHandler(error);
    })
    .catch(() => {
      // Preserve the original API error.
      // Refresh failures are handled by the
      // authentication refresh manager.
    })
    .finally(() => {
      if (
        unauthorizedOperation === operation
      ) {
        unauthorizedOperation = null;
      }
    });

  unauthorizedOperation = operation;

  await operation.task;
}

/* ==========================================
   Response Interceptor
========================================== */

function isStaleResponse(config: AuthRequestConfig): boolean {
  if (config._authLifecycleEpoch === undefined) {
    return false;
  }

  if (config._authLifecycleEpoch !== authLifecycleEpoch ||
      config._authGeneration !== authGenerationProvider()) {
    return true;
  }

  return logoutStatusProvider() && !isLogoutRequest(config);
}

function staleResponseError() {
  return new axios.CanceledError(
    "Authentication session has changed.",
  );
}

apiClient.interceptors.response.use(
  (response) => {
    const config = response.config as AuthRequestConfig;

    if (isStaleResponse(config)) {
      throw staleResponseError();
    }

    return response;
  },

  async (error: unknown) => {
    /* ======================================
       Validate Axios Error
    ====================================== */

    if (!axios.isAxiosError(error)) {
      return Promise.reject(error);
    }

    const status =
      error.response?.status;

    const requestConfig =
      error.config as
        | AuthRequestConfig
        | undefined;

    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }

    if (requestConfig && isStaleResponse(requestConfig)) {
      return Promise.reject(staleResponseError());
    }

    /* ======================================
       Check Unauthorized Response
    ====================================== */

    if (
      status !== 401 ||
      !requestConfig
    ) {
      return Promise.reject(error);
    }

    /* ======================================
       Prevent Infinite Retry Loops
    ====================================== */

    if (requestConfig._authRetry) {
      return Promise.reject(error);
    }

    /* ======================================
       Validate Authentication Lifecycle
    ====================================== */

    if (
      !authLifecycleConfigured ||
      logoutStatusProvider() ||
      isLogoutRequest(requestConfig) ||
      !isCurrentAuthGeneration(
        requestConfig,
      ) ||
      !requestConfig._managedAuthorization
    ) {
      return Promise.reject(error);
    }

    /* ======================================
       Check Request Cancellation
    ====================================== */

    if (isCancelledRequest(requestConfig)) {
      return Promise.reject(
        new axios.CanceledError(
          "API request was cancelled.",
        ),
      );
    }

    /* ======================================
       Retrieve Request Authorization
    ====================================== */

    const requestAuthorization =
      requestConfig.headers.get(
        "Authorization",
      );

    if (
      typeof requestAuthorization !==
        "string" ||
      !requestAuthorization.startsWith(
        "Bearer ",
      )
    ) {
      return Promise.reject(error);
    }

    const requestAccessToken =
      requestAuthorization.slice(7);

    const currentAccessToken =
      accessTokenProvider();

    if (
      !requestAccessToken ||
      !currentAccessToken
    ) {
      return Promise.reject(error);
    }

    /* ======================================
       Refresh Only If Token Is Still Current

       If another request has already refreshed
       the token, reuse the latest token.
    ====================================== */

    if (
      requestAccessToken ===
      currentAccessToken
    ) {
      await handleUnauthorized(
        error,
        requestConfig._authGeneration!,
        currentAccessToken,
      );
    }

    /* ======================================
       Revalidate Session After Refresh
    ====================================== */

    if (
      logoutStatusProvider() ||
      !isCurrentAuthGeneration(
        requestConfig,
      )
    ) {
      return Promise.reject(staleResponseError());
    }

    /* ======================================
       Recheck Request Cancellation
    ====================================== */

    if (isCancelledRequest(requestConfig)) {
      return Promise.reject(
        new axios.CanceledError(
          "API request was cancelled.",
        ),
      );
    }

    /* ======================================
       Never Automatically Replay Mutations
    ====================================== */

    if (!isSafeRetryMethod(requestConfig)) {
      return Promise.reject(error);
    }

    /* ======================================
       Validate Refreshed Access Token
    ====================================== */

    const refreshedAccessToken =
      accessTokenProvider();

    if (
      !refreshedAccessToken ||
      refreshedAccessToken ===
        requestAccessToken
    ) {
      return Promise.reject(error);
    }

    /* ======================================
       Mark Request As Retried
    ====================================== */

    requestConfig._authRetry = true;

    /* ======================================
       Replace Previous Authorization
    ====================================== */

    const headers = AxiosHeaders.from(
      requestConfig.headers,
    );

    headers.set(
      "Authorization",
      `Bearer ${refreshedAccessToken}`,
    );

    requestConfig.headers = headers;

    /* ======================================
       Retry Safe Request Exactly Once
    ====================================== */

    return apiClient.request(requestConfig);
  },
);

/* ==========================================
   API Error Utilities
========================================== */

export function isApiError(
  error: unknown,
): error is AxiosError {
  return axios.isAxiosError(error);
}

/* ==========================================
   Retrieve API Error Status
========================================== */

export function getApiErrorStatus(
  error: unknown,
): number | undefined {
  if (!axios.isAxiosError(error)) {
    return undefined;
  }

  return error.response?.status;
}

/* ==========================================
   Check Request Cancellation Error
========================================== */

export function isRequestCancelled(
  error: unknown,
): boolean {
  return axios.isCancel(error);
}

/* ==========================================
   Check Network Error
========================================== */

export function isNetworkError(
  error: unknown,
): boolean {
  return (
    axios.isAxiosError(error) &&
    !error.response &&
    error.code === "ERR_NETWORK"
  );
}

/* ==========================================
   Check Request Timeout Error
========================================== */

export function isTimeoutError(
  error: unknown,
): boolean {
  return (
    axios.isAxiosError(error) &&
    (
      error.code === "ECONNABORTED" ||
      error.code === "ETIMEDOUT"
    )
  );
}

/* ==========================================
   Default Export
========================================== */

export default apiClient;