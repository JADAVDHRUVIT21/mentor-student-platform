/**
 * Mentor Student Platform
 * Mentor Pending Session Requests
 */

import {
  useEffect,
  useRef,
  useState,
} from "react";

import {
  ArrowRight,
  CalendarDays,
  Clock3,
  Code2,
  CheckCircle2,
  XCircle,
  Inbox,
  AlertCircle,
  RefreshCw,
  LoaderCircle,
  X,
} from "lucide-react";

import { Link } from "react-router-dom";

import { toast } from "sonner";

import {
  SESSION_STATUS,
  SESSION_VALIDATION,
  getProgrammingLanguageLabel,
} from "../../types/session";

import type {
  SessionDetailResponse,
  SessionActionResponse,
  SessionRejectRequest,
} from "../../types/session";

import { APP_ROUTES } from "../../config/navigation";

import {
  getAuthGeneration,
  isLogoutInProgress,
} from "../../stores/authStore";

import { normalizeApiError } from "../../utils/apiError";

import { cn } from "../../utils/cn";

// ============================================================
// COMPONENT PROPS
// ============================================================

export interface MentorPendingRequestsProps {
  requests: readonly SessionDetailResponse[];

  total?: number | null;

  hasMore?: boolean;

  isLoading?: boolean;

  isFetching?: boolean;

  isError?: boolean;

  errorMessage?: string | null;

  isUpdatingSession?: boolean;

  acceptingSessionId?: string | null;

  rejectingSessionId?: string | null;

  onAccept: (
    sessionId: string,
  ) => Promise<SessionActionResponse>;

  onReject: (
    sessionId: string,
    payload?: SessionRejectRequest | null,
  ) => Promise<SessionActionResponse>;

  onRetry?: () => void | Promise<void>;

  className?: string;
}

// ============================================================
// ACTION TYPES
// ============================================================

type RequestAction = "accept" | "reject";

interface SelectedRequestAction {
  action: RequestAction;
  session: SessionDetailResponse;
}

// ============================================================
// DATE FORMATTERS
// ============================================================

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
});

// ============================================================
// DATE UTILITIES
// ============================================================

function formatDate(value: string): string {
  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : dateFormatter.format(date);
}

function formatTimeRange(
  startValue: string,
  endValue: string,
): string {
  const start = new Date(startValue);
  const end = new Date(endValue);

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime())
  ) {
    return "Time unavailable";
  }

  const sameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();

  if (!sameDay) {
    return (
      `${dateFormatter.format(start)}, ` +
      `${timeFormatter.format(start)} – ` +
      `${dateFormatter.format(end)}, ` +
      `${timeFormatter.format(end)}`
    );
  }

  return (
    `${timeFormatter.format(start)} – ` +
    `${timeFormatter.format(end)}`
  );
}

// ============================================================
// STUDENT AVATAR
// ============================================================

