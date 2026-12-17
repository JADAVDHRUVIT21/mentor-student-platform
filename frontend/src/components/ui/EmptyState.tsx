
import type {
  HTMLAttributes,
  ReactNode,
} from "react";

import {
  Inbox,
  Search,
  Users,
  CalendarDays,
  CalendarClock,
  MessageCircle,
  Code2,
  FileText,
  FilterX,
  Bell,
  FolderOpen,
  ArrowRight,
  Plus,
} from "lucide-react";

import { cn } from "../../utils/cn";

import { Button } from "./Button";

/* ==========================================
   Empty State Types
========================================== */

export type EmptyStateSize =
  | "sm"
  | "md"
  | "lg";

export type EmptyStateVariant =
  | "default"
  | "primary"
  | "muted";

/* ==========================================
   Empty State Action
========================================== */

export interface EmptyStateAction {
  label: string;

  onClick: () => void;

  icon?: ReactNode;

  disabled?: boolean;

  isLoading?: boolean;
}

/* ==========================================
   Empty State Properties
========================================== */

export interface EmptyStateProps
  extends Omit<
    HTMLAttributes<HTMLDivElement>,
    "children" | "title"
  > {
  title: string;

  description?: string;

  icon?: ReactNode;

  size?: EmptyStateSize;

  variant?: EmptyStateVariant;

  primaryAction?: EmptyStateAction;

  secondaryAction?: EmptyStateAction;

  bordered?: boolean;

  children?: ReactNode;
}

/* ==========================================
   Empty State Size Configuration
========================================== */

const SIZE_STYLES = {
  sm: {
    container: "gap-3 px-4 py-6",

    iconContainer: "size-12 rounded-xl",

    icon: "[&_svg]:size-6",

    title: "text-sm",

    description: "text-xs",
  },

  md: {
    container: "min-h-56 gap-4 px-6 py-10",

    iconContainer: "size-16 rounded-2xl",

    icon: "[&_svg]:size-8",

    title: "text-lg",

    description: "text-sm",
  },

  lg: {
    container: "min-h-80 gap-5 px-6 py-14",

    iconContainer: "size-20 rounded-3xl",

    icon: "[&_svg]:size-10",

    title: "text-xl sm:text-2xl",

    description: "text-sm sm:text-base",
  },
} as const;

/* ==========================================
   Empty State Variant Styles
========================================== */

const VARIANT_STYLES: Record<
  EmptyStateVariant,
  string
> = {
  default:
    "bg-surface-secondary text-muted-foreground",

  primary:
    "bg-primary-soft text-primary",

  muted:
    "bg-surface-hover text-muted-foreground",
};

/* ==========================================
   Base Empty State Component
========================================== */

