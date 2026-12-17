
import type {
  HTMLAttributes,
  ReactNode,
} from "react";

import {
  Clock,
  CalendarCheck,
  PlayCircle,
  CheckCircle2,
  XCircle,
  Ban,
  TimerOff,
  GraduationCap,
  BookOpen,
} from "lucide-react";

import { cn } from "../../utils/cn";

/* ==========================================
   Badge Types
========================================== */

export type BadgeVariant =
  | "default"
  | "primary"
  | "secondary"
  | "success"
  | "warning"
  | "danger"
  | "info";

export type BadgeSize =
  | "sm"
  | "md"
  | "lg";

export type BadgeAppearance =
  | "soft"
  | "solid"
  | "outline";

/* ==========================================
   Badge Properties
========================================== */

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;

  size?: BadgeSize;

  appearance?: BadgeAppearance;

  icon?: ReactNode;

  dot?: boolean;

  pulse?: boolean;

  rounded?: boolean;
}

/* ==========================================
   Badge Size Styles
========================================== */

const SIZE_STYLES: Record<
  BadgeSize,
  string
> = {
  sm: [
    "min-h-5 px-2 py-0.5",
    "text-[10px] gap-1",
    "[&_svg]:size-3",
  ].join(" "),

  md: [
    "min-h-6 px-2.5 py-1",
    "text-xs gap-1.5",
    "[&_svg]:size-3.5",
  ].join(" "),

  lg: [
    "min-h-7 px-3 py-1",
    "text-sm gap-1.5",
    "[&_svg]:size-4",
  ].join(" "),
};

/* ==========================================
   Soft Badge Styles
========================================== */

const SOFT_STYLES: Record<
  BadgeVariant,
  string
> = {
  default: [
    "border-transparent",
    "bg-surface-secondary",
    "text-foreground",
  ].join(" "),

  primary: [
    "border-transparent",
    "bg-primary-soft text-primary",
  ].join(" "),

  secondary: [
    "border-transparent",
    "bg-surface-secondary",
    "text-muted-foreground",
  ].join(" "),

  success: [
    "border-transparent",
    "bg-success-soft text-success",
  ].join(" "),

  warning: [
    "border-transparent",
    "bg-warning-soft text-warning",
  ].join(" "),

  danger: [
    "border-transparent",
    "bg-danger-soft text-danger",
  ].join(" "),

  info: [
    "border-transparent",
    "bg-info-soft text-info",
  ].join(" "),
};

/* ==========================================
   Solid Badge Styles
========================================== */

const SOLID_STYLES: Record<
  BadgeVariant,
  string
> = {
  default: [
    "border-transparent",
    "bg-foreground text-background",
  ].join(" "),

  primary: [
    "border-transparent",
    "bg-primary text-primary-foreground",
  ].join(" "),

  secondary: [
    "border-transparent",
    "bg-muted-foreground text-background",
  ].join(" "),

  success: [
    "border-transparent",
    "bg-success text-white",
    "dark:text-[#101012]",
  ].join(" "),

  warning: [
    "border-transparent",
    "bg-warning text-white",
    "dark:text-[#101012]",
  ].join(" "),

  danger: [
    "border-transparent",
    "bg-danger text-white",
    "dark:text-[#101012]",
  ].join(" "),

  info: [
    "border-transparent",
    "bg-info text-white",
    "dark:text-[#101012]",
  ].join(" "),
};

/* ==========================================
   Outline Badge Styles
========================================== */

const OUTLINE_STYLES: Record<
  BadgeVariant,
  string
> = {
  default: [
    "border-border",
    "bg-transparent text-foreground",
  ].join(" "),

  primary: [
    "border-primary/40",
    "bg-transparent text-primary",
  ].join(" "),

  secondary: [
    "border-border",
    "bg-transparent text-muted-foreground",
  ].join(" "),

  success: [
    "border-success/40",
    "bg-transparent text-success",
  ].join(" "),

  warning: [
    "border-warning/40",
    "bg-transparent text-warning",
  ].join(" "),

  danger: [
    "border-danger/40",
    "bg-transparent text-danger",
  ].join(" "),

  info: [
    "border-info/40",
    "bg-transparent text-info",
  ].join(" "),
};

/* ==========================================
   Badge Appearance Configuration
========================================== */

const APPEARANCE_STYLES = {
  soft: SOFT_STYLES,

  solid: SOLID_STYLES,

  outline: OUTLINE_STYLES,
} as const;

/* ==========================================
   Badge Component
========================================== */

