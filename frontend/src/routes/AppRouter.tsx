/**
 * Mentor Student Platform
 * Centralized Application Router
 */

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import {
  LayoutDashboard,
} from "lucide-react";

/* ==========================================
   Public Pages
========================================== */

import HomePage from "../pages/HomePage";

/* ==========================================
   Authentication Pages
========================================== */

import LoginPage from "../pages/auth/LoginPage";

import RegisterPage from "../pages/auth/RegisterPage";

import ForgotPasswordPage from "../pages/auth/ForgotPasswordPage";

import ResetPasswordPage from "../pages/auth/ResetPasswordPage";

/* ==========================================
   Mentor Pages
========================================== */

import MentorDashboard from "../pages/mentor/MentorDashboard";

/* ==========================================
   Error and Temporary Pages
========================================== */

import ForbiddenPage from "../pages/errors/ForbiddenPage";

import NotFoundPage from "../pages/errors/NotFoundPage";

import FeaturePendingPage from "../pages/errors/FeaturePendingPage";

/* ==========================================
   Application Layouts
========================================== */

import AuthLayout from "../layouts/AuthLayout";

import AppLayout from "../layouts/AppLayout";

/* ==========================================
   Centralized Route Guards
========================================== */

import ProtectedRoute from "./ProtectedRoute";

import GuestRoute from "./GuestRoute";

import RoleRoute from "./RoleRoute";

/* ==========================================
   Authentication Store
========================================== */

import {
  useAuthStore,
  selectUser,
} from "../stores/authStore";

/* ==========================================
   Navigation Configuration
========================================== */

import {
  APP_ROUTES,
} from "../config/navigation";

/* ==========================================
   Temporary Student Dashboard
========================================== */

/**
 * Temporary authenticated student dashboard.
 *
 * Uses actual authenticated user information.
 *
 * The complete StudentDashboard will be
 * implemented during Step 41.
 *
 * No dummy statistics or records.
 */

function StudentDashboardEntry() {
  const user = useAuthStore(selectUser);

  if (!user) {
    return (
      <Navigate
        to={APP_ROUTES.LOGIN}
        replace
      />
    );
  }

  if (
    !user.is_active ||
    user.role !== "student"
  ) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  return (
    <section
      aria-labelledby="dashboard-heading"
      className="w-full min-w-0 space-y-6"
    >
      {/* =====================================
          Welcome Heading
      ===================================== */}

      <div>
        <p
          className="
            text-xs font-semibold
            uppercase tracking-wider
            text-primary
          "
        >
          Student Workspace
        </p>

        <h1
          id="dashboard-heading"
          className="
            mt-2 wrap-break-word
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

      {/* =====================================
          Dashboard Entry Card
      ===================================== */}

      <div
        className="
          flex min-h-64 flex-col
          items-center justify-center
          rounded-window
          border border-border
          bg-surface p-6
          text-center shadow-card
          animate-fade-in
          motion-reduce:animate-none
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
          Student Dashboard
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
          Public Routes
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
          Protected Application Routes
      ===================================== */}

      <Route element={<ProtectedRoute />}>
        {/* ===================================
            Mentor-Only Routes
        =================================== */}

        <Route
          element={
            <RoleRoute
              allowedRoles={["mentor"]}
            />
          }
        >
          <Route element={<AppLayout />}>
            {/* Mentor Root Redirect */}

            <Route
              path="/mentor"
              element={
                <Navigate
                  to={APP_ROUTES.MENTOR.DASHBOARD}
                  replace
                />
              }
            />

            {/* Actual Mentor Dashboard */}

            <Route
              path={APP_ROUTES.MENTOR.DASHBOARD}
              element={<MentorDashboard />}
            />

            {/* Mentor Sessions */}

            <Route
              path={APP_ROUTES.MENTOR.SESSIONS}
              element={
                <FeaturePendingPage
                  title="My Sessions"
                  description="
                    View and manage your mentoring
                    sessions, student requests
                    and session history.
                  "
                />
              }
            />

            {/* Mentor Availability Management */}

            <Route
              path={APP_ROUTES.MENTOR.AVAILABILITY}
              element={
                <FeaturePendingPage
                  title="Manage Availability"
                  description="
                    Create, update and organize
                    your mentoring availability
                    schedule.
                  "
                />
              }
            />
          </Route>
        </Route>

        {/* ===================================
            Student-Only Routes
        =================================== */}

        <Route
          element={
            <RoleRoute
              allowedRoles={["student"]}
            />
          }
        >
          <Route element={<AppLayout />}>
            {/* Student Root Redirect */}

            <Route
              path="/student"
              element={
                <Navigate
                  to={APP_ROUTES.STUDENT.DASHBOARD}
                  replace
                />
              }
            />

            {/* Temporary Student Dashboard */}

            <Route
              path={APP_ROUTES.STUDENT.DASHBOARD}
              element={<StudentDashboardEntry />}
            />

            {/* Discover Mentors */}

            <Route
              path={
                APP_ROUTES.STUDENT.DISCOVER_MENTORS
              }
              element={
                <FeaturePendingPage
                  title="Discover Mentors"
                  description="
                    Discover experienced mentors,
                    explore their professional
                    profiles and find the right
                    mentor for your learning goals.
                  "
                />
              }
            />

            {/* Student Sessions */}

            <Route
              path={APP_ROUTES.STUDENT.SESSIONS}
              element={
                <FeaturePendingPage
                  title="My Sessions"
                  description="
                    View your mentoring sessions,
                    track booking requests and
                    access your session history.
                  "
                />
              }
            />
          </Route>
        </Route>

        {/* ===================================
            Shared Authenticated Routes
        =================================== */}

        <Route
          element={
            <RoleRoute
              allowedRoles={["mentor", "student"]}
            />
          }
        >
          <Route element={<AppLayout />}>
            {/* Profile Management */}

            <Route
              path={APP_ROUTES.PROFILE}
              element={
                <FeaturePendingPage
                  title="My Profile"
                  description="
                    Manage your personal information,
                    profile photo and professional
                    or academic details.
                  "
                />
              }
            />

            {/* Account Settings */}

            <Route
              path={APP_ROUTES.SETTINGS}
              element={
                <FeaturePendingPage
                  title="Account Settings"
                  description="
                    Manage your account security,
                    appearance and application
                    preferences.
                  "
                />
              }
            />

            {/*
              Upcoming shared authenticated routes:

              - Session details
              - Session workspace
              - Collaborative code editor
              - Real-time chat
              - Video calling
              - Screen sharing

              These routes will be registered when
              their actual pages are implemented.
            */}
          </Route>
        </Route>
      </Route>

      {/* =====================================
          Public Error Routes
      ===================================== */}

      {/* Access Denied */}

      <Route
        path={APP_ROUTES.FORBIDDEN}
        element={<ForbiddenPage />}
      />

      {/* Page Not Found */}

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