function RequestStudentAvatar({
  student,
}: {
  student: SessionDetailResponse["student"];
}) {
  const [failedUrl, setFailedUrl] =
    useState<string | null>(null);

  const names = student.full_name
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const initials =
    names.length > 1
      ? (
          (Array.from(names[0])[0] ?? "") +
          (Array.from(names[names.length - 1])[0] ?? "")
        ).toUpperCase()
      : Array.from(names[0] || "S")
          .slice(0, 2)
          .join("")
          .toUpperCase();

  const avatarUrl = student.avatar_url;

  return (
    <div
      className={cn(
        "flex size-11 shrink-0",
        "items-center justify-center",
        "overflow-hidden rounded-full",
        "border border-border",
        "bg-primary-soft text-primary",
      )}
    >
      {avatarUrl && avatarUrl !== failedUrl ? (
        <img
          src={avatarUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="size-full object-cover"
          onError={() => setFailedUrl(avatarUrl)}
        />
      ) : (
        <span
          aria-hidden="true"
          className="text-sm font-semibold"
        >
          {initials}
        </span>
      )}
    </div>
  );
}

// ============================================================
// REQUEST CARD PROPS
// ============================================================

interface PendingRequestCardProps {
  session: SessionDetailResponse;

  disabled: boolean;

  isAccepting: boolean;

  isRejecting: boolean;

  onSelect: (
    action: RequestAction,
    session: SessionDetailResponse,
  ) => void;
}

// ============================================================
// PENDING REQUEST CARD
// ============================================================

function PendingRequestCard({
  session,
  disabled,
  isAccepting,
  isRejecting,
  onSelect,
}: PendingRequestCardProps) {
  const isPending =
    session.status === SESSION_STATUS.PENDING;

  return (
    <article
      className={cn(
        "min-w-0 rounded-panel",
        "border border-border",
        "bg-surface p-4",
        "transition-smooth",
        "hover:border-primary/20",
        "hover:shadow-soft",
      )}
    >
      {/* Student information */}

      <div className="flex items-start gap-3">
        <RequestStudentAvatar
          student={session.student}
        />

        <div className="min-w-0 flex-1">
          <p className="wrap-break-word text-sm font-semibold text-foreground">
            {session.student.full_name}
          </p>

          <p className="mt-0.5 text-xs text-muted-foreground">
            Requested {formatDate(session.created_at)}
          </p>
        </div>

        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1",
            "rounded-full px-2.5 py-1",
            "text-xs font-medium",
            "bg-warning-soft text-warning",
          )}
        >
          <Clock3 size={12} aria-hidden="true" />

          Pending
        </span>
      </div>

      {/* Session information */}

      <div className="mt-4">
        <h3
          className={cn(
            "wrap-break-word text-base",
            "font-semibold text-foreground",
          )}
        >
          {session.title}
        </h3>

        {session.description && (
          <p
            className={cn(
              "mt-2 whitespace-pre-wrap",
              "wrap-break-word text-sm",
              "leading-relaxed text-muted-foreground",
            )}
          >
            {session.description}
          </p>
        )}
      </div>

      {/* Session metadata */}

      <div className="mt-4 flex flex-wrap gap-2">
        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            "rounded-control bg-surface-secondary",
            "px-2.5 py-1.5",
            "text-xs text-muted-foreground",
          )}
        >
          <CalendarDays size={14} aria-hidden="true" />

          {formatDate(session.scheduled_start)}
        </span>

        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            "rounded-control bg-surface-secondary",
            "px-2.5 py-1.5",
            "text-xs text-muted-foreground",
          )}
        >
          <Clock3 size={14} aria-hidden="true" />

          {formatTimeRange(
            session.scheduled_start,
            session.scheduled_end,
          )}
        </span>

        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            "rounded-control bg-surface-secondary",
            "px-2.5 py-1.5",
            "text-xs text-muted-foreground",
          )}
        >
          {session.duration_minutes} min
        </span>

        <span
          className={cn(
            "inline-flex items-center gap-1.5",
            "rounded-control px-2.5 py-1.5",
            "text-xs font-medium",
            session.programming_language === "python"
              ? "bg-blue-500/10 text-blue-700 dark:text-blue-400"
              : "bg-amber-500/10 text-amber-700 dark:text-amber-400",
          )}
        >
          <Code2 size={14} aria-hidden="true" />

          {getProgrammingLanguageLabel(
            session.programming_language,
          )}
        </span>
      </div>

      {/* Request actions */}

      <div
        className={cn(
          "mt-4 grid grid-cols-2 gap-3",
          "border-t border-border pt-4",
        )}
      >
        <button
          type="button"
          disabled={disabled || !isPending}
          onClick={() => onSelect("reject", session)}
          className={cn(
            "inline-flex min-h-11",
            "items-center justify-center gap-2",
            "rounded-control",
            "border border-danger/20",
            "bg-danger-soft px-3",
            "text-sm font-medium text-danger",
            "transition-smooth",
            "hover:border-danger/40",
            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-danger",
            "disabled:cursor-not-allowed",
            "disabled:opacity-50",
          )}
        >
          {isRejecting ? (
            <LoaderCircle
              size={16}
              className="motion-safe:animate-spin"
              aria-hidden="true"
            />
          ) : (
            <XCircle size={16} aria-hidden="true" />
          )}

          {isRejecting ? "Rejecting..." : "Reject"}
        </button>

        <button
          type="button"
          disabled={disabled || !isPending}
          onClick={() => onSelect("accept", session)}
          className={cn(
            "inline-flex min-h-11",
            "items-center justify-center gap-2",
            "rounded-control",
            "bg-primary px-3",
            "text-sm font-medium text-primary-foreground",
            "transition-smooth",
            "hover:bg-primary-hover",
            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-ring",
            "disabled:cursor-not-allowed",
            "disabled:opacity-50",
          )}
        >
          {isAccepting ? (
            <LoaderCircle
              size={16}
              className="motion-safe:animate-spin"
              aria-hidden="true"
            />
          ) : (
            <CheckCircle2 size={16} aria-hidden="true" />
          )}

          {isAccepting ? "Accepting..." : "Accept"}
        </button>
      </div>
    </article>
  );
}

