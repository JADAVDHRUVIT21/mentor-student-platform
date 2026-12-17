
import {
  useRef,
  useState,
} from "react";

import {
  ShieldAlert,
  GraduationCap,
  ArrowLeft,
  LayoutDashboard,
  LogIn,
  LogOut,
  Home,
  Sun,
  Moon,
  LoaderCircle,
  AlertCircle,
  Info,
} from "lucide-react";

import {
  Link,
  useNavigate,
} from "react-router-dom";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
} from "../../stores/authStore";

import {
  useThemeStore,
  selectIsDarkMode,
  selectToggleTheme,
} from "../../stores/themeStore";

import {
  APP_ROUTES,
  getDashboardPath,
  isNavigationRole,
} from "../../config/navigation";

import { env } from "../../config/env";

import { cn } from "../../utils/cn";

/* ==========================================
   Shared Button Styles
========================================== */

const PRIMARY_BUTTON_CLASS = cn(
  "inline-flex min-h-12",
  "items-center justify-center gap-2",
  "rounded-control bg-primary",
  "px-5 py-3 text-sm font-semibold",
  "text-primary-foreground",
  "shadow-soft transition-smooth",
  "hover:bg-primary-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "focus-visible:ring-offset-2",
  "focus-visible:ring-offset-surface",
  "disabled:cursor-not-allowed",
  "disabled:opacity-60",
);

const SECONDARY_BUTTON_CLASS = cn(
  "inline-flex min-h-12",
  "items-center justify-center gap-2",
  "rounded-control border border-border",
  "bg-surface px-5 py-3",
  "text-sm font-semibold",
  "text-foreground transition-smooth",
  "hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
  "disabled:cursor-not-allowed",
  "disabled:opacity-60",
);

/* ==========================================
   Forbidden Page
========================================== */

