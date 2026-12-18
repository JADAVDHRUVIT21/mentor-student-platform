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
   Student Pages
========================================== */

import StudentDashboard from "../pages/student/StudentDashboard";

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

            {/* Actual Student Dashboard */}

            <Route
              path={APP_ROUTES.STUDENT.DASHBOARD}
              element={<StudentDashboard />}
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