export function Badge({
  children,
  variant = "default",
  size = "md",
  appearance = "soft",

  icon,
  dot = false,
  pulse = false,
  rounded = true,

  className,
  ...props
}: BadgeProps) {
  return (
    <span
      {...props}
      className={cn(
        "inline-flex w-fit max-w-full",
        "shrink-0 items-center justify-center",
        "whitespace-nowrap border",
        "font-medium leading-none",
        "transition-smooth",

        rounded
          ? "rounded-full"
          : "rounded-md",

        SIZE_STYLES[size],

        APPEARANCE_STYLES[appearance][variant],

        className,
      )}
    >
      {/* Status Dot */}

      {dot && (
        <span
          aria-hidden="true"
          className="
            relative inline-flex size-2
            shrink-0
          "
        >
          {pulse && (
            <span
              className="
                absolute inset-0
                animate-ping rounded-full
                bg-current opacity-60
                motion-reduce:animate-none
              "
            />
          )}

          <span
            className="
              relative size-2
              rounded-full bg-current
            "
          />
        </span>
      )}

      {/* Badge Icon */}

      {icon != null && (
        <span
          aria-hidden="true"
          className="
            inline-flex shrink-0
            items-center justify-center
          "
        >
          {icon}
        </span>
      )}

      {/* Badge Content */}

      {children}
    </span>
  );
}

/* ==========================================
   Session Status Types

   Matches backend session status values.
========================================== */

export type SessionBadgeStatus =
  | "pending"
  | "confirmed"
  | "in_progress"
  | "completed"
  | "rejected"
  | "cancelled"
  | "expired";

/* ==========================================
   Session Status Configuration
========================================== */

const SESSION_STATUS_CONFIG = {
  pending: {
    label: "Pending",
    variant: "warning",
    icon: Clock,
  },

  confirmed: {
    label: "Confirmed",
    variant: "primary",
    icon: CalendarCheck,
  },

  in_progress: {
    label: "In Progress",
    variant: "success",
    icon: PlayCircle,
  },

  completed: {
    label: "Completed",
    variant: "success",
    icon: CheckCircle2,
  },

  rejected: {
    label: "Rejected",
    variant: "danger",
    icon: XCircle,
  },

  cancelled: {
    label: "Cancelled",
    variant: "danger",
    icon: Ban,
  },

  expired: {
    label: "Expired",
    variant: "secondary",
    icon: TimerOff,
  },
} as const;

/* ==========================================
   Session Status Validation
========================================== */

export function isSessionBadgeStatus(
  value: unknown,
): value is SessionBadgeStatus {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(
      SESSION_STATUS_CONFIG,
      value,
    )
  );
}

/* ==========================================
   Session Status Badge Properties
========================================== */

export interface SessionStatusBadgeProps
  extends Omit<
    BadgeProps,
    | "children"
    | "variant"
    | "icon"
    | "dot"
    | "pulse"
  > {
  status: string;

  showIcon?: boolean;

  animate?: boolean;
}

/* ==========================================
   Session Status Badge Component
========================================== */

export function SessionStatusBadge({
  status,
  showIcon = true,
  animate = false,
  ...props
}: SessionStatusBadgeProps) {
  /* Unknown Backend Status Fallback */

  if (!isSessionBadgeStatus(status)) {
    return (
      <Badge
        {...props}
        variant="secondary"
      >
        Unknown status
      </Badge>
    );
  }

  const config =
    SESSION_STATUS_CONFIG[status];

  const Icon = config.icon;

  const isLive =
    status === "in_progress";

  return (
    <Badge
      {...props}
      variant={config.variant}
      icon={
        showIcon && !(isLive && animate)
          ? <Icon />
          : undefined
      }
      dot={isLive && animate}
      pulse={isLive && animate}
    >
      {config.label}
    </Badge>
  );
}

/* ==========================================
   User Role Badge Properties
========================================== */

export interface UserRoleBadgeProps
  extends Omit<
    BadgeProps,
    "children" | "variant" | "icon"
  > {
  role: string;

  showIcon?: boolean;
}

/* ==========================================
   User Role Badge Component
========================================== */

export function UserRoleBadge({
  role,
  showIcon = true,
  ...props
}: UserRoleBadgeProps) {
  if (role === "mentor") {
    return (
      <Badge
        {...props}
        variant="primary"
        icon={
          showIcon
            ? <GraduationCap />
            : undefined
        }
      >
        Mentor
      </Badge>
    );
  }

  if (role === "student") {
    return (
      <Badge
        {...props}
        variant="info"
        icon={
          showIcon
            ? <BookOpen />
            : undefined
        }
      >
        Student
      </Badge>
    );
  }

  return (
    <Badge
      {...props}
      variant="secondary"
    >
      Unknown role
    </Badge>
  );
}

/* ==========================================
   Default Export
========================================== */

export default Badge;