export function EmptyState({
  title,
  description,

  icon,

  size = "md",
  variant = "default",

  primaryAction,
  secondaryAction,

  bordered = false,

  children,

  className,

  ...props
}: EmptyStateProps) {
  const styles = SIZE_STYLES[size];

  return (
    <div
      {...props}
      className={cn(
        "flex w-full min-w-0",
        "flex-col items-center justify-center",
        "text-center",

        styles.container,

        bordered && [
          "rounded-panel",
          "border border-dashed border-border",
          "bg-surface",
        ],

        className,
      )}
    >
      {/* Empty State Icon */}

      <div
        aria-hidden="true"
        className={cn(
          "flex shrink-0 items-center",
          "justify-center",

          styles.iconContainer,

          styles.icon,

          VARIANT_STYLES[variant],
        )}
      >
        {icon ?? <Inbox strokeWidth={1.6} />}
      </div>

      {/* Title and Description */}

      <div className="w-full max-w-md space-y-2">
        <h3
          className={cn(
            "font-semibold tracking-tight",
            "break-words text-foreground",

            styles.title,
          )}
        >
          {title}
        </h3>

        {description && (
          <p
            className={cn(
              "break-words leading-relaxed",
              "text-muted-foreground",

              styles.description,
            )}
          >
            {description}
          </p>
        )}
      </div>

      {/* Optional Custom Content */}

      {children != null && (
        <div className="w-full max-w-md">
          {children}
        </div>
      )}

      {/* Empty State Actions */}

      {(primaryAction || secondaryAction) && (
        <div
          className="
            flex w-full max-w-sm
            flex-col items-stretch gap-3
            sm:w-auto sm:flex-row
            sm:flex-wrap sm:justify-center
          "
        >
          {primaryAction && (
            <Button
              type="button"
              variant="primary"
              disabled={primaryAction.disabled}
              isLoading={primaryAction.isLoading}
              onClick={primaryAction.onClick}
            >
              {primaryAction.icon && (
                <span
                  aria-hidden="true"
                  className="
                    inline-flex shrink-0
                    items-center
                    [&_svg]:size-4
                  "
                >
                  {primaryAction.icon}
                </span>
              )}

              {primaryAction.label}
            </Button>
          )}

          {secondaryAction && (
            <Button
              type="button"
              variant="secondary"
              disabled={secondaryAction.disabled}
              isLoading={secondaryAction.isLoading}
              onClick={secondaryAction.onClick}
            >
              {secondaryAction.icon && (
                <span
                  aria-hidden="true"
                  className="
                    inline-flex shrink-0
                    items-center
                    [&_svg]:size-4
                  "
                >
                  {secondaryAction.icon}
                </span>
              )}

              {secondaryAction.label}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/* ==========================================
   Shared Preset Properties
========================================== */

type EmptyStatePresetProps = Omit<
  EmptyStateProps,
  "title" | "description" | "icon"
> & {
  title?: string;

  description?: string;
};

/* ==========================================
   No Mentors Found
========================================== */

export interface NoMentorsStateProps
  extends EmptyStatePresetProps {
  onClearFilters?: () => void;
}

export function NoMentorsState({
  title = "No mentors found",

  description =
    "Try adjusting your search or filters to find a mentor.",

  onClearFilters,

  primaryAction,

  ...props
}: NoMentorsStateProps) {
  return (
    <EmptyState
      {...props}
      title={title}
      description={description}
      icon={<Users strokeWidth={1.6} />}
      primaryAction={
        primaryAction ??
        (
          onClearFilters
            ? {
                label: "Clear filters",
                icon: <FilterX />,
                onClick: onClearFilters,
              }
            : undefined
        )
      }
    />
  );
}

/* ==========================================
   No Sessions
========================================== */

export type EmptySessionType =
  | "all"
  | "upcoming"
  | "pending"
  | "completed"
  | "cancelled";

const SESSION_MESSAGES: Record<
  EmptySessionType,
  {
    title: string;
    description: string;
  }
> = {
  all: {
    title: "No sessions yet",

    description:
      "Your mentorship sessions will appear here once they are scheduled.",
  },

  upcoming: {
    title: "No upcoming sessions",

    description:
      "You do not have any upcoming mentorship sessions.",
  },

  pending: {
    title: "No pending sessions",

    description:
      "There are no session requests awaiting a response.",
  },

  completed: {
    title: "No completed sessions",

    description:
      "Your completed mentorship sessions will appear here.",
  },

  cancelled: {
    title: "No cancelled sessions",

    description:
      "You do not have any cancelled mentorship sessions.",
  },
};

export interface NoSessionsStateProps
  extends EmptyStatePresetProps {
  sessionType?: EmptySessionType;

  onFindMentors?: () => void;
}

export function NoSessionsState({
  sessionType = "all",

  title,
  description,

  onFindMentors,

  primaryAction,

  ...props
}: NoSessionsStateProps) {
  const messages =
    SESSION_MESSAGES[sessionType];

  return (
    <EmptyState
      {...props}
      title={title ?? messages.title}
      description={
        description ?? messages.description
      }
      icon={<CalendarDays strokeWidth={1.6} />}
      primaryAction={
        primaryAction ??
        (
          onFindMentors
            ? {
                label: "Find a mentor",
                icon: <ArrowRight />,
                onClick: onFindMentors,
              }
            : undefined
        )
      }
    />
  );
}

/* ==========================================
   No Availability
========================================== */

export interface NoAvailabilityStateProps
  extends EmptyStatePresetProps {
  onAddAvailability?: () => void;
}

export function NoAvailabilityState({
  title = "No availability added",

  description =
    "Add your available time slots so students can book mentorship sessions.",

  onAddAvailability,

  primaryAction,

  ...props
}: NoAvailabilityStateProps) {
  return (
    <EmptyState
      {...props}
      title={title}
      description={description}
      icon={<CalendarClock strokeWidth={1.6} />}
      primaryAction={
        primaryAction ??
        (
          onAddAvailability
            ? {
                label: "Add availability",
                icon: <Plus />,
                onClick: onAddAvailability,
              }
            : undefined
        )
      }
    />
  );
}

/* ==========================================
   No Search Results
========================================== */

export interface NoSearchResultsStateProps
  extends EmptyStatePresetProps {
  query?: string;

  onClearSearch?: () => void;
}

export function NoSearchResultsState({
  query,

  title = "No results found",

  description,

  onClearSearch,

  primaryAction,

  ...props
}: NoSearchResultsStateProps) {
  const normalizedQuery =
    query?.trim() ?? "";

  const displayQuery =
    normalizedQuery.length > 80
      ? `${normalizedQuery.slice(0, 80)}...`
      : normalizedQuery;

  const defaultDescription =
    displayQuery
      ? `No results match "${displayQuery}". Try a different search.`
      : "Try changing your search or removing some filters.";

  return (
    <EmptyState
      {...props}
      title={title}
      description={
        description ?? defaultDescription
      }
      icon={<Search strokeWidth={1.6} />}
      primaryAction={
        primaryAction ??
        (
          onClearSearch
            ? {
                label: "Clear search",
                onClick: onClearSearch,
              }
            : undefined
        )
      }
    />
  );
}

/* ==========================================
   No Chat Messages
========================================== */

export function NoMessagesState({
  title = "No messages yet",

  description =
    "Messages exchanged during this session will appear here.",

  size = "sm",

  ...props
}: EmptyStatePresetProps) {
  return (
    <EmptyState
      {...props}
      title={title}
      description={description}
      size={size}
      icon={<MessageCircle strokeWidth={1.6} />}
    />
  );
}

/* ==========================================
   No Code Snapshots
========================================== */

export function NoCodeSnapshotsState({
  title = "No code snapshots yet",

  description =
    "Saved snapshots of your collaborative code will appear here.",

  size = "sm",

  ...props
}: EmptyStatePresetProps) {
  return (
    <EmptyState
      {...props}
      title={title}
      description={description}
      size={size}
      icon={<Code2 strokeWidth={1.6} />}
    />
  );
}

/* ==========================================
   No Files
========================================== */

export function NoFilesState({
  title = "No files available",

  description =
    "Available files will appear here.",

  ...props
}: EmptyStatePresetProps) {
  return (
    <EmptyState
      {...props}
      title={title}
      description={description}
      icon={<FolderOpen strokeWidth={1.6} />}
    />
  );
}

/* ==========================================
   No Activity
========================================== */

export function NoActivityState({
  title = "No recent activity",

  description =
    "Your recent activity will appear here.",

  size = "sm",

  ...props
}: EmptyStatePresetProps) {
  return (
    <EmptyState
      {...props}
      title={title}
      description={description}
      size={size}
      icon={<FileText strokeWidth={1.6} />}
    />
  );
}

/* ==========================================
   No Notifications
========================================== */

export function NoNotificationsState({
  title = "You're all caught up",

  description =
    "You do not have any notifications to display.",

  size = "sm",

  ...props
}: EmptyStatePresetProps) {
  return (
    <EmptyState
      {...props}
      title={title}
      description={description}
      size={size}
      icon={<Bell strokeWidth={1.6} />}
    />
  );
}

/* ==========================================
   Default Export
========================================== */

export default EmptyState;