export function ForbiddenPage() {
  const navigate = useNavigate();

  /* ==========================================
     Authentication Store
  ========================================== */

  const user =
    useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const logout =
    useAuthStore(
      (state) => state.logout,
    );

  /* ==========================================
     Theme Store
  ========================================== */

  const isDarkMode =
    useThemeStore(selectIsDarkMode);

  const toggleTheme =
    useThemeStore(selectToggleTheme);

  /* ==========================================
     Local State
  ========================================== */

  const [isLoggingOut, setIsLoggingOut] =
    useState(false);

  const [logoutError, setLogoutError] =
    useState<string | null>(null);

  const logoutRef = useRef(false);

  /* ==========================================
     Authentication Status
  ========================================== */

  const isAuthenticated =
    authStatus === "authenticated";

  const canAccessDashboard =
    isAuthenticated &&
    user !== null &&
    user.is_active &&
    isNavigationRole(user.role);

  const dashboardPath =
    canAccessDashboard && user
      ? getDashboardPath(user.role)
      : APP_ROUTES.LOGIN;

  /* ==========================================
     Logout Handler
  ========================================== */

  async function handleLogout(): Promise<void> {
    if (
      logoutRef.current ||
      !isAuthenticated
    ) {
      return;
    }

    logoutRef.current = true;

    setIsLoggingOut(true);

    setLogoutError(null);

    try {
      await logout();

      navigate(
        APP_ROUTES.LOGIN,
        {
          replace: true,
        },
      );
    } catch {
      setLogoutError(
        "Unable to sign out right now. Please try again.",
      );
    } finally {
      logoutRef.current = false;

      setIsLoggingOut(false);
    }
  }

  /* ==========================================
     Authentication Initialization
  ========================================== */

  if (authStatus === "initializing") {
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
        <LoaderCircle
          aria-hidden="true"
          className="
            size-8 animate-spin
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
     Forbidden Page Interface
  ========================================== */

  return (
    <div
      className="
        flex min-h-dvh flex-col
        bg-background text-foreground
      "
    >
      {/* =====================================
          Page Header
      ===================================== */}

      <header
        className="
          border-b border-border
          glass
        "
      >
        <div
          className="
            mx-auto flex min-h-16
            w-full max-w-[1440px]
            items-center justify-between
            gap-3 px-4
            sm:px-6 lg:px-8
          "
        >
          <Link
            to={APP_ROUTES.HOME}
            className="
              flex min-w-0 items-center
              gap-3 rounded-control
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
            "
          >
            <span
              className="
                flex size-10 shrink-0
                items-center justify-center
                rounded-xl bg-primary
                text-primary-foreground
                shadow-soft
              "
            >
              <GraduationCap
                aria-hidden="true"
                className="size-6"
                strokeWidth={1.8}
              />
            </span>

            <span
              className="
                truncate text-sm
                font-semibold
                text-foreground
              "
            >
              {env.APP_NAME}
            </span>
          </Link>

          {/* Theme Toggle */}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              isDarkMode
                ? "Switch to light mode"
                : "Switch to dark mode"
            }
            className="
              flex size-10 shrink-0
              items-center justify-center
              rounded-control
              text-muted-foreground
              transition-smooth
              hover:bg-surface-hover
              hover:text-foreground
              focus-visible:outline-none
              focus-visible:ring-2
              focus-visible:ring-ring
            "
          >
            {isDarkMode ? (
              <Sun
                aria-hidden="true"
                className="size-5"
              />
            ) : (
              <Moon
                aria-hidden="true"
                className="size-5"
              />
            )}
          </button>
        </div>
      </header>

      {/* =====================================
          Main Error Content
      ===================================== */}

      <main
        className="
          relative isolate flex flex-1
          items-center justify-center
          overflow-hidden
          px-4 py-12
          sm:px-6 sm:py-16
        "
      >
        {/* Decorative Background */}

        <div
          aria-hidden="true"
          className="
            pointer-events-none
            absolute left-1/2 top-1/2
            -z-10 size-[400px]
            -translate-x-1/2
            -translate-y-1/2
            rounded-full
            bg-danger/5
            blur-[100px]
          "
        />

        <section
          aria-labelledby="forbidden-heading"
          className="
            w-full max-w-lg
            rounded-window
            border border-border
            bg-surface p-6
            text-center shadow-card
            animate-fade-in
            motion-reduce:animate-none
            sm:p-10
          "
        >
          {/* Forbidden Icon */}

          <div
            className="
              mx-auto mb-6 flex size-24
              items-center justify-center
              rounded-3xl
              bg-danger-soft text-danger
            "
          >
            <ShieldAlert
              aria-hidden="true"
              className="size-12"
              strokeWidth={1.6}
            />
          </div>

          {/* Error Code */}

          <span
            className="
              inline-flex items-center
              rounded-full
              border border-danger/20
              bg-danger-soft
              px-3 py-1
              text-xs font-semibold
              text-danger
            "
          >
            Error 403
          </span>

          {/* Error Heading */}

          <h1
            id="forbidden-heading"
            className="
              mt-4 text-3xl
              font-semibold tracking-tight
              text-foreground
              sm:text-4xl
            "
          >
            Access denied
          </h1>

          <p
            className="
              mt-4 text-sm
              leading-relaxed
              text-muted-foreground
              sm:text-base
            "
          >
            You do not have the required
            permissions to access this page
            or perform this action.
          </p>

          {/* =================================
              Account Information
          ================================= */}

          {isAuthenticated && user && (
            <div
              className="
                mt-6 rounded-panel
                border border-border
                bg-surface-secondary
                p-4 text-left
              "
            >
              <p
                className="
                  text-xs font-medium
                  text-muted-foreground
                "
              >
                Currently signed in as
              </p>

              <p
                className="
                  mt-1 break-words
                  text-sm font-semibold
                  text-foreground
                "
              >
                {user.full_name}
              </p>

              <p
                className="
                  mt-1 break-all
                  text-xs
                  text-muted-foreground
                "
              >
                {user.email}
              </p>

              <div className="mt-3 flex flex-wrap gap-2">
                {isNavigationRole(user.role) && (
                  <span
                    className="
                      inline-flex items-center
                      rounded-full
                      bg-primary-soft
                      px-3 py-1
                      text-xs font-medium
                      capitalize text-primary
                    "
                  >
                    {user.role} account
                  </span>
                )}

                {!user.is_active && (
                  <span
                    className="
                      inline-flex items-center
                      rounded-full
                      bg-danger-soft
                      px-3 py-1
                      text-xs font-medium
                      text-danger
                    "
                  >
                    Inactive account
                  </span>
                )}
              </div>
            </div>
          )}

          {/* =================================
              Permission Information
          ================================= */}

          <div
            className="
              mt-5 flex items-start gap-3
              rounded-control
              bg-info-soft p-3
              text-left text-info
            "
          >
            <Info
              aria-hidden="true"
              className="
                mt-0.5 size-4 shrink-0
              "
            />

            <p className="text-xs leading-relaxed">
              {canAccessDashboard
                ? "Some pages and features are restricted to specific account roles. Return to your dashboard to access the features available to you."
                : isAuthenticated
                  ? "Your current account cannot access this workspace. Sign out and use an eligible account, or contact the platform administrator."
                  : "Please sign in with an account that has the required permissions."}
            </p>
          </div>

          {/* =================================
              Logout Error
          ================================= */}

          {logoutError && (
            <div
              role="alert"
              className="
                mt-4 flex items-start gap-2
                rounded-control
                bg-danger-soft p-3
                text-left text-danger
              "
            >
              <AlertCircle
                aria-hidden="true"
                className="
                  mt-0.5 size-4 shrink-0
                "
              />

              <p className="text-xs">
                {logoutError}
              </p>
            </div>
          )}

          {/* =================================
              Navigation Actions
          ================================= */}

          <div className="mt-7 space-y-3">
            {canAccessDashboard ? (
              <Link
                to={dashboardPath}
                replace
                className={cn(
                  PRIMARY_BUTTON_CLASS,
                  "w-full",
                )}
              >
                <LayoutDashboard
                  aria-hidden="true"
                  className="size-5"
                />

                Go to dashboard
              </Link>
            ) : !isAuthenticated ? (
              <Link
                to={APP_ROUTES.LOGIN}
                replace
                className={cn(
                  PRIMARY_BUTTON_CLASS,
                  "w-full",
                )}
              >
                <LogIn
                  aria-hidden="true"
                  className="size-5"
                />

                Sign in
              </Link>
            ) : null}

            {isAuthenticated && (
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => {
                  void handleLogout();
                }}
                className={cn(
                  canAccessDashboard
                    ? SECONDARY_BUTTON_CLASS
                    : PRIMARY_BUTTON_CLASS,

                  "w-full",
                )}
              >
                {isLoggingOut ? (
                  <>
                    <LoaderCircle
                      aria-hidden="true"
                      className="
                        size-5 animate-spin
                        motion-reduce:animate-none
                      "
                    />

                    Signing out...
                  </>
                ) : (
                  <>
                    <LogOut
                      aria-hidden="true"
                      className="size-5"
                    />

                    Sign out
                  </>
                )}
              </button>
            )}

            {!isAuthenticated && (
              <Link
                to={APP_ROUTES.HOME}
                replace
                className={cn(
                  SECONDARY_BUTTON_CLASS,
                  "w-full",
                )}
              >
                <Home
                  aria-hidden="true"
                  className="size-5"
                />

                Back to home
              </Link>
            )}
          </div>

          {/* =================================
              Additional Navigation
          ================================= */}

          {canAccessDashboard && (
            <div
              className="
                mt-6 border-t
                border-border pt-5
              "
            >
              <Link
                to={dashboardPath}
                replace
                className="
                  inline-flex items-center
                  gap-2 rounded-sm
                  text-xs font-medium
                  text-muted-foreground
                  transition-smooth
                  hover:text-primary
                  focus-visible:outline-none
                  focus-visible:ring-2
                  focus-visible:ring-ring
                "
              >
                <ArrowLeft
                  aria-hidden="true"
                  className="size-4"
                />

                Return to your workspace
              </Link>
            </div>
          )}
        </section>
      </main>

      {/* =====================================
          Page Footer
      ===================================== */}

      <footer
        className="
          border-t border-border
          bg-surface safe-bottom
        "
      >
        <div
          className="
            mx-auto flex max-w-[1440px]
            flex-col items-center
            justify-between gap-2
            px-4 py-5
            sm:flex-row sm:px-6
            lg:px-8
          "
        >
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()}{" "}
            {env.APP_NAME}.
          </p>

          <p className="text-xs text-muted-foreground">
            Version {env.APP_VERSION}
          </p>
        </div>
      </footer>
    </div>
  );
}

/* ==========================================
   Default Export
========================================== */

export default ForbiddenPage;