
import type { ReactNode } from "react";

import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

import {
  GraduationCap,
  LoaderCircle,
} from "lucide-react";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
} from "../stores/authStore";

import {
  APP_ROUTES,
  isNavigationRole,
} from "../config/navigation";

import { env } from "../config/env";

/* ==========================================
   Protected Route Properties
========================================== */

interface ProtectedRouteProps {
  children?: ReactNode;
}

/* ==========================================
   Authentication Loading Screen
========================================== */

export function AuthenticationLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="
        flex min-h-dvh w-full flex-col
        items-center justify-center
        gap-4 bg-background
        px-4 text-center
      "
    >
      {/* Platform Branding */}

      <div
        className="
          flex size-16
          items-center justify-center
          rounded-2xl bg-primary
          text-primary-foreground
          shadow-soft
        "
      >
        <GraduationCap
          aria-hidden="true"
          className="size-9"
          strokeWidth={1.8}
        />
      </div>

      <p
        className="
          text-lg font-semibold
          tracking-tight text-foreground
        "
      >
        {env.APP_NAME}
      </p>

      {/* Loading Indicator */}

      <LoaderCircle
        aria-hidden="true"
        className="
          size-7 animate-spin
          text-primary
          motion-reduce:animate-none
        "
      />

      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">
          Checking your session
        </p>

        <p className="text-xs text-muted-foreground">
          Please wait while we verify
          your account.
        </p>
      </div>
    </div>
  );
}

/* ==========================================
   Protected Route Component
========================================== */

export function ProtectedRoute({
  children,
}: ProtectedRouteProps) {
  const location = useLocation();

  /* ==========================================
     Authentication Store
  ========================================== */

  const user =
    useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  /* ==========================================
     Authentication Initialization
  ========================================== */

  /*
   * Wait until the existing authentication
   * initialization process has completed.
   *
   * This prevents premature redirects
   * while restoring an existing session.
   */

  if (authStatus === "initializing") {
    return <AuthenticationLoader />;
  }

  /* ==========================================
     Unauthenticated User
  ========================================== */

  /*
   * Redirect unauthenticated users
   * to the login page.
   *
   * Preserve the requested pathname
   * for future safe redirect handling.
   *
   * Query parameters and URL fragments
   * are intentionally excluded.
   */

  if (authStatus !== "authenticated") {
    return (
      <Navigate
        to={APP_ROUTES.LOGIN}
        replace
        state={{
          from: {
            pathname: location.pathname,
          },
        }}
      />
    );
  }

  /* ==========================================
     Validate Authenticated Account
  ========================================== */

  if (
    !user ||
    !user.is_active ||
    !isNavigationRole(user.role)
  ) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  /* ==========================================
     Authorized Content
  ========================================== */

  /*
   * Support both nested React Router
   * routes and direct component wrapping.
   *
   * Role-specific authorization is handled
   * separately by RoleRoute.
   */

  return children === undefined
    ? <Outlet />
    : <>{children}</>;
}

/* ==========================================
   Default Export
========================================== */

export default ProtectedRoute;