/**
 * Mentor Student Platform
 * Mentor Dashboard Quick Actions
 */

import {
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  UserRound,
  Settings,
  Zap,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import { Link } from "react-router-dom";

import { APP_ROUTES } from "../../config/navigation";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT TYPES
// ============================================================

type QuickActionVariant =
  | "blue"
  | "purple"
  | "green"
  | "orange";

interface QuickAction {
  id: string;

  title: string;

  description: string;

  path: string;

  icon: LucideIcon;

  variant: QuickActionVariant;
}

export interface MentorQuickActionsProps {
  hasMentorProfile?: boolean;

  enabledPaths?: readonly string[];

  className?: string;
}

// ============================================================
// ACTION STYLES
// ============================================================

const ACTION_STYLES: Record<
  QuickActionVariant,
  string
> = {
  blue: cn(
    "bg-blue-500/10 text-blue-600",
    "dark:bg-blue-500/15 dark:text-blue-400",
  ),

  purple: cn(
    "bg-violet-500/10 text-violet-600",
    "dark:bg-violet-500/15 dark:text-violet-400",
  ),

  green: cn(
    "bg-emerald-500/10 text-emerald-600",
    "dark:bg-emerald-500/15 dark:text-emerald-400",
  ),

  orange: cn(
    "bg-orange-500/10 text-orange-600",
    "dark:bg-orange-500/15 dark:text-orange-400",
  ),
};

// ============================================================
// QUICK ACTION CONFIGURATION
// ============================================================

function getQuickActions(
  hasMentorProfile: boolean,
): readonly QuickAction[] {
  return [
    {
      id: "availability",

      title: "Manage Availability",

      description:
        "Create and organize your mentoring time slots.",

      path: APP_ROUTES.MENTOR.AVAILABILITY,

      icon: CalendarClock,

      variant: "blue",
    },

    {
      id: "sessions",

      title: "My Sessions",

      description:
        "View and manage your mentoring sessions.",

      path: APP_ROUTES.MENTOR.SESSIONS,

      icon: CalendarDays,

      variant: "purple",
    },

    {
      id: "profile",

      title: hasMentorProfile
        ? "Edit Mentor Profile"
        : "Create Mentor Profile",

      description: hasMentorProfile
        ? "Update your skills and professional information."
        : "Build your professional mentoring profile.",

      path: APP_ROUTES.PROFILE,

      icon: UserRound,

      variant: "green",
    },

    {
      id: "settings",

      title: "Account Settings",

      description:
        "Manage your account and application preferences.",

      path: APP_ROUTES.SETTINGS,

      icon: Settings,

      variant: "orange",
    },
  ];
}

// ============================================================
// QUICK ACTION CARD
// ============================================================

interface QuickActionCardProps {
  action: QuickAction;

  enabled: boolean;
}

function QuickActionCard({
  action,
  enabled,
}: QuickActionCardProps) {
  const Icon = action.icon;

  const cardClassName = cn(
    "group relative flex min-w-0",
    "items-start gap-3",
    "rounded-panel border border-border",
    "bg-surface p-4 sm:p-5",
    "transition-smooth",
    enabled
      ? cn(
          "hover:border-primary/30",
          "hover:bg-surface-hover",
          "hover:shadow-soft",
          "focus-visible:outline-none",
          "focus-visible:ring-2",
          "focus-visible:ring-ring",
          "focus-visible:ring-offset-2",
          "focus-visible:ring-offset-background",
        )
      : "cursor-default",
  );

  const content = (
    <>
      {/* Action icon */}

      <div
        className={cn(
          "flex size-11 shrink-0",
          "items-center justify-center",
          "rounded-control sm:size-12",
          ACTION_STYLES[action.variant],
        )}
      >
        <Icon
          size={23}
          strokeWidth={1.8}
          aria-hidden="true"
        />
      </div>

      {/* Action information */}

      <div className="min-w-0 flex-1">
        <h3
          className={cn(
            "wrap-break-word text-sm",
            "font-semibold text-foreground",
            "sm:text-base",
            enabled && "group-hover:text-primary",
          )}
        >
          {action.title}
        </h3>

        <p
          className={cn(
            "mt-1.5 text-xs leading-relaxed",
            "text-muted-foreground sm:text-sm",
          )}
        >
          {action.description}
        </p>

        {!enabled && (
          <p
            className={cn(
              "mt-2 text-xs font-medium",
              "text-muted-foreground",
            )}
          >
            Coming soon
          </p>
        )}
      </div>

      {/* Navigation indicator */}

      {enabled && (
        <ArrowUpRight
          size={17}
          aria-hidden="true"
          className={cn(
            "mt-1 shrink-0",
            "text-muted-foreground",
            "transition-smooth",
            "group-hover:text-primary",
            "motion-safe:group-hover:-translate-y-0.5",
            "motion-safe:group-hover:translate-x-0.5",
          )}
        />
      )}
    </>
  );

  if (!enabled) {
    return (
      <article className={cardClassName}>
        {content}
      </article>
    );
  }

  return (
    <Link
      to={action.path}
      className={cardClassName}
    >
      {content}
    </Link>
  );
}

// ============================================================
// MENTOR QUICK ACTIONS COMPONENT
// ============================================================

export function MentorQuickActions({
  hasMentorProfile = false,

  enabledPaths = [],

  className,
}: MentorQuickActionsProps) {
  const actions = getQuickActions(
    hasMentorProfile,
  );

  return (
    <section
      aria-labelledby="mentor-quick-actions-title"
      className={cn(
        "min-w-0 overflow-hidden",
        "rounded-panel border border-border",
        "bg-surface shadow-soft",
        className,
      )}
    >
      {/* Section header */}

      <div
        className={cn(
          "flex items-center gap-3",
          "border-b border-border",
          "p-4 sm:p-5",
        )}
      >
        <div
          className={cn(
            "flex size-11 shrink-0",
            "items-center justify-center",
            "rounded-control",
            "bg-violet-500/10 text-violet-600",
            "dark:bg-violet-500/15",
            "dark:text-violet-400",
          )}
        >
          <Zap
            size={22}
            strokeWidth={1.8}
            aria-hidden="true"
          />
        </div>

        <div className="min-w-0">
          <h2
            id="mentor-quick-actions-title"
            className={cn(
              "text-base font-semibold",
              "tracking-tight text-foreground",
              "sm:text-lg",
            )}
          >
            Quick Actions
          </h2>

          <p
            className={cn(
              "mt-1 text-xs",
              "text-muted-foreground sm:text-sm",
            )}
          >
            Access your essential mentoring tools.
          </p>
        </div>
      </div>

      {/* Responsive action grid */}

      <div
        className={cn(
          "grid grid-cols-1 gap-3",
          "p-4 sm:grid-cols-2 sm:p-5",
        )}
      >
        {actions.map((action) => (
          <QuickActionCard
            key={action.id}
            action={action}
            enabled={enabledPaths.includes(
              action.path,
            )}
          />
        ))}
      </div>
    </section>
  );
}

export default MentorQuickActions;