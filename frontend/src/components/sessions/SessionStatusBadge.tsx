import {
  Clock,
  CalendarCheck,
  Radio,
  CheckCircle2,
  XCircle,
  Ban,
  TimerOff,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import {
  getSessionStatusLabel,
} from "../../types/session";

import type {
  SessionStatus,
} from "../../types/session";

import { cn } from "../../utils/cn";

interface SessionStatusBadgeProps {
  status: SessionStatus;
  size?: "sm" | "md";
  className?: string;
}

const STATUS_CONFIG: Record<
  SessionStatus,
  {
    icon: LucideIcon;
    styles: string;
  }
> = {
  pending: {
    icon: Clock,
    styles:
      "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20",
  },

  confirmed: {
    icon: CalendarCheck,
    styles:
      "bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20",
  },

  in_progress: {
    icon: Radio,
    styles:
      "bg-violet-500/10 text-violet-600 dark:text-violet-400 border-violet-500/20",
  },

  completed: {
    icon: CheckCircle2,
    styles:
      "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20",
  },

  rejected: {
    icon: XCircle,
    styles:
      "bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20",
  },

  cancelled: {
    icon: Ban,
    styles:
      "bg-surface-secondary text-muted-foreground border-border",
  },

  expired: {
    icon: TimerOff,
    styles:
      "bg-surface-secondary text-muted-foreground border-border",
  },
};

export function SessionStatusBadge({
  status,
  size = "sm",
  className,
}: SessionStatusBadgeProps) {
  const config = STATUS_CONFIG[status];

  const Icon = config?.icon ?? Clock;

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5",
        "rounded-full border font-medium",
        "whitespace-nowrap",
        size === "sm"
          ? "px-2.5 py-1 text-xs"
          : "px-3 py-1.5 text-sm",
        config?.styles ??
          "border-border bg-surface-secondary text-muted-foreground",
        className,
      )}
    >
      <Icon
        size={size === "sm" ? 13 : 15}
        aria-hidden="true"
        className={cn(
          status === "in_progress" &&
            "animate-pulse motion-reduce:animate-none",
        )}
      />

      {getSessionStatusLabel(status)}
    </span>
  );
}

export default SessionStatusBadge;