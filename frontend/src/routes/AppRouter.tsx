
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  Outlet,
} from "react-router-dom";

import {
  GraduationCap,
  LoaderCircle,
  LayoutDashboard,
} from "lucide-react";

import HomePage from "../pages/HomePage";

import LoginPage from "../pages/auth/LoginPage";

import RegisterPage from "../pages/auth/RegisterPage";

import ForgotPasswordPage from "../pages/auth/ForgotPasswordPage";

import ResetPasswordPage from "../pages/auth/ResetPasswordPage";

import ForbiddenPage from "../pages/errors/ForbiddenPage";

import NotFoundPage from "../pages/errors/NotFoundPage";

import AuthLayout from "../layouts/AuthLayout";

import AppLayout from "../layouts/AppLayout";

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

import type {
  NavigationRole,
} from "../config/navigation";

import { env } from "../config/env";

/* ==========================================
   Authentication Loading Screen
========================================== */

function AuthenticationLoader() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="
        flex min-h-dvh flex-col
        items-center justify-center
        gap-4 bg-background
        px-4 text-center
      "
    >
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
          text-foreground
        "
      >
        {env.APP_NAME}
      </p>

      <LoaderCircle
        aria-hidden="true"
        className="
          size-7 animate-spin
          text-primary
          motion-reduce:animate-none
        "
      />

      <p className="text-sm text-muted-foreground">
        Checking your session...
      </p>
    </div>
  );
}

/* ==========================================
   Guest Route
========================================== */

/*
 * Authentication pages are available
 * to unauthenticated users only.
 */

function GuestRoute() {
  const user =
    useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  if (authStatus === "initializing") {
    return <AuthenticationLoader />;
  }

  if (authStatus === "authenticated") {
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

    return (
      <Navigate
        to={getDashboardPath(user.role)}
        replace
      />
    );
  }

  return <Outlet />;
}

/* ==========================================
   Role Route Properties
========================================== */

interface RoleRouteProps {
  allowedRole: NavigationRole;
}

/* ==========================================
   Role-Based Route Protection
========================================== */

/*
 * Initial role protection for dashboard
 * routing.
 *
 * Dedicated reusable route guards will
 * be implemented in Step 39.
 */

function RoleRoute({
  allowedRole,
}: RoleRouteProps) {
  const user =
    useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  if (authStatus === "initializing") {
    return <AuthenticationLoader />;
  }

  if (authStatus !== "authenticated") {
    return (
      <Navigate
        to={APP_ROUTES.LOGIN}
        replace
      />
    );
  }

  if (
    !user ||
    !user.is_active ||
    !isNavigationRole(user.role) ||
    user.role !== allowedRole
  ) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  return <Outlet />;
}

/* ==========================================
   Temporary Dashboard Entry
========================================== */

/*
 * This is a temporary route destination,
 * not the actual dashboard implementation.
 *
 * No dummy statistics or records are used.
 *
 * Mentor dashboard: Step 40.
 * Student dashboard: Step 41.
 */

function DashboardEntry() {
  const user =
    useAuthStore(selectUser);

  if (!user) {
    return (
      <Navigate
        to={APP_ROUTES.LOGIN}
        replace
      />
    );
  }

  return (
    <section
      aria-labelledby="dashboard-heading"
      className="w-full min-w-0 space-y-6"
    >
      {/* Welcome Heading */}

      <div>
        <p
          className="
            text-xs font-semibold
            uppercase tracking-wider
            text-primary
          "
        >
          {user.role} workspace
        </p>

        <h1
          id="dashboard-heading"
          className="
            mt-2 break-words
            text-2xl font-semibold
            tracking-tight text-foreground
            sm:text-3xl
          "
        >
          Welcome, {user.full_name}
        </h1>

        <p
          className="
            mt-2 text-sm
            text-muted-foreground
          "
        >
          You are signed in to your account.
        </p>
      </div>

      {/* Dashboard Implementation Status */}

      <div
        className="
          flex min-h-64 flex-col
          items-center justify-center
          rounded-window
          border border-border
          bg-surface p-6
          text-center shadow-card
          sm:p-10
        "
      >
        <div
          className="
            mb-5 flex size-16
            items-center justify-center
            rounded-2xl
            bg-primary-soft text-primary
          "
        >
          <LayoutDashboard
            aria-hidden="true"
            className="size-8"
            strokeWidth={1.8}
          />
        </div>

        <h2
          className="
            text-lg font-semibold
            text-foreground
          "
        >
          {user.role === "mentor"
            ? "Mentor dashboard"
            : "Student dashboard"}
        </h2>

        <p
          className="
            mt-2 max-w-sm text-sm
            leading-relaxed
            text-muted-foreground
          "
        >
          Your account is connected.
          Dashboard features are currently
          under development.
        </p>
      </div>
    </section>
  );
}

/* ==========================================
   Application Routes
========================================== */

export function AppRoutes() {
  return (
    <Routes>
      {/* =====================================
          Public Home Page
      ===================================== */}

      <Route
        path={APP_ROUTES.HOME}
        element={<HomePage />}
      />

      {/* =====================================
          Guest Authentication Routes
      ===================================== */}

      <Route element={<GuestRoute />}>
        <Route element={<AuthLayout />}>
          {/* Login */}

          <Route
            path={APP_ROUTES.LOGIN}
            element={<LoginPage />}
          />

          {/* Registration */}

          <Route
            path={APP_ROUTES.REGISTER}
            element={<RegisterPage />}
          />

          {/* Forgot Password */}

          <Route
            path={APP_ROUTES.FORGOT_PASSWORD}
            element={<ForgotPasswordPage />}
          />

          {/* Reset Password */}

          <Route
            path={APP_ROUTES.RESET_PASSWORD}
            element={<ResetPasswordPage />}
          />
        </Route>
      </Route>

      {/* =====================================
          Authenticated Application Layout
      ===================================== */}

      <Route element={<AppLayout />}>
        {/* ===================================
            Mentor Routes
        =================================== */}

        <Route
          element={
            <RoleRoute allowedRole="mentor" />
          }
        >
          <Route
            path="/mentor"
            element={
              <Navigate
                to={APP_ROUTES.MENTOR.DASHBOARD}
                replace
              />
            }
          />

          <Route
            path={APP_ROUTES.MENTOR.DASHBOARD}
            element={<DashboardEntry />}
          />
        </Route>

        {/* ===================================
            Student Routes
        =================================== */}

        <Route
          element={
            <RoleRoute allowedRole="student" />
          }
        >
          <Route
            path="/student"
            element={
              <Navigate
                to={APP_ROUTES.STUDENT.DASHBOARD}
                replace
              />
            }
          />

          <Route
            path={APP_ROUTES.STUDENT.DASHBOARD}
            element={<DashboardEntry />}
          />
        </Route>
      </Route>

      {/* =====================================
          Error Routes
      ===================================== */}

      <Route
        path={APP_ROUTES.FORBIDDEN}
        element={<ForbiddenPage />}
      />

      <Route
        path={APP_ROUTES.NOT_FOUND}
        element={<NotFoundPage />}
      />

      {/* =====================================
          Unknown URL Fallback
      ===================================== */}

      <Route
        path="*"
        element={<NotFoundPage />}
      />
    </Routes>
  );
}

/* ==========================================
   Application Router
========================================== */

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}

/* ==========================================
   Default Export
========================================== */

export default AppRouter;