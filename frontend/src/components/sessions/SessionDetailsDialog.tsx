/**
 * Mentor Student Platform
 * Shared Session Details Dialog
 */

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  X,
  CalendarDays,
  Clock,
  Code2,
  UserRound,
  History,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Ban,
  Video,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  FileText,
  Loader2,
} from "lucide-react";

import type {
  SessionManagementData,
  SessionManagementAction,
} from "../../hooks/useSessionManagement";

import type {
  SessionParticipantResponse,
  SessionEventDetailResponse,
} from "../../types/session";

import {
  getProgrammingLanguageLabel,
  getSessionEventLabel,
  getSessionStatusLabel,
} from "../../types/session";

import SessionStatusBadge from "./SessionStatusBadge";

import SessionActionDialog from "./SessionActionDialog";

import { cn } from "../../utils/cn";

// ============================================================
// TYPES
// ============================================================

interface SessionDetailsDialogProps {
  management: SessionManagementData;

  workspaceEnabled?: boolean;

  onJoinSession?: (
    sessionId: string,
  ) => void;
}

type DetailsTab =
  | "overview"
  | "activity";

// ============================================================
// SHARED STYLES
// ============================================================

const SECONDARY_BUTTON = cn(
  "inline-flex min-h-10 items-center justify-center gap-2",
  "rounded-control border border-border",
  "bg-surface px-3 py-2",
  "text-sm font-medium text-foreground",
  "transition-smooth hover:bg-surface-hover",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

// ============================================================
// DATE AND TIME FORMATTERS
// ============================================================

function formatDateTime(
  value?: string | null,
): string {
  if (!value) {
    return "Not available";
  }

  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Not available";
  }

  return new Intl.DateTimeFormat(
    undefined,
    {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    },
  ).format(date);
}

function formatDuration(
  minutes?: number | null,
): string {
  if (
    minutes === null ||
    minutes === undefined ||
    !Number.isFinite(minutes) ||
    minutes < 0
  ) {
    return "Not available";
  }

  const hours =
    Math.floor(minutes / 60);

  const remaining =
    Math.round(minutes % 60);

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
      .map((part) =>
        part[0]?.toUpperCase(),
      )
      .join("") || "U"
  );
}

// ============================================================
// LOADING SKELETON
// ============================================================

export function SessionDetailsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading session details"
      className="animate-pulse space-y-5 motion-reduce:animate-none"
    >
      <div className="h-8 w-3/4 rounded bg-surface-secondary" />

      <div className="h-6 w-28 rounded-full bg-surface-secondary" />

      <div className="h-24 rounded-panel bg-surface-secondary" />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="h-28 rounded-panel bg-surface-secondary" />

        <div className="h-28 rounded-panel bg-surface-secondary" />
      </div>

      <div className="h-32 rounded-panel bg-surface-secondary" />

      <div className="h-11 rounded-control bg-surface-secondary" />
    </div>
  );
}

// ============================================================
// PARTICIPANT CARD
// ============================================================

function ParticipantCard({
  participant,
  isCurrentUser,
}: {
  participant: SessionParticipantResponse;

  isCurrentUser: boolean;
}) {
  const [failedAvatar, setFailedAvatar] =
    useState<string | null>(null);

  const avatar =
    participant.avatar_url ?? null;

  return (
    <div className="flex min-w-0 items-center gap-3 rounded-panel border border-border bg-surface p-4">
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-linear-to-br from-blue-500 to-indigo-600 text-sm font-semibold text-white">
        {avatar &&
        failedAvatar !== avatar ? (
          <img
            src={avatar}
            alt=""
            className="size-full object-cover"
            onError={() =>
              setFailedAvatar(avatar)
            }
          />
        ) : (
          getInitials(
            participant.full_name,
          )
        )}
      </div>

      <div className="min-w-0">
        <p className="break-words text-sm font-semibold text-foreground">
          {participant.full_name}

          {isCurrentUser && (
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              (You)
            </span>
          )}
        </p>

        <p className="mt-1 text-xs capitalize text-muted-foreground">
          {participant.role}
        </p>
      </div>
    </div>
  );
}

// ============================================================
// INFORMATION ITEM
// ============================================================

function InformationItem({
  label,
  value,
}: {
  label: string;

  value: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted-foreground">
        {label}
      </p>

      <p className="mt-1 break-words text-sm font-medium text-foreground">
        {value}
      </p>
    </div>
  );
}

// ============================================================
// SESSION ACTIVITY ITEM
// ============================================================

