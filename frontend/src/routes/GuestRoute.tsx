
import type { ReactNode } from "react";

import {
  Navigate,
  Outlet,
} from "react-router-dom";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
} from "../stores/authStore";

import {
  APP_ROUTES,
  getDashboardPath,
  isNavigationRole,
} from "../config/navigation";

import {
  AuthenticationLoader,
} from "./ProtectedRoute";

/* ==========================================
   Guest Route Properties
========================================== */

interface GuestRouteProps {
  children?: ReactNode;
}

/* ==========================================
   Guest Route Component
========================================== */

/*
 * Restricts authentication pages to
 * unauthenticated users.
 *
 * Authenticated users are redirected
 * to their role-specific dashboard.
 */

export function GuestRoute({
  children,
}: GuestRouteProps) {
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
   * Wait for authentication restoration
   * before rendering guest-only pages.
   *
   * This prevents the login page from
   * briefly appearing for signed-in users.
   */

  if (authStatus === "initializing") {
    return <AuthenticationLoader />;
  }

  /* ==========================================
     Authenticated User
  ========================================== */

  if (authStatus === "authenticated") {
    /* Validate Account */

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

    /* Role-Based Dashboard Redirection */

    return (
      <Navigate
        to={getDashboardPath(user.role)}
        replace
      />
    );
  }

  /* ==========================================
     Guest Content
  ========================================== */

  /*
   * Unauthenticated users can access:
   *
   * - Login
   * - Registration
   * - Forgot password
   * - Reset password
   *
   * Supports nested routes and direct
   * component wrapping.
   */

  return children === undefined
    ? <Outlet />
    : <>{children}</>;
}

/* ==========================================
   Default Export
========================================== */

export default GuestRoute;