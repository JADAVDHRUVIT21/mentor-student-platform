
/**
 * Mentor Student Platform
 * Centralized Application Router
 */

import {
  lazy,
  Suspense,
} from "react";

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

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

import MentorAvailabilityPage from "../pages/mentor/MentorAvailabilityPage";

/* ==========================================
   Student Pages
========================================== */

import StudentDashboard from "../pages/student/StudentDashboard";

import MentorDiscoveryPage from "../pages/student/MentorDiscoveryPage";

/* ==========================================
   Shared Authenticated Pages
========================================== */

import MySessionsPage from "../pages/shared/MySessionsPage";

import ProfilePage from "../pages/shared/ProfilePage";

import SettingsPage from "../pages/shared/SettingsPage";

const SessionWorkspacePage = lazy(
  () => import("../pages/shared/SessionWorkspacePage"),
);

/* ==========================================
   Error Pages
========================================== */

import ForbiddenPage from "../pages/errors/ForbiddenPage";

import NotFoundPage from "../pages/errors/NotFoundPage";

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
   Navigation Configuration
========================================== */

import {
  APP_ROUTES,
} from "../config/navigation";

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

            {/* Actual Mentor Session Management */}

            <Route
              path={APP_ROUTES.MENTOR.SESSIONS}
              element={<MySessionsPage />}
            />

            {/* Actual Mentor Availability Management */}

            <Route
              path={APP_ROUTES.MENTOR.AVAILABILITY}
              element={<MentorAvailabilityPage />}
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

            {/* Actual Student Dashboard */}

            <Route
              path={APP_ROUTES.STUDENT.DASHBOARD}
              element={<StudentDashboard />}
            />

            {/* Actual Mentor Discovery Page */}

            <Route
              path={
                APP_ROUTES.STUDENT.DISCOVER_MENTORS
              }
              element={<MentorDiscoveryPage />}
            />

            {/* Actual Student Session Management */}

            <Route
              path={APP_ROUTES.STUDENT.SESSIONS}
              element={<MySessionsPage />}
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
            {/* Actual Profile Management */}

            <Route
              path={APP_ROUTES.PROFILE}
              element={<ProfilePage />}
            />

            {/* Actual Account Settings */}

            <Route
              path={APP_ROUTES.SETTINGS}
              element={<SettingsPage />}
            />
          </Route>

          {/* =================================
              Standalone Live Session Workspace

              This route intentionally remains
              outside AppLayout.

              The workspace provides its own:
              - Workspace header
              - Session countdown
              - Waiting room
              - Participant presence
              - Session toolbar
              - Collaboration panels

              Both mentor and student accounts
              can access this route.

              Actual session access is validated
              through backend permissions.
          ================================= */}

          <Route
            path={APP_ROUTES.SESSION_WORKSPACE}
            element={
              <Suspense
                fallback={
                  <div
                    role="status"
                    className="flex min-h-screen items-center justify-center bg-background text-foreground"
                  >
                    Loading session workspace...
                  </div>
                }
              >
                <SessionWorkspacePage />
              </Suspense>
            }
          />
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