function SessionActivityItem({
  event,
}: {
  event: SessionEventDetailResponse;
}) {
  return (
    <article className="relative flex gap-3">
      <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/15 bg-primary-soft text-primary">
        <History size={16} />
      </div>

      <div className="min-w-0 flex-1 rounded-panel border border-border bg-surface p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">
            {getSessionEventLabel(
              event.event_type,
            )}
          </p>

          <span className="text-xs text-muted-foreground">
            {formatDateTime(
              event.created_at,
            )}
          </span>
        </div>

        {event.actor && (
          <p className="mt-2 break-words text-xs text-muted-foreground">
            By {event.actor.full_name}
          </p>
        )}

        {event.previous_status &&
          event.new_status && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <SessionStatusBadge
                status={event.previous_status}
              />

              <ChevronRight
                size={14}
                className="text-muted-foreground"
              />

              <SessionStatusBadge
                status={event.new_status}
              />
            </div>
          )}
      </div>
    </article>
  );
}

// ============================================================
// SESSION ACTIVITY HISTORY
// ============================================================

function SessionActivity({
  management,
}: {
  management: SessionManagementData;
}) {
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold text-foreground">
            Session Activity
          </h3>

          <p className="mt-1 text-xs text-muted-foreground">
            {management.totalEvents === null
              ? "Session activity history"
              : `${management.totalEvents} recorded events`}
          </p>
        </div>

        <button
          type="button"
          disabled={
            management.isEventsFetching ||
            management.isMutating
          }
          onClick={() =>
            void management.refreshSessionEvents()
          }
          className={SECONDARY_BUTTON}
        >
          <RefreshCw
            size={15}
            className={cn(
              management.isEventsFetching &&
                "animate-spin motion-reduce:animate-none",
            )}
          />

          Refresh
        </button>
      </div>

      {management.isEventsLoading ? (
        <div
          role="status"
          className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground"
        >
          <Loader2
            size={18}
            className="animate-spin"
          />

          Loading activity...
        </div>
      ) : management.isEventsError ? (
        <div
          role="alert"
          className="rounded-panel bg-danger-soft p-4 text-sm text-danger"
        >
          {management.eventsError?.message ||
            "Unable to load session activity."}
        </div>
      ) : management.sessionEvents.length === 0 ? (
        <div className="rounded-panel border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No activity recorded yet.
        </div>
      ) : (
        <div className="space-y-3">
          {management.sessionEvents.map(
            (event) => (
              <SessionActivityItem
                key={event.id}
                event={event}
              />
            ),
          )}
        </div>
      )}

      {management.totalEventPages !== null &&
        management.totalEventPages > 1 && (
          <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
            <button
              type="button"
              aria-label="Previous activity page"
              disabled={
                !management.hasPreviousEventPage ||
                management.isEventsFetching
              }
              onClick={() =>
                management.setEventsPage(
                  management.eventsPage - 1,
                )
              }
              className={SECONDARY_BUTTON}
            >
              <ChevronLeft size={17} />
            </button>

            <span className="text-sm text-muted-foreground">
              Page {management.eventsPage}
              {" of "}
              {management.totalEventPages}
            </span>

            <button
              type="button"
              aria-label="Next activity page"
              disabled={
                !management.hasNextEventPage ||
                management.isEventsFetching
              }
              onClick={() =>
                management.setEventsPage(
                  management.eventsPage + 1,
                )
              }
              className={SECONDARY_BUTTON}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        )}
    </section>
  );
}

// ============================================================
// SESSION OVERVIEW
// ============================================================