// ============================================================
// CONFIRMATION DIALOG PROPS
// ============================================================

interface RequestActionDialogProps {
  selection: SelectedRequestAction;

  onClose: () => void;

  onConfirm: (
    reason?: string,
  ) => Promise<SessionActionResponse>;
}

// ============================================================
// CONFIRMATION DIALOG
// ============================================================

function RequestActionDialog({
  selection,
  onClose,
  onConfirm,
}: RequestActionDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  const submissionRef = useRef(false);

  const mountedRef = useRef(false);

  const [reason, setReason] = useState("");

  const [isSubmitting, setIsSubmitting] =
    useState(false);

  const [errorMessage, setErrorMessage] =
    useState<string | null>(null);

  const isReject = selection.action === "reject";

  const maxReasonLength =
    SESSION_VALIDATION.REASON_MAX_LENGTH;

  const reasonLength = Array.from(reason).length;

  const isReasonValid =
    reasonLength <= maxReasonLength;

  // ----------------------------------------------------------
  // Dialog lifecycle
  // ----------------------------------------------------------

  useEffect(() => {
    mountedRef.current = true;

    const dialog = dialogRef.current;

    const previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const previousOverflow =
      document.body.style.overflow;

    if (dialog && !dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow = "hidden";

    return () => {
      mountedRef.current = false;

      if (dialog?.open) {
        dialog.close();
      }

      document.body.style.overflow =
        previousOverflow;

      if (previousFocus?.isConnected) {
        previousFocus.focus();
      }
    };
  }, []);

  // ----------------------------------------------------------
  // Close dialog
  // ----------------------------------------------------------

  const handleClose = () => {
    if (submissionRef.current) {
      return;
    }

    onClose();
  };

  // ----------------------------------------------------------
  // Submit request action
  // ----------------------------------------------------------

  const handleConfirm = async () => {
    if (
      submissionRef.current ||
      !isReasonValid ||
      isLogoutInProgress()
    ) {
      return;
    }

    const authGeneration = getAuthGeneration();

    submissionRef.current = true;

    setIsSubmitting(true);

    setErrorMessage(null);

    try {
      const response = await onConfirm(
        isReject
          ? reason.trim() || undefined
          : undefined,
      );

      if (
        !mountedRef.current ||
        isLogoutInProgress() ||
        getAuthGeneration() !== authGeneration
      ) {
        return;
      }

      toast.success(
        isReject
          ? "Session request rejected."
          : "Session request accepted.",
      );

      submissionRef.current = false;

      onClose();

      return response;
    } catch (error) {
      if (
        !mountedRef.current ||
        isLogoutInProgress() ||
        getAuthGeneration() !== authGeneration
      ) {
        return;
      }

      const normalized = normalizeApiError(error);

      setErrorMessage(
        normalized.status === 409
          ? "This request has changed. Close this dialog and refresh your dashboard."
          : normalized.message,
      );
    } finally {
      submissionRef.current = false;

      if (mountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const ActionIcon = isReject
    ? XCircle
    : CheckCircle2;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="request-action-title"
      aria-describedby="request-action-description"
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      className={cn(
        "fixed inset-0 m-auto",
        "max-h-[calc(100dvh-2rem)]",
        "w-[calc(100%-2rem)] max-w-md",
        "overflow-y-auto",
        "rounded-window",
        "border border-border",
        "bg-surface p-0 text-foreground",
        "shadow-floating",
        "backdrop:bg-black/45",
        "backdrop:backdrop-blur-sm",
      )}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleConfirm();
        }}
        className="p-5 sm:p-6"
      >
        {/* Dialog header */}

        <div className="flex items-start justify-between">
          <div
            className={cn(
              "flex size-14 items-center justify-center",
              "rounded-panel",
              isReject
                ? "bg-danger-soft text-danger"
                : "bg-success-soft text-success",
            )}
          >
            <ActionIcon
              size={28}
              aria-hidden="true"
            />
          </div>

          <button
            type="button"
            autoFocus
            disabled={isSubmitting}
            onClick={handleClose}
            aria-label="Close confirmation dialog"
            className={cn(
              "flex size-9 items-center justify-center",
              "rounded-full bg-surface-secondary",
              "text-muted-foreground",
              "hover:bg-surface-hover",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
              "disabled:opacity-50",
            )}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <h2
          id="request-action-title"
          className="mt-5 text-xl font-semibold tracking-tight"
        >
          {isReject
            ? "Reject session request?"
            : "Accept session request?"}
        </h2>

        <p
          id="request-action-description"
          className="mt-2 text-sm leading-relaxed text-muted-foreground"
        >
          {isReject
            ? "The student's request will be rejected. You can optionally provide a reason."
            : "This will confirm the student's mentoring session for the scheduled time."}
        </p>

        {/* Selected session summary */}

        <div
          className={cn(
            "mt-5 space-y-2",
            "rounded-panel",
            "border border-border",
            "bg-surface-secondary p-4",
          )}
        >
          <p className="wrap-break-word text-sm font-semibold">
            {selection.session.title}
          </p>

          <p className="wrap-break-word text-sm text-muted-foreground">
            {selection.session.student.full_name}
          </p>

          <p className="text-xs text-muted-foreground">
            {formatDate(
              selection.session.scheduled_start,
            )}
          </p>

          <p className="text-xs text-muted-foreground">
            {formatTimeRange(
              selection.session.scheduled_start,
              selection.session.scheduled_end,
            )}
          </p>
        </div>

        {/* Optional rejection reason */}

        {isReject && (
          <div className="mt-5">
            <label
              htmlFor="session-rejection-reason"
              className="text-sm font-medium"
            >
              Rejection reason
              <span className="ml-1 text-muted-foreground">
                (optional)
              </span>
            </label>

            <textarea
              id="session-rejection-reason"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
              }}
              disabled={isSubmitting}
              rows={4}
              aria-invalid={!isReasonValid}
              aria-describedby="rejection-reason-count"
              placeholder="Explain why you cannot accept this session..."
              className={cn(
                "mt-2 w-full resize-y",
                "rounded-control",
                "border border-input",
                "bg-background p-3",
                "text-sm text-foreground",
                "placeholder:text-muted-foreground",
                "focus:outline-none",
                "focus:ring-2 focus:ring-ring",
                "disabled:opacity-60",
                !isReasonValid && "border-danger",
              )}
            />

            <p
              id="rejection-reason-count"
              className={cn(
                "mt-1 text-right text-xs",
                "tabular-nums",
                isReasonValid
                  ? "text-muted-foreground"
                  : "text-danger",
              )}
            >
              {reasonLength} / {maxReasonLength}
            </p>
          </div>
        )}

        {/* Submission error */}

        {errorMessage && (
          <div
            role="alert"
            className={cn(
              "mt-4 flex items-start gap-2",
              "rounded-control",
              "bg-danger-soft p-3",
              "text-sm text-danger",
            )}
          >
            <AlertCircle
              size={17}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />

            <span>{errorMessage}</span>
          </div>
        )}

        {/* Dialog actions */}

        <div className="mt-6 grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleClose}
            className={cn(
              "min-h-11 rounded-control",
              "border border-border",
              "bg-surface-secondary px-4",
              "text-sm font-medium",
              "hover:bg-surface-hover",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
              "disabled:opacity-50",
            )}
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={
              isSubmitting || !isReasonValid
            }
            className={cn(
              "inline-flex min-h-11",
              "items-center justify-center gap-2",
              "rounded-control px-4",
              "text-sm font-semibold",
              "transition-smooth",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
              "disabled:cursor-not-allowed",
              "disabled:opacity-50",
              isReject
                ? "bg-danger text-white hover:opacity-90 dark:text-black"
                : "bg-primary text-primary-foreground hover:bg-primary-hover",
            )}
          >
            {isSubmitting && (
              <LoaderCircle
                size={16}
                className="motion-safe:animate-spin"
                aria-hidden="true"
              />
            )}

            {isSubmitting
              ? "Please wait..."
              : isReject
                ? "Reject Request"
                : "Accept Request"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

// ============================================================
// LOADING SKELETON
// ============================================================

function PendingRequestSkeleton() {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-panel border border-border",
        "bg-surface p-4",
        "motion-safe:animate-pulse",
      )}
    >
      <div className="flex items-center gap-3">
        <div className="size-11 rounded-full bg-surface-secondary" />

        <div className="flex-1 space-y-2">
          <div className="h-4 w-32 rounded-md bg-surface-secondary" />

          <div className="h-3 w-24 rounded-md bg-surface-secondary" />
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <div className="h-4 w-3/4 rounded-md bg-surface-secondary" />

        <div className="h-3 w-full rounded-md bg-surface-secondary" />

        <div className="h-3 w-2/3 rounded-md bg-surface-secondary" />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3">
        <div className="h-11 rounded-control bg-surface-secondary" />

        <div className="h-11 rounded-control bg-surface-secondary" />
      </div>
    </div>
  );
}

