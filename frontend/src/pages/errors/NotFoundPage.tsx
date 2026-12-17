
import {
  GraduationCap,
  SearchX,
  ArrowLeft,
  ArrowRight,
  LayoutDashboard,
  Home,
  LogIn,
  Sun,
  Moon,
  LoaderCircle,
  Info,
  ShieldAlert,
} from "lucide-react";

import { Link } from "react-router-dom";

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
  "inline-flex min-h-12 w-full",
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
);

const SECONDARY_BUTTON_CLASS = cn(
  "inline-flex min-h-12 w-full",
  "items-center justify-center gap-2",
  "rounded-control border border-border",
  "bg-surface px-5 py-3",
  "text-sm font-semibold",
  "text-foreground transition-smooth",
  "hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2",
  "focus-visible:ring-ring",
);

/* ==========================================
   Not Found Header
========================================== */

function NotFoundHeader() {
  const isDarkMode =
    useThemeStore(selectIsDarkMode);

  const toggleTheme =
    useThemeStore(selectToggleTheme);

  return (
    <header
      className="
        border-b border-border glass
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
        {/* Platform Brand */}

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
              font-semibold text-foreground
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
  );
}

/* ==========================================
   Not Found Footer
========================================== */

function NotFoundFooter() {
  return (
    <footer
      className="
        border-t border-border
        bg-surface safe-bottom
      "
    >
      <div
        className="
          mx-auto flex w-full
          max-w-[1440px]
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
  );
}

/* ==========================================
   Not Found Page
========================================== */

export function NotFoundPage() {
  /* Authentication Store */

  const user =
    useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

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
      : APP_ROUTES.HOME;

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
          />
        </div>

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
     Not Found Interface
  ========================================== */

  return (
    <div
      className="
        flex min-h-dvh flex-col
        bg-background text-foreground
      "
    >
      <NotFoundHeader />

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
            -z-10 size-[450px]
            -translate-x-1/2
            -translate-y-1/2
            rounded-full bg-primary/10
            blur-[100px]
          "
        />

        <section
          aria-labelledby="not-found-heading"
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
          {/* =================================
              Error Illustration
          ================================= */}

          <div
            aria-hidden="true"
            className="
              relative mx-auto mb-6
              flex size-32
              items-center justify-center
            "
          >
            <div
              className="
                absolute inset-0
                rounded-full
                border border-primary/10
                bg-primary-soft
              "
            />

            <div
              className="
                relative flex size-24
                items-center justify-center
                rounded-3xl
                border border-border
                bg-surface
                text-primary
                shadow-soft
              "
            >
              <SearchX
                className="size-12"
                strokeWidth={1.6}
              />
            </div>
          </div>

          {/* =================================
              Error Code
          ================================= */}

          <p
            className="
              text-6xl font-semibold
              leading-none tracking-tighter
              text-primary
              sm:text-7xl
            "
          >
            404
          </p>

          {/* =================================
              Error Heading
          ================================= */}

          <h1
            id="not-found-heading"
            className="
              mt-5 text-2xl
              font-semibold tracking-tight
              text-foreground
              sm:text-3xl
            "
          >
            Page not found
          </h1>

          <p
            className="
              mx-auto mt-4 max-w-sm
              text-sm leading-relaxed
              text-muted-foreground
              sm:text-base
            "
          >
            The page you are looking for
            may have been moved, removed,
            or the address may be incorrect.
          </p>

          {/* =================================
              Helpful Information
          ================================= */}

          <div
            className="
              mt-6 rounded-panel
              border border-border
              bg-surface-secondary
              p-4 text-left
            "
          >
            <div className="flex items-start gap-3">
              <Info
                aria-hidden="true"
                className="
                  mt-0.5 size-5 shrink-0
                  text-primary
                "
                strokeWidth={1.8}
              />

              <div className="min-w-0">
                <h2
                  className="
                    text-sm font-semibold
                    text-foreground
                  "
                >
                  What can you do?
                </h2>

                <ul
                  className="
                    mt-2 list-disc
                    space-y-2 pl-4
                    text-xs leading-relaxed
                    text-muted-foreground
                  "
                >
                  <li>
                    Check the website address
                    for typing mistakes.
                  </li>

                  <li>
                    Use the navigation options
                    below to continue.
                  </li>

                  <li>
                    If the problem continues,
                    contact the platform
                    administrator.
                  </li>
                </ul>
              </div>
            </div>
          </div>

          {/* =================================
              Authenticated Account Information
          ================================= */}

          {canAccessDashboard && user && (
            <div
              className="
                mt-4 flex items-start
                gap-3 rounded-control
                bg-primary-soft
                p-3 text-left
              "
            >
              <LayoutDashboard
                aria-hidden="true"
                className="
                  mt-0.5 size-5 shrink-0
                  text-primary
                "
              />

              <div className="min-w-0">
                <p
                  className="
                    break-words text-xs
                    font-semibold text-primary
                  "
                >
                  {user.full_name}
                </p>

                <p
                  className="
                    mt-1 text-xs
                    text-muted-foreground
                  "
                >
                  Your {user.role} workspace
                  is available through
                  your dashboard.
                </p>
              </div>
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
                className={PRIMARY_BUTTON_CLASS}
              >
                <LayoutDashboard
                  aria-hidden="true"
                  className="size-5"
                />

                Go to dashboard

                <ArrowRight
                  aria-hidden="true"
                  className="size-4"
                />
              </Link>
            ) : isAuthenticated ? (
              <Link
                to={APP_ROUTES.FORBIDDEN}
                replace
                className={PRIMARY_BUTTON_CLASS}
              >
                <ShieldAlert
                  aria-hidden="true"
                  className="size-5"
                />

                Account access information
              </Link>
            ) : (
              <>
                <Link
                  to={APP_ROUTES.HOME}
                  replace
                  className={PRIMARY_BUTTON_CLASS}
                >
                  <Home
                    aria-hidden="true"
                    className="size-5"
                  />

                  Back to home

                  <ArrowRight
                    aria-hidden="true"
                    className="size-4"
                  />
                </Link>

                <Link
                  to={APP_ROUTES.LOGIN}
                  replace
                  className={SECONDARY_BUTTON_CLASS}
                >
                  <LogIn
                    aria-hidden="true"
                    className="size-5"
                  />

                  Sign in
                </Link>
              </>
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
                  justify-center gap-2
                  rounded-sm text-xs
                  font-medium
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

      <NotFoundFooter />
    </div>
  );
}

/* ==========================================
   Default Export
========================================== */

export default NotFoundPage;