function SessionOverview({
  management,
}: {
  management: SessionManagementData;
}) {
  const session =
    management.selectedSession;

  if (!session) {
    return null;
  }

  return (
    <div className="space-y-5">
      {/* Description */}

      <section className="rounded-panel border border-border bg-surface p-4">
        <div className="flex items-center gap-2">
          <FileText
            size={18}
            className="text-primary"
          />

          <h3 className="font-semibold text-foreground">
            Session Description
          </h3>
        </div>

        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-muted-foreground">
          {session.description?.trim() ||
            "No description provided."}
        </p>
      </section>

      {/* Participants */}

      <section>
        <div className="mb-3 flex items-center gap-2">
          <UserRound
            size={18}
            className="text-primary"
          />

          <h3 className="font-semibold text-foreground">
            Participants
          </h3>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <ParticipantCard
            participant={session.mentor}
            isCurrentUser={
              session.mentor.id ===
              management.userId
            }
          />

          <ParticipantCard
            participant={session.student}
            isCurrentUser={
              session.student.id ===
              management.userId
            }
          />
        </div>
      </section>

      {/* Schedule */}

      <section className="rounded-panel border border-border bg-surface p-4">
        <div className="mb-4 flex items-center gap-2">
          <CalendarDays
            size={18}
            className="text-primary"
          />

          <h3 className="font-semibold text-foreground">
            Session Schedule
          </h3>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <InformationItem
            label="Scheduled Start"
            value={formatDateTime(
              session.scheduled_start,
            )}
          />

          <InformationItem
            label="Scheduled End"
            value={formatDateTime(
              session.scheduled_end,
            )}
          />

          <InformationItem
            label="Scheduled Duration"
            value={formatDuration(
              session.duration_minutes,
            )}
          />

          <InformationItem
            label="Timezone"
            value={
              Intl.DateTimeFormat()
                .resolvedOptions()
                .timeZone || "Local time"
            }
          />
        </div>
      </section>

      {/* Session metadata */}

      <section className="rounded-panel border border-border bg-surface p-4">
        <div className="mb-4 flex items-center gap-2">
          <Code2
            size={18}
            className="text-primary"
          />

          <h3 className="font-semibold text-foreground">
            Session Information
          </h3>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <InformationItem
            label="Programming Language"
            value={getProgrammingLanguageLabel(
              session.programming_language,
            )}
          />

          <InformationItem
            label="Current Status"
            value={getSessionStatusLabel(
              session.status,
            )}
          />

          <InformationItem
            label="Booked On"
            value={formatDateTime(
              session.created_at,
            )}
          />

          <InformationItem
            label="Last Updated"
            value={formatDateTime(
              session.updated_at,
            )}
          />
        </div>
      </section>

      {/* Actual session duration */}

      {(session.actual_start ||
        session.actual_end) && (
        <section className="rounded-panel border border-border bg-surface p-4">
          <div className="mb-4 flex items-center gap-2">
            <Clock
              size={18}
              className="text-primary"
            />

            <h3 className="font-semibold text-foreground">
              Actual Session Time
            </h3>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <InformationItem
              label="Actual Start"
              value={formatDateTime(
                session.actual_start,
              )}
            />

            <InformationItem
              label="Actual End"
              value={formatDateTime(
                session.actual_end,
              )}
            />

            <InformationItem
              label="Actual Duration"
              value={formatDuration(
                session.actual_duration_minutes,
              )}
            />
          </div>
        </section>
      )}

      {/* Cancellation information */}

      {(session.status === "cancelled" ||
        session.status === "rejected") &&
        session.cancellation_reason && (
          <section className="rounded-panel border border-danger/20 bg-danger-soft p-4">
            <h3 className="text-sm font-semibold text-danger">
              {session.status === "rejected"
                ? "Rejection Reason"
                : "Cancellation Reason"}
            </h3>

            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground">
              {session.cancellation_reason}
            </p>
          </section>
        )}
    </div>
  );
}

// ============================================================
// SESSION ACTIONS
// ============================================================