// ============================================================
// MAIN COMPONENT
// ============================================================

export function MentorPendingRequests({
  requests,
  total = null,
  hasMore = false,
  isLoading = false,
  isFetching = false,
  isError = false,
  errorMessage,
  isUpdatingSession = false,
  acceptingSessionId = null,
  rejectingSessionId = null,
  onAccept,
  onReject,
  onRetry,
  className,
}: MentorPendingRequestsProps) {
  const [selection, setSelection] =
    useState<SelectedRequestAction | null>(null);

  const pendingRequests = requests.filter(
    (session) =>
      session.status === SESSION_STATUS.PENDING,
  );

  const hasRequests = pendingRequests.length > 0;

  const showLoading =
    isLoading && !hasRequests;

  const showEmpty =
    !isLoading &&
    !isFetching &&
    !isError &&
    !hasRequests;

  const validTotal =
    total !== null &&
    Number.isSafeInteger(total) &&
    total >= 0;

  const handleSelect = (
    action: RequestAction,
    session: SessionDetailResponse,
  ) => {
    if (
      isUpdatingSession ||
      isError ||
      selection ||
      isLogoutInProgress() ||
      session.status !== SESSION_STATUS.PENDING
    ) {
      return;
    }

    setSelection({
      action,
      session,
    });
  };

  const handleConfirm = async (
    reason?: string,
  ): Promise<SessionActionResponse> => {
    if (!selection) {
      throw new Error("No session request selected.");
    }

    const currentRequest = pendingRequests.find(
      (request) =>
        request.id === selection.session.id,
    );

    if (!currentRequest || isError) {
      throw new Error(
        "This session request is no longer available. Refresh your dashboard.",
      );
    }

    if (selection.action === "accept") {
      return onAccept(selection.session.id);
    }

    return onReject(
      selection.session.id,
      reason ? { reason } : undefined,
    );
  };

  return (
    <>
      <section
        aria-labelledby="mentor-pending-requests-title"
        aria-busy={isLoading || isFetching}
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
            "flex flex-wrap items-center",
            "justify-between gap-3",
            "border-b border-border",
            "p-4 sm:p-5",
          )}
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={cn(
                "flex size-11 shrink-0",
                "items-center justify-center",
                "rounded-control",
                "bg-warning-soft text-warning",
              )}
            >
              <Inbox size={22} aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="mentor-pending-requests-title"
                  className="text-base font-semibold tracking-tight sm:text-lg"
                >
                  Pending Requests
                </h2>

                {validTotal && (
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5",
                      "bg-warning-soft text-warning",
                      "text-xs font-semibold tabular-nums",
                    )}
                  >
                    {total}
                  </span>
                )}

                {isFetching && !showLoading && (
                  <RefreshCw
                    size={14}
                    aria-label="Refreshing requests"
                    className="text-muted-foreground motion-safe:animate-spin"
                  />
                )}
              </div>

              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                Student requests awaiting your response.
              </p>
            </div>
          </div>

          <Link
            to={APP_ROUTES.MENTOR.SESSIONS}
            className={cn(
              "inline-flex min-h-10",
              "items-center gap-1.5",
              "rounded-control px-3",
              "text-sm font-medium text-primary",
              "hover:bg-primary-soft",
              "focus-visible:outline-none",
              "focus-visible:ring-2",
              "focus-visible:ring-ring",
            )}
          >
            View All

            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>

        {/* Section content */}

        <div className="space-y-3 p-4 sm:p-5">
          {showLoading && (
            <div
              role="status"
              aria-label="Loading pending requests"
              className="space-y-3"
            >
              <PendingRequestSkeleton />

              <PendingRequestSkeleton />
            </div>
          )}

          {/* Query error */}

          {isError && (
            <div
              role="alert"
              className={cn(
                "rounded-panel",
                "border border-danger/20",
                "bg-danger-soft p-4",
              )}
            >
              <div className="flex items-start gap-3">
                <AlertCircle
                  size={20}
                  className="shrink-0 text-danger"
                  aria-hidden="true"
                />

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-danger">
                    Unable to load pending requests
                  </p>

                  <p className="mt-1 text-sm text-muted-foreground">
                    {errorMessage ||
                      "Please check your connection and try again."}
                  </p>

                  {hasRequests && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      Showing previously loaded requests.
                      Refresh before responding.
                    </p>
                  )}

                  {onRetry && (
                    <button
                      type="button"
                      disabled={isFetching}
                      onClick={() => {
                        void onRetry();
                      }}
                      className={cn(
                        "mt-3 inline-flex min-h-10",
                        "items-center gap-2",
                        "rounded-control",
                        "border border-border",
                        "bg-surface px-3",
                        "text-sm font-medium",
                        "hover:bg-surface-hover",
                        "focus-visible:outline-none",
                        "focus-visible:ring-2",
                        "focus-visible:ring-ring",
                        "disabled:opacity-50",
                      )}
                    >
                      <RefreshCw
                        size={15}
                        aria-hidden="true"
                        className={cn(
                          isFetching &&
                            "motion-safe:animate-spin",
                        )}
                      />

                      {isFetching
                        ? "Retrying..."
                        : "Try Again"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Empty state */}

          {showEmpty && (
            <div className="flex flex-col items-center px-4 py-10 text-center">
              <div
                className={cn(
                  "mb-4 flex size-16",
                  "items-center justify-center",
                  "rounded-panel",
                  "bg-success-soft text-success",
                )}
              >
                <CheckCircle2
                  size={30}
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </div>

              <h3 className="text-base font-semibold">
                You're all caught up!
              </h3>

              <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
                There are no pending student requests.
                New session requests will appear here.
              </p>
            </div>
          )}

          {/* Real pending requests */}

          {pendingRequests.map((session) => (
            <PendingRequestCard
              key={session.id}
              session={session}
              disabled={
                isUpdatingSession ||
                isError ||
                selection !== null
              }
              isAccepting={
                acceptingSessionId === session.id
              }
              isRejecting={
                rejectingSessionId === session.id
              }
              onSelect={handleSelect}
            />
          ))}
        </div>

        {/* Pagination summary */}

        {hasRequests && (validTotal || hasMore) && (
          <div
            className={cn(
              "flex flex-wrap items-center",
              "justify-between gap-2",
              "border-t border-border",
              "bg-surface-secondary/40",
              "px-4 py-3 sm:px-5",
            )}
          >
            <p className="text-xs text-muted-foreground">
              {validTotal
                ? `Showing ${pendingRequests.length} of ${total} pending requests`
                : `Showing ${pendingRequests.length} pending requests`}
            </p>

            {hasMore && (
              <Link
                to={APP_ROUTES.MENTOR.SESSIONS}
                className={cn(
                  "inline-flex items-center gap-1",
                  "rounded-control px-2 py-2",
                  "text-xs font-medium text-primary",
                  "hover:bg-primary-soft",
                  "focus-visible:outline-none",
                  "focus-visible:ring-2",
                  "focus-visible:ring-ring",
                )}
              >
                See More

                <ArrowRight
                  size={13}
                  aria-hidden="true"
                />
              </Link>
            )}
          </div>
        )}
      </section>

      {/* Action confirmation dialog */}

      {selection && (
        <RequestActionDialog
          key={`${selection.session.id}:${selection.action}`}
          selection={selection}
          onClose={() => setSelection(null)}
          onConfirm={handleConfirm}
        />
      )}
    </>
  );
}

export default MentorPendingRequests;