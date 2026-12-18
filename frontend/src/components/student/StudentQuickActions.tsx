/**
 * Mentor Student Platform
 * Student Dashboard Quick Actions
 */

import {
  ArrowRight,
  CalendarDays,
  Clock3,
  Search,
  Settings,
  UserRound,
  UserRoundPlus,
  Zap,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import { Link } from "react-router-dom";

import { APP_ROUTES } from "../../config/navigation";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface StudentQuickActionsProps {
  hasStudentProfile?: boolean;

  enabledPaths?: readonly string[];

  className?: string;
}

// ============================================================
// QUICK ACTION CONFIGURATION
// ============================================================

interface QuickActionConfig {
  id: string;

  title: string;

  description: string;

  path: string;

  icon: LucideIcon;

  iconClassName: string;
}

// ============================================================
// DEFAULT ENABLED PATHS
// ============================================================

const DEFAULT_ENABLED_PATHS: readonly string[] = [];

// ============================================================
// QUICK ACTIONS CONFIGURATION
// ============================================================

function getQuickActions(
  hasStudentProfile: boolean,
): readonly QuickActionConfig[] {
  return [
    {
      id: "find-mentors",

      title: "Find Mentors",

      description:
        "Discover experienced mentors and explore learning opportunities.",

      path: APP_ROUTES.STUDENT.DISCOVER_MENTORS,

      icon: Search,

      iconClassName:
        "bg-primary-soft text-primary",
    },

    {
      id: "my-sessions",

      title: "My Sessions",

      description:
        "Manage your bookings and view your mentoring session history.",

      path: APP_ROUTES.STUDENT.SESSIONS,

      icon: CalendarDays,

      iconClassName:
        "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    },

    {
      id: "my-profile",

      title: hasStudentProfile
        ? "My Profile"
        : "Create Profile",

      description: hasStudentProfile
        ? "Update your education, skills, interests, and learning goals."
        : "Create your student profile and share your learning goals.",

      path: APP_ROUTES.PROFILE,

      icon: hasStudentProfile
        ? UserRound
        : UserRoundPlus,

      iconClassName:
        "bg-success-soft text-success",
    },

    {
      id: "settings",

      title: "Settings",

      description:
        "Manage your account, appearance, and application preferences.",

      path: APP_ROUTES.SETTINGS,

      icon: Settings,

      iconClassName:
        "bg-warning-soft text-warning",
    },
  ];
}

// ============================================================
// QUICK ACTION CARD PROPS
// ============================================================

interface QuickActionCardProps {
  action: QuickActionConfig;

  isEnabled: boolean;
}

// ============================================================
// QUICK ACTION CARD
// ============================================================

function QuickActionCard({
  action,
  isEnabled,
}: QuickActionCardProps) {
  const Icon = action.icon;

  // ----------------------------------------------------------
  // Shared card styling
  // ----------------------------------------------------------

  const cardClassName = cn(
    "group relative",

    "flex h-full min-w-0 flex-col",

    "rounded-panel",

    "border border-border",

    "bg-background",

    "p-4 sm:p-5",

    "transition-smooth",

    isEnabled
      ? [
          "hover:border-primary/30",

          "hover:bg-surface-hover",

          "hover:shadow-card",

          "focus-visible:outline-none",

          "focus-visible:ring-2",

          "focus-visible:ring-ring",

          "focus-visible:ring-offset-2",

          "focus-visible:ring-offset-background",

          "motion-safe:active:scale-[0.98]",
        ]
      : "cursor-default",
  );

  // ----------------------------------------------------------
  // Shared card content
  // ----------------------------------------------------------

  const content = (
    <>
      {/* Card header */}

      <div className="flex items-start justify-between gap-3">
        {/* Action icon */}

        <div
          className={cn(
            "flex size-12 shrink-0",

            "items-center justify-center",

            "rounded-control",

            "transition-smooth",

            action.iconClassName,

            isEnabled &&
              "motion-safe:group-hover:scale-105",
          )}
        >
          <Icon
            size={23}
            strokeWidth={1.8}
            aria-hidden="true"
          />
        </div>

        {/* Navigation or unavailable indicator */}

        {isEnabled ? (
          <ArrowRight
            size={18}
            aria-hidden="true"
            className={cn(
              "mt-1 shrink-0",

              "text-muted-foreground",

              "transition-smooth",

              "group-hover:text-primary",

              "motion-safe:group-hover:translate-x-1",
            )}
          />
        ) : (
          <span
            className={cn(
              "inline-flex items-center gap-1",

              "rounded-full",

              "border border-border",

              "bg-surface-secondary",

              "px-2 py-1",

              "text-[10px] font-medium",

              "text-muted-foreground",
            )}
          >
            <Clock3
              size={11}
              aria-hidden="true"
            />

            Coming soon
          </span>
        )}
      </div>

      {/* Action information */}

      <div className="mt-4 min-w-0 flex-1">
        <h3
          className={cn(
            "wrap-break-word",

            "text-sm font-semibold",

            "tracking-tight",

            "text-foreground",

            "sm:text-base",

            isEnabled &&
              "group-hover:text-primary",
          )}
        >
          {action.title}
        </h3>

        <p
          className={cn(
            "mt-1.5",

            "text-xs leading-relaxed",

            "text-muted-foreground",

            "sm:text-sm",
          )}
        >
          {action.description}
        </p>
      </div>

      {/* Action footer */}

      {isEnabled && (
        <div
          className={cn(
            "mt-4 flex items-center gap-1.5",

            "text-xs font-medium",

            "text-primary",
          )}
        >
          <span>Open</span>

          <ArrowRight
            size={13}
            aria-hidden="true"
            className={cn(
              "transition-smooth",

              "motion-safe:group-hover:translate-x-1",
            )}
          />
        </div>
      )}
    </>
  );

  // ----------------------------------------------------------
  // Enabled navigation card
  // ----------------------------------------------------------

  if (isEnabled) {
    return (
      <Link
        to={action.path}
        className={cardClassName}
      >
        {content}
      </Link>
    );
  }

  // ----------------------------------------------------------
  // Unavailable feature card
  // ----------------------------------------------------------

  return (
    <article className={cardClassName}>
      {content}
    </article>
  );
}

// ============================================================
// STUDENT QUICK ACTIONS COMPONENT
// ============================================================

export function StudentQuickActions({
  hasStudentProfile = false,

  enabledPaths = DEFAULT_ENABLED_PATHS,

  className,
}: StudentQuickActionsProps) {
  // ----------------------------------------------------------
  // Derived action configuration
  // ----------------------------------------------------------

  const actions = getQuickActions(
    hasStudentProfile,
  );

  const enabledPathSet = new Set(
    enabledPaths,
  );

  const hasUnavailableActions =
    actions.some(
      (action) =>
        !enabledPathSet.has(action.path),
    );

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <section
      aria-labelledby="student-quick-actions-title"
      className={cn(
        "min-w-0 rounded-window",

        "border border-border",

        "bg-surface",

        "p-4 sm:p-5 lg:p-6",

        "shadow-soft",

        "animate-fade-in",

        "motion-reduce:animate-none",

        className,
      )}
    >
      {/* ================================================== */}
      {/* SECTION HEADER                                     */}
      {/* ================================================== */}

      <div className="mb-5 flex items-start gap-3">
        <div
          className={cn(
            "flex size-10 shrink-0",

            "items-center justify-center",

            "rounded-control",

            "bg-primary-soft",

            "text-primary",
          )}
        >
          <Zap
            size={20}
            strokeWidth={1.8}
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0">
          <h2
            id="student-quick-actions-title"
            className={cn(
              "text-lg font-semibold",

              "tracking-tight",

              "text-foreground",

              "sm:text-xl",
            )}
          >
            Quick Actions
          </h2>

          <p
            className={cn(
              "mt-1",

              "text-sm leading-relaxed",

              "text-muted-foreground",
            )}
          >
            Quickly access your learning
            workspace and account features.
          </p>
        </div>
      </div>

      {/* ================================================== */}
      {/* RESPONSIVE QUICK ACTIONS GRID                      */}
      {/* ================================================== */}

      <div
        className={cn(
          "grid grid-cols-1 gap-3",

          "sm:grid-cols-2 sm:gap-4",
        )}
      >
        {actions.map((action) => (
          <QuickActionCard
            key={action.id}
            action={action}
            isEnabled={
              enabledPathSet.has(
                action.path,
              )
            }
          />
        ))}
      </div>

      {/* ================================================== */}
      {/* FEATURE AVAILABILITY NOTICE                        */}
      {/* ================================================== */}

      {hasUnavailableActions && (
        <div
          className={cn(
            "mt-4 flex items-start gap-2",

            "rounded-control",

            "bg-surface-secondary",

            "p-3",

            "text-xs leading-relaxed",

            "text-muted-foreground",
          )}
        >
          <Clock3
            size={15}
            aria-hidden="true"
            className="mt-0.5 shrink-0"
          />

          <p>
            Some workspace features are
            currently under development.
            They will become available as
            their dedicated pages are completed.
          </p>
        </div>
      )}
    </section>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default StudentQuickActions;