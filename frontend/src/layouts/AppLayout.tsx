
import {
  useEffect,
} from "react";

import {
  Navigate,
  Outlet,
  useLocation,
} from "react-router-dom";

import {
  GraduationCap,
  LoaderCircle,
} from "lucide-react";

import { Sidebar } from "../components/layout/Sidebar";

import { Header } from "../components/layout/Header";

import { MobileDrawer } from "../components/layout/MobileDrawer";

import {
  APP_ROUTES,
  isNavigationRole,
} from "../config/navigation";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
} from "../stores/authStore";

import {
  useLayoutStore,
  selectCloseMobileDrawer,
} from "../stores/layoutStore";

import { cn } from "../utils/cn";

/* ==========================================
   Application Layout Properties
========================================== */

export interface AppLayoutProps {
  className?: string;

  contentClassName?: string;

  fullWidth?: boolean;

  title?: string;

  description?: string;
}

/* ==========================================
   Authentication Loading Screen
========================================== */

function AppLayoutLoading() {
  return (
    <div
      className="
        flex min-h-dvh w-full
        flex-col items-center justify-center
        gap-5 bg-background px-6
        text-center
      "
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div
        className="
          flex size-20
          items-center justify-center
          rounded-3xl
          bg-linear-to-br
          from-primary to-blue-600
          text-white shadow-card
        "
      >
        <GraduationCap
          aria-hidden="true"
          className="size-10"
          strokeWidth={1.6}
        />
      </div>

      <div className="space-y-2">
        <h1
          className="
            text-xl font-semibold
            tracking-tight text-foreground
          "
        >
          Mentor Student Platform
        </h1>

        <p className="text-sm text-muted-foreground">
          Preparing your workspace...
        </p>
      </div>

      <LoaderCircle
        aria-hidden="true"
        className="
          size-6 animate-spin
          text-primary
          motion-reduce:animate-none
        "
      />
    </div>
  );
}

/* ==========================================
   Authenticated Application Layout
========================================== */

export function AppLayout({
  className,
  contentClassName,

  fullWidth = false,

  title,
  description,
}: AppLayoutProps) {
  const location = useLocation();

  const user =
    useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const closeMobileDrawer =
    useLayoutStore(
      selectCloseMobileDrawer,
    );

  /* ==========================================
     Layout Lifecycle
  ========================================== */

  useEffect(() => {
    return () => {
      closeMobileDrawer();
    };
  }, [closeMobileDrawer]);

  /* ==========================================
     Authentication Initialization
  ========================================== */

  if (authStatus === "initializing") {
    return <AppLayoutLoading />;
  }

  /* ==========================================
     Unauthenticated User Protection
  ========================================== */

  if (
    authStatus !== "authenticated" ||
    !user
  ) {
    return (
      <Navigate
        to={APP_ROUTES.LOGIN}
        replace
        state={{
          from: location,
        }}
      />
    );
  }

  /* ==========================================
     Validate User Role
  ========================================== */

  if (!isNavigationRole(user.role)) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  /* ==========================================
     Validate Active User
  ========================================== */

  if (!user.is_active) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  /* ==========================================
     Render Application Layout
  ========================================== */

  return (
    <div
      className={cn(
        "relative flex min-h-dvh",
        "w-full min-w-0",
        "items-start",
        "bg-background text-foreground",

        className,
      )}
    >
      {/* =====================================
          Keyboard Accessibility
      ===================================== */}

      <a
        href="#main-content"
        className="
          sr-only
          focus:not-sr-only
          focus:fixed
          focus:left-4 focus:top-4
          focus:z-50
          focus:rounded-control
          focus:bg-primary
          focus:px-4 focus:py-3
          focus:font-medium
          focus:text-primary-foreground
          focus:shadow-floating
        "
      >
        Skip to main content
      </a>

      {/* =====================================
          Desktop Sidebar
      ===================================== */}

      <Sidebar />

      {/* =====================================
          Main Application Column
      ===================================== */}

      <div
        className="
          flex min-h-dvh
          min-w-0 flex-1 flex-col
        "
      >
        {/* Application Header */}

        <Header
          title={title}
          description={description}
        />

        {/* Main Page Content */}

        <main
          id="main-content"
          tabIndex={-1}
          className="
            flex min-w-0
            flex-1 flex-col
            focus:outline-none
          "
        >
          <div
            className={cn(
              "mx-auto flex w-full",
              "min-w-0 flex-1 flex-col",

              fullWidth
                ? "max-w-none"
                : "max-w-[1600px]",

              "px-4 py-5",
              "sm:px-6 sm:py-6",
              "lg:px-8 lg:py-8",

              contentClassName,
            )}
          >
            {/* Nested React Router Pages */}

            <Outlet />
          </div>
        </main>
      </div>

      {/* =====================================
          Mobile Navigation Drawer
      ===================================== */}

      <MobileDrawer />
    </div>
  );
}

/* ==========================================
   Default Export
========================================== */

export default AppLayout;