/**
 * Mentor Student Platform
 * Temporary Feature Pending Page
 */

import {
  ArrowLeft,
  Construction,
} from "lucide-react";

import { Link } from "react-router-dom";

import {
  useAuthStore,
  selectUser,
} from "../../stores/authStore";

import {
  APP_ROUTES,
  getDashboardPath,
  isNavigationRole,
} from "../../config/navigation";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface FeaturePendingPageProps {
  title: string;

  description: string;
}

// ============================================================
// FEATURE PENDING PAGE
// ============================================================

export function FeaturePendingPage({
  title,
  description,
}: FeaturePendingPageProps) {
  const user = useAuthStore(selectUser);

  // ----------------------------------------------------------
  // Resolve dashboard path safely
  // ----------------------------------------------------------

  const dashboardPath =
    user &&
    user.is_active &&
    isNavigationRole(user.role)
      ? getDashboardPath(user.role)
      : APP_ROUTES.LOGIN;

  // ----------------------------------------------------------
  // Render feature pending page
  // ----------------------------------------------------------

  return (
    <section
      aria-labelledby="feature-pending-title"
      className={cn(
        "flex min-h-[60dvh]",
        "flex-col items-center justify-center",
        "rounded-window",
        "border border-border",
        "bg-surface px-5 py-12",
        "text-center shadow-soft",
        "animate-fade-in",
        "motion-reduce:animate-none",
      )}
    >
      {/* Feature icon */}

      <div
        className={cn(
          "mb-6 flex size-20",
          "items-center justify-center",
          "rounded-window",
          "bg-primary-soft text-primary",
        )}
      >
        <Construction
          size={38}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </div>

      {/* Development status */}

      <span
        className={cn(
          "mb-4 rounded-full",
          "bg-warning-soft px-3 py-1.5",
          "text-xs font-medium text-warning",
        )}
      >
        Coming Soon
      </span>

      {/* Feature information */}

      <h1
        id="feature-pending-title"
        className={cn(
          "text-2xl font-semibold",
          "tracking-tight text-foreground",
          "sm:text-3xl",
        )}
      >
        {title}
      </h1>

      <p
        className={cn(
          "mt-3 max-w-md",
          "text-sm leading-relaxed",
          "text-muted-foreground sm:text-base",
        )}
      >
        {description}
      </p>

      <p className="mt-3 text-sm text-muted-foreground">
        This feature is currently under development.
      </p>

      {/* Return to dashboard */}

      <Link
        to={dashboardPath}
        className={cn(
          "mt-7 inline-flex min-h-11",
          "items-center justify-center gap-2",
          "rounded-control",
          "bg-primary px-5",
          "text-sm font-medium",
          "text-primary-foreground",
          "transition-smooth",
          "hover:bg-primary-hover",
          "focus-visible:outline-none",
          "focus-visible:ring-2",
          "focus-visible:ring-ring",
        )}
      >
        <ArrowLeft
          size={17}
          aria-hidden="true"
        />

        {dashboardPath === APP_ROUTES.LOGIN
          ? "Back to Login"
          : "Back to Dashboard"}
      </Link>
    </section>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default FeaturePendingPage;