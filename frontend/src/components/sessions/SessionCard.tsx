import { useState } from "react";

import {
  CalendarDays,
  Clock,
  Code2,
  ChevronRight,
  Video,
  UserRound,
} from "lucide-react";

import type {
  SessionDetailResponse,
  SessionParticipantRole,
} from "../../types/session";

import {
  getProgrammingLanguageLabel,
} from "../../types/session";

import SessionStatusBadge from "./SessionStatusBadge";

import { cn } from "../../utils/cn";

// ============================================================
// TYPES
// ============================================================

interface SessionCardProps {
  session: SessionDetailResponse;

  role: SessionParticipantRole;

  disabled?: boolean;

  onViewDetails: (sessionId: string) => void;

  className?: string;
}

// ============================================================
// FORMATTERS
// ============================================================

function formatDate(value: string): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Date unavailable";
  }

  return new Intl.DateTimeFormat(
    undefined,
    {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    },
  ).format(date);
}

function formatTime(value: string): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "--";
  }

  return new Intl.DateTimeFormat(
    undefined,
    {
      hour: "numeric",
      minute: "2-digit",
    },
  ).format(date);
}

function formatDuration(minutes: number): string {
  if (
    !Number.isFinite(minutes) ||
    minutes <= 0
  ) {
    return "Duration unavailable";
  }

  const hours = Math.floor(minutes / 60);

  const remaining = minutes % 60;

  if (hours === 0) {
    return `${remaining} min`;
  }

  if (remaining === 0) {
    return `${hours} hr`;
  }

  return `${hours} hr ${remaining} min`;
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U"
  );
}

// ============================================================
// SESSION CARD
// ============================================================

export function SessionCard({
  session,
  role,
  disabled = false,
  onViewDetails,
  className,
}: SessionCardProps) {
  const participant =
    role === "mentor"
      ? session.student
      : session.mentor;

  const participantRole =
    role === "mentor"
      ? "Student"
      : "Mentor";

  const [failedAvatar, setFailedAvatar] =
    useState<string | null>(null);

  const avatarUrl =
    participant.avatar_url ?? null;

  const showAvatar =
    Boolean(avatarUrl) &&
    failedAvatar !== avatarUrl;

  return (
    <article
      className={cn(
        "group relative flex min-w-0 flex-col",
        "overflow-hidden rounded-window",
        "border border-border bg-surface",
        "shadow-soft transition-smooth",
        "hover:border-primary/30 hover:shadow-card",
        className,
      )}
    >
      {/* Card header */}

      <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
        <div
          className={cn(
            "flex size-12 shrink-0 items-center justify-center",
            "rounded-panel bg-primary-soft text-primary",
          )}
        >
          <Video size={23} strokeWidth={1.7} />
        </div>

        <SessionStatusBadge
          status={session.status}
        />
      </div>

      {/* Session information */}

      <div className="min-w-0 flex-1 px-4 pb-4 sm:px-5">
        <h3
          className="line-clamp-2 break-words text-lg font-semibold tracking-tight text-foreground"
          title={session.title}
        >
          {session.title}
        </h3>

        <p className="mt-2 line-clamp-2 min-h-10 break-words text-sm leading-relaxed text-muted-foreground">
          {session.description?.trim() ||
            "No session description provided."}
        </p>

        {/* Programming language */}

        <div className="mt-4 flex flex-wrap gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5",
              "rounded-full border border-border",
              "bg-surface-secondary px-2.5 py-1",
              "text-xs font-medium text-foreground",
            )}
          >
            <Code2 size={14} />

            {getProgrammingLanguageLabel(
              session.programming_language,
            )}
          </span>
        </div>

        {/* Participant */}

        <div className="mt-5 flex min-w-0 items-center gap-3">
          <div
            className={cn(
              "flex size-10 shrink-0 items-center justify-center",
              "overflow-hidden rounded-full",
              "bg-linear-to-br from-blue-500 to-indigo-600",
              "text-xs font-semibold text-white",
            )}
          >
            {showAvatar && avatarUrl ? (
              <img
                src={avatarUrl}
                alt=""
                loading="lazy"
                className="size-full object-cover"
                onError={() =>
                  setFailedAvatar(avatarUrl)
                }
              />
            ) : (
              getInitials(participant.full_name)
            )}
          </div>

          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {participant.full_name}
            </p>

            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
              <UserRound size={12} />

              {participantRole}
            </p>
          </div>
        </div>

        {/* Schedule */}

        <div className="mt-5 space-y-3 rounded-panel border border-border bg-surface-secondary/60 p-3.5">
          <div className="flex items-center gap-2.5">
            <CalendarDays
              size={17}
              className="shrink-0 text-primary"
            />

            <span className="text-sm font-medium text-foreground">
              {formatDate(
                session.scheduled_start,
              )}
            </span>
          </div>

          <div className="flex items-start gap-2.5">
            <Clock
              size={17}
              className="mt-0.5 shrink-0 text-primary"
            />

            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">
                {formatTime(
                  session.scheduled_start,
                )}

                {" – "}

                {formatTime(
                  session.scheduled_end,
                )}
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                {formatDuration(
                  session.duration_minutes,
                )}

                {" · Local time"}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}

      <div className="border-t border-border p-4 sm:px-5">
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onViewDetails(session.id)
          }
          className={cn(
            "flex min-h-11 w-full items-center justify-between",
            "rounded-control bg-primary-soft px-4 py-2.5",
            "text-sm font-semibold text-primary",
            "transition-smooth hover:bg-primary hover:text-primary-foreground",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        >
          View Session Details

          <ChevronRight
            size={17}
            className="transition-transform group-hover:translate-x-0.5"
          />
        </button>
      </div>
    </article>
  );
}

export default SessionCard;