function SessionActions({
  management,
  workspaceEnabled,
  onJoinSession,
  onAction,
}: {
  management: SessionManagementData;

  workspaceEnabled: boolean;

  onJoinSession?: (
    sessionId: string,
  ) => void;

  onAction: (
    action: SessionManagementAction,
  ) => void;
}) {
  const session =
    management.selectedSession;

  if (!session) {
    return null;
  }

  const disabled =
    !management.isEnabled ||
    management.isMutating ||
    management.isAccessLoading ||
    management.isAccessFetching ||
    management.isAccessError ||
    management.isSessionDetailError;

  return (
    <section className="space-y-3">
      <div className="flex items-center gap-2">
        <ShieldCheck
          size={17}
          className="text-primary"
        />

        <h3 className="text-sm font-semibold text-foreground">
          Session Actions
        </h3>
      </div>

      {management.isAccessLoading ? (
        <p className="text-sm text-muted-foreground">
          Checking session permissions...
        </p>
      ) : management.isAccessError ? (
        <div className="space-y-3">
          <p
            role="alert"
            className="text-sm text-danger"
          >
            {management.accessError?.message ||
              "Unable to verify permissions."}
          </p>

          <button
            type="button"
            disabled={management.isMutating}
            onClick={() =>
              void management.refreshSessionDetails()
            }
            className={SECONDARY_BUTTON}
          >
            <RefreshCw size={15} />

            Retry
          </button>
        </div>
      ) : (
        <>
          {management.sessionAccess?.message && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {management.sessionAccess.message}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            {management.canAccept && (
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  onAction("accept")
                }
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-smooth hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 size={17} />

                Accept Request
              </button>
            )}

            {management.canReject && (
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  onAction("reject")
                }
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-danger-soft px-4 py-2.5 text-sm font-semibold text-danger transition-smooth hover:bg-red-500/15 disabled:opacity-50"
              >
                <XCircle size={17} />

                Reject Request
              </button>
            )}

            {management.canCancel && (
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  onAction("cancel")
                }
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-danger/20 bg-danger-soft px-4 py-2.5 text-sm font-semibold text-danger transition-smooth hover:bg-red-500/15 disabled:opacity-50"
              >
                <Ban size={17} />

                Cancel Session
              </button>
            )}

            {management.canJoin && (
              <button
                type="button"
                disabled={
                  disabled ||
                  !workspaceEnabled ||
                  !onJoinSession
                }
                onClick={() =>
                  onJoinSession?.(session.id)
                }
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-smooth hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Video size={17} />

                Join Session
              </button>
            )}
          </div>

          {management.canJoin &&
            !workspaceEnabled && (
              <p className="text-xs text-muted-foreground">
                Live session workspace is
                coming soon.
              </p>
            )}

          {!management.canAccept &&
            !management.canReject &&
            !management.canCancel &&
            !management.canJoin && (
              <p className="text-sm text-muted-foreground">
                No session actions are
                currently available.
              </p>
            )}
        </>
      )}
    </section>
  );
}

// ============================================================
// INNER NATIVE DIALOG
// ============================================================

