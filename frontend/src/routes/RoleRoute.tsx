
import type { ReactNode } from "react";

import {
  Navigate,
  Outlet,
} from "react-router-dom";

import {
  useAuthStore,
  selectUser,
} from "../stores/authStore";

import {
  APP_ROUTES,
  isNavigationRole,
} from "../config/navigation";

import type {
  NavigationRole,
} from "../config/navigation";

import ProtectedRoute from "./ProtectedRoute";

/* ==========================================
   Role Route Properties
========================================== */

interface RoleRouteProps {
  allowedRoles: readonly NavigationRole[];
  children?: ReactNode;
}

/* ==========================================
   Role Authorization Properties
========================================== */

interface RoleAuthorizationProps {
  allowedRoles: readonly NavigationRole[];
  children?: ReactNode;
}

/* ==========================================
   Role Authorization Component
========================================== */

/*
 * Validates the authenticated user's role
 * before rendering restricted content.
 *
 * Authentication is handled separately
 * by ProtectedRoute.
 */

function RoleAuthorization({
  allowedRoles,
  children,
}: RoleAuthorizationProps) {
  /* ==========================================
     Authenticated User
  ========================================== */

  const user =
    useAuthStore(selectUser);

  /* ==========================================
     Account Validation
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
     Role Authorization
  ========================================== */

  /*
   * Deny access when the authenticated
   * user's role is not explicitly allowed.
   *
   * An empty allowedRoles array denies
   * access to every role.
   */

  const hasAllowedRole =
    allowedRoles.includes(user.role);

  if (!hasAllowedRole) {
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

  return children === undefined
    ? <Outlet />
    : <>{children}</>;
}

/* ==========================================
   Role-Based Route Component
========================================== */

/*
 * Combines authentication protection
 * with role-based authorization.
 *
 * Supports:
 *
 * - Mentor-only routes
 * - Student-only routes
 * - Shared authenticated routes
 * - Nested React Router routes
 * - Direct component wrapping
 */

export function RoleRoute({
  allowedRoles,
  children,
}: RoleRouteProps) {
  return (
    <ProtectedRoute>
      <RoleAuthorization
        allowedRoles={allowedRoles}
      >
        {children}
      </RoleAuthorization>
    </ProtectedRoute>
  );
}

/* ==========================================
   Default Export
========================================== */

export default RoleRoute;