function SessionDetailsDialogContent({
  management,
  workspaceEnabled = false,
  onJoinSession,
}: SessionDetailsDialogProps) {
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const contentRef =
    useRef<HTMLDivElement>(null);

  const [tab, setTab] =
    useState<DetailsTab>("overview");

  const [action, setAction] =
    useState<SessionManagementAction | null>(
      null,
    );

  const session =
    management.selectedSession;

  const busy =
    management.isMutating;

  // ==========================================================
  // NATIVE DIALOG LIFECYCLE
  // ==========================================================

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    const previousFocus =
      document.activeElement;

    const previousOverflow =
      document.body.style.overflow;

    if (!dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow =
      "hidden";

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      document.body.style.overflow =
        previousOverflow;

      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, []);

  // ==========================================================
  // RESET SCROLL WHEN CONTENT CHANGES
  // ==========================================================

  useEffect(() => {
    contentRef.current?.scrollTo({
      top: 0,
      behavior: "instant",
    });
  }, [tab, action]);

  // ==========================================================
  // CLOSE HANDLER
  // ==========================================================

  function handleClose(): void {
    if (busy) {
      return;
    }

    if (action) {
      setAction(null);

      return;
    }

    management.closeSessionDetails();
  }

  // ==========================================================
  // OPEN ACTION CONFIRMATION
  // ==========================================================

  function handleAction(
    nextAction: SessionManagementAction,
  ): void {
    if (
      busy ||
      !session ||
      management.isAccessError ||
      management.isAccessFetching ||
      management.isSessionDetailError
    ) {
      return;
    }

    const allowed =
      nextAction === "accept"
        ? management.canAccept
        : nextAction === "reject"
          ? management.canReject
          : management.canCancel;

    if (!allowed) {
      return;
    }

    management.resetMutationErrors();

    setAction(nextAction);
  }

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="session-details-title"
      onCancel={(event) => {
        event.preventDefault();

        handleClose();
      }}
      className={cn(
        "fixed inset-0 m-auto",
        "w-[calc(100%-1.5rem)] max-w-3xl",
        "max-h-[90dvh] overflow-hidden",
        "rounded-window border border-border",
        "bg-surface text-foreground",
        "p-0 shadow-floating",
        "backdrop:bg-black/45",
        "backdrop:backdrop-blur-sm",
      )}
    >
      <div className="flex max-h-[90dvh] min-h-0 flex-col">
        {/* Dialog header */}

        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-panel bg-primary-soft text-primary">
              <Video size={20} />
            </div>

            <div className="min-w-0">
              <h2
                id="session-details-title"
                className="truncate text-base font-semibold text-foreground"
              >
                {action
                  ? "Confirm Session Action"
                  : "Session Details"}
              </h2>

              <p className="mt-0.5 text-xs text-muted-foreground">
                Mentor Student Platform
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close session details"
            disabled={busy}
            onClick={handleClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-secondary text-muted-foreground transition-smooth hover:bg-surface-hover hover:text-foreground disabled:opacity-50"
          >
            <X size={19} />
          </button>
        </header>

        {/* Scrollable content */}

        <div
          ref={contentRef}
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6"
        >
          {management.isSessionDetailLoading ? (
            <SessionDetailsSkeleton />
          ) : !session ? (
            <div
              role="alert"
              className="space-y-4 py-10 text-center"
            >
              <div className="mx-auto flex size-16 items-center justify-center rounded-window bg-danger-soft text-danger">
                <AlertCircle size={30} />
              </div>

              <h3 className="font-semibold text-foreground">
                Unable to Load Session
              </h3>

              <p className="text-sm text-muted-foreground">
                {management.sessionDetailError
                  ?.message ||
                  "Session details are unavailable."}
              </p>

              <button
                type="button"
                onClick={() =>
                  void management.refreshSessionDetails()
                }
                className={SECONDARY_BUTTON}
              >
                <RefreshCw size={16} />

                Try Again
              </button>
            </div>
          ) : action ? (
            <SessionActionDialog
              key={`${session.id}:${action}`}
              session={session}
              action={action}
              isSubmitting={busy}
              onClose={() =>
                setAction(null)
              }
              onConfirm={
                management.performSessionAction
              }
            />
          ) : (
            <div className="space-y-5">
              {/* Session heading */}

              <div className="rounded-window border border-border bg-surface-secondary/50 p-5">
                <SessionStatusBadge
                  status={session.status}
                  size="md"
                />

                <h2 className="mt-4 break-words text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                  {session.title}
                </h2>

                <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Code2 size={15} />

                    {getProgrammingLanguageLabel(
                      session.programming_language,
                    )}
                  </span>

                  <span className="inline-flex items-center gap-1.5">
                    <Clock size={15} />

                    {formatDuration(
                      session.duration_minutes,
                    )}
                  </span>
                </div>
              </div>

              {/* Cached details warning */}

              {management.isSessionDetailError && (
                <div
                  role="alert"
                  className="rounded-panel bg-warning-soft p-3 text-sm text-warning"
                >
                  Unable to refresh session
                  details. Previously loaded
                  information is displayed.
                </div>
              )}

              {/* Navigation tabs */}

              <div
                role="group"
                aria-label="Session detail sections"
                className="grid grid-cols-2 gap-1 rounded-panel bg-surface-secondary p-1"
              >
                <button
                  type="button"
                  aria-pressed={tab === "overview"}
                  onClick={() =>
                    setTab("overview")
                  }
                  className={cn(
                    "flex min-h-10 items-center justify-center gap-2 rounded-control px-3 text-sm font-medium transition-smooth",
                    tab === "overview"
                      ? "bg-surface text-primary shadow-soft"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <FileText size={16} />

                  Overview
                </button>

                <button
                  type="button"
                  aria-pressed={tab === "activity"}
                  onClick={() =>
                    setTab("activity")
                  }
                  className={cn(
                    "flex min-h-10 items-center justify-center gap-2 rounded-control px-3 text-sm font-medium transition-smooth",
                    tab === "activity"
                      ? "bg-surface text-primary shadow-soft"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <History size={16} />

                  Activity
                </button>
              </div>

              {/* Selected content */}

              {tab === "overview" ? (
                <SessionOverview
                  management={management}
                />
              ) : (
                <SessionActivity
                  management={management}
                />
              )}
            </div>
          )}
        </div>

        {/* Permission-controlled footer */}

        {!action && session && (
          <footer className="shrink-0 border-t border-border bg-surface px-4 py-4 sm:px-6">
            <SessionActions
              management={management}
              workspaceEnabled={
                workspaceEnabled
              }
              onJoinSession={onJoinSession}
              onAction={handleAction}
            />
          </footer>
        )}
      </div>
    </dialog>
  );
}

// ============================================================
// PUBLIC SESSION DETAILS COMPONENT
// ============================================================

export function SessionDetailsDialog(
  props: SessionDetailsDialogProps,
) {
  const { management } = props;

  if (
    !management.isEnabled ||
    !management.isSessionDetailsOpen ||
    !management.selectedSessionId
  ) {
    return null;
  }

  return (
    <SessionDetailsDialogContent
      key={`${management.userId}:${management.selectedSessionId}`}
      {...props}
    />
  );
}

export default SessionDetailsDialog;