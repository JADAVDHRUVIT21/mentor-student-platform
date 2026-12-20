/**
 * Mentor Student Platform
 * Mentor Availability Management Page
 */

import {
  useEffect,
  useId,
  useRef,
  useState,
} from "react";

import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CalendarCheck,
  CalendarClock,
  Clock,
  Loader2,
  Plus,
  Power,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import {
  Link,
  Navigate,
} from "react-router-dom";

import { toast } from "sonner";

import AvailabilityFormDialog from "../../components/availability/AvailabilityFormDialog";

import AvailabilityList, {
  AvailabilityListSkeleton,
} from "../../components/availability/AvailabilityList";

import {
  useMentorAvailability,
} from "../../hooks/useMentorAvailability";

import type {
  MentorAvailabilityResponse,
} from "../../types/availability";

import {
  getAuthGeneration,
  isLogoutInProgress,
  useAuthStore,
  selectUser,
  selectAuthStatus,
} from "../../stores/authStore";

import { APP_ROUTES } from "../../config/navigation";

import { normalizeApiError } from "../../utils/apiError";

import { cn } from "../../utils/cn";

// ============================================================
// TYPES
// ============================================================

type FormState =
  | {
      mode: "create";
    }
  | {
      mode: "edit";
      availability: MentorAvailabilityResponse;
    }
  | null;

type ConfirmationAction =
  | "activate"
  | "deactivate"
  | "delete";

interface ConfirmationState {
  action: ConfirmationAction;
  availability: MentorAvailabilityResponse;
}

// ============================================================
// SHARED BUTTON STYLES
// ============================================================

const BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-10",
  "items-center justify-center gap-2",
  "rounded-control border border-border",
  "bg-surface px-4 py-2.5",
  "text-sm font-medium text-foreground",
  "transition-smooth hover:bg-surface-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

const PRIMARY_BUTTON_CLASS_NAME = cn(
  "inline-flex min-h-10",
  "items-center justify-center gap-2",
  "rounded-control bg-primary",
  "px-4 py-2.5",
  "text-sm font-semibold text-primary-foreground",
  "shadow-soft transition-smooth",
  "hover:bg-primary-hover",
  "focus-visible:outline-none",
  "focus-visible:ring-2 focus-visible:ring-ring",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

// ============================================================
// DATE FORMATTING
// ============================================================

function formatScheduleDate(value: string): string {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return "Unknown date";
  }

  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

// ============================================================
// PAGE HEADER
// ============================================================

interface AvailabilityHeaderProps {
  disabled: boolean;
  onAdd: () => void;
}

function AvailabilityHeader({
  disabled,
  onAdd,
}: AvailabilityHeaderProps) {
  return (
    <section
      className={cn(
        "relative overflow-hidden",
        "rounded-window border border-primary/10",
        "bg-linear-to-br",
        "from-primary-soft via-surface to-surface",
        "p-5 shadow-soft sm:p-7 lg:p-8",
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-primary/10 blur-3xl"
      />

      <div className="relative space-y-5">
        <Link
          to={APP_ROUTES.MENTOR.DASHBOARD}
          className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-smooth hover:text-primary"
        >
          <ArrowLeft size={16} />

          Back to Dashboard
        </Link>

        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-soft sm:size-16">
              <CalendarDays
                size={30}
                strokeWidth={1.8}
              />
            </div>

            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Mentor Workspace
              </p>

              <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Manage Availability
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                Organize your mentoring schedule,
                create available time slots and
                manage when students can request
                sessions with you.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={onAdd}
            className={cn(
              PRIMARY_BUTTON_CLASS_NAME,
              "shrink-0 self-start lg:self-center",
            )}
          >
            <Plus size={19} />

            Add Availability
          </button>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// STATISTICS CARD
// ============================================================

interface AvailabilityStatCardProps {
  title: string;
  value: number | null;
  description: string;
  icon: LucideIcon;
  iconClassName: string;
  isLoading?: boolean;
}

function AvailabilityStatCard({
  title,
  value,
  description,
  icon: Icon,
  iconClassName,
  isLoading = false,
}: AvailabilityStatCardProps) {
  return (
    <article className="min-w-0 rounded-panel border border-border bg-surface p-4 shadow-soft sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground sm:text-sm">
            {title}
          </p>

          {isLoading ? (
            <div
              role="status"
              aria-label={`Loading ${title}`}
              className="mt-3 h-8 w-16 animate-pulse rounded-control bg-surface-secondary motion-reduce:animate-none"
            />
          ) : (
            <p className="mt-2 text-2xl font-bold tracking-tight text-foreground tabular-nums sm:text-3xl">
              {value ?? "—"}
            </p>
          )}
        </div>

        <div
          className={cn(
            "flex size-10 shrink-0",
            "items-center justify-center",
            "rounded-xl sm:size-12",
            iconClassName,
          )}
        >
          <Icon
            size={21}
            aria-hidden="true"
          />
        </div>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
    </article>
  );
}

// ============================================================
// CONFIRMATION DIALOG
// ============================================================

interface AvailabilityConfirmationDialogProps {
  confirmation: ConfirmationState;
  isSubmitting: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

function AvailabilityConfirmationDialog({
  confirmation,
  isSubmitting,
  onClose,
  onConfirm,
}: AvailabilityConfirmationDialogProps) {
  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const submittingRef = useRef(false);
  const mountedRef = useRef(false);

  const titleId = useId();
  const descriptionId = useId();

  const [error, setError] =
    useState<string | null>(null);

  const [isSaving, setIsSaving] =
    useState(false);

  const busy =
    isSubmitting || isSaving;

  const isDelete =
    confirmation.action === "delete";

  const isActivate =
    confirmation.action === "activate";

  const title = isDelete
    ? "Remove Availability?"
    : isActivate
      ? "Activate Availability?"
      : "Deactivate Availability?";

  const description = isDelete
    ? "This will deactivate the selected time slot. Its database record will be retained."
    : isActivate
      ? "This will mark the selected time slot as active, subject to backend booking rules."
      : "This will make the selected time slot inactive and unavailable for new bookings.";

  const actionLabel = isDelete
    ? "Remove Availability"
    : isActivate
      ? "Activate"
      : "Deactivate";

  const Icon = isDelete
    ? Trash2
    : Power;

  useEffect(() => {
    mountedRef.current = true;

    const dialog = dialogRef.current;

    const previousFocus =
      document.activeElement;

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

      if (
        previousFocus instanceof HTMLElement &&
        previousFocus.isConnected
      ) {
        previousFocus.focus();
      }
    };
  }, []);

  function handleClose(): void {
    if (busy || submittingRef.current) {
      return;
    }

    onClose();
  }

  async function handleConfirm(): Promise<void> {
    if (busy || submittingRef.current) {
      return;
    }

    const generation = getAuthGeneration();

    submittingRef.current = true;

    setIsSaving(true);
    setError(null);

    try {
      await onConfirm();
    } catch (requestError) {
      if (
        !mountedRef.current ||
        isLogoutInProgress() ||
        generation !== getAuthGeneration()
      ) {
        return;
      }

      setError(
        normalizeApiError(requestError).message ||
          "Unable to update availability.",
      );
    } finally {
      submittingRef.current = false;

      if (mountedRef.current) {
        setIsSaving(false);
      }
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-busy={busy}
      onCancel={(event) => {
        event.preventDefault();
        handleClose();
      }}
      className={cn(
        "fixed inset-0 m-auto",
        "w-[calc(100%-2rem)] max-w-md",
        "max-h-[calc(100dvh-2rem)]",
        "overflow-y-auto rounded-window",
        "border border-border",
        "bg-surface p-0 text-foreground",
        "shadow-floating",
        "backdrop:bg-black/45",
        "backdrop:backdrop-blur-sm",
        "animate-scale-in",
        "motion-reduce:animate-none",
      )}
    >
      <div className="space-y-5 p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <div
            className={cn(
              "flex size-12 shrink-0",
              "items-center justify-center rounded-panel",

              isDelete
                ? "bg-danger-soft text-danger"
                : isActivate
                  ? "bg-success-soft text-success"
                  : "bg-warning-soft text-warning",
            )}
          >
            <Icon size={23} />
          </div>

          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="text-lg font-semibold tracking-tight"
            >
              {title}
            </h2>

            <p
              id={descriptionId}
              className="mt-2 text-sm leading-relaxed text-muted-foreground"
            >
              {description}
            </p>
          </div>

          <button
            type="button"
            aria-label="Close confirmation"
            disabled={busy}
            onClick={handleClose}
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-secondary text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <X size={17} />
          </button>
        </div>

        {/* Selected availability */}

        <div className="space-y-2 rounded-panel border border-border bg-surface-secondary p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <CalendarDays size={15} />

            Selected time slot
          </div>

          <p className="text-sm font-semibold">
            {formatScheduleDate(
              confirmation.availability.start_time,
            )}
          </p>

          <p className="text-xs text-muted-foreground">
            Ends:{" "}
            {formatScheduleDate(
              confirmation.availability.end_time,
            )}
          </p>

          <p className="text-xs text-muted-foreground">
            Duration:{" "}
            {confirmation.availability.duration_minutes}{" "}
            minutes
          </p>
        </div>

        {!isActivate && (
          <div className="flex items-start gap-2.5 rounded-control bg-warning-soft p-3 text-warning">
            <AlertCircle
              size={17}
              className="mt-0.5 shrink-0"
            />

            <p className="text-xs leading-relaxed">
              The server may reject this action if
              the time slot has an existing booking
              or violates scheduling restrictions.
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-control bg-danger-soft p-3 text-danger"
          >
            <AlertCircle
              size={17}
              className="mt-0.5 shrink-0"
            />

            <p className="wrap-break-word text-sm">
              {error}
            </p>
          </div>
        )}
      </div>

      <footer className="flex flex-col-reverse gap-2.5 border-t border-border bg-surface-secondary/50 p-5 sm:flex-row sm:justify-end">
        <button
          type="button"
          disabled={busy}
          onClick={handleClose}
          className={BUTTON_CLASS_NAME}
        >
          Cancel
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleConfirm()}
          className={cn(
            PRIMARY_BUTTON_CLASS_NAME,

            isDelete &&
              "bg-danger text-white hover:bg-danger/90",
          )}
        >
          {busy ? (
            <Loader2
              size={17}
              className="animate-spin"
            />
          ) : (
            <Icon size={17} />
          )}

          {busy ? "Processing..." : actionLabel}
        </button>
      </footer>
    </dialog>
  );
}

// ============================================================
// PAGE SKELETON
// ============================================================

export function MentorAvailabilityPageSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading availability management"
      className="space-y-6"
    >
      <div className="animate-pulse space-y-4 rounded-window border border-border bg-surface p-6 motion-reduce:animate-none">
        <div className="h-4 w-32 rounded bg-surface-secondary" />

        <div className="h-8 w-2/3 rounded bg-surface-secondary" />

        <div className="h-4 w-4/5 rounded bg-surface-secondary" />
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {Array.from(
          { length: 4 },
          (_, index) => (
            <div
              key={index}
              aria-hidden="true"
              className="h-32 animate-pulse rounded-panel border border-border bg-surface motion-reduce:animate-none"
            />
          ),
        )}
      </div>

      <AvailabilityListSkeleton />
    </div>
  );
}

// ============================================================
// MAIN PAGE
// ============================================================

export function MentorAvailabilityPage() {
  const user = useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const availability =
    useMentorAvailability();

  const [form, setForm] =
    useState<FormState>(null);

  const [confirmation, setConfirmation] =
    useState<ConfirmationState | null>(null);

  const controlsDisabled =
    !availability.isEnabled ||
    availability.isMutating;

  const hasModal =
    form !== null ||
    confirmation !== null;

  // ==========================================================
  // CREATE AVAILABILITY
  // ==========================================================

  function handleAdd(): void {
    if (controlsDisabled || hasModal) {
      return;
    }

    availability.resetMutationErrors();

    setForm({
      mode: "create",
    });
  }

  // ==========================================================
  // EDIT AVAILABILITY
  // ==========================================================

  function handleEdit(
    slot: MentorAvailabilityResponse,
  ): void {
    if (
      controlsDisabled ||
      hasModal ||
      availability.isError ||
      availability.isFetching
    ) {
      return;
    }

    if (
      !Number.isFinite(Date.parse(slot.start_time)) ||
      Date.parse(slot.start_time) <= Date.now()
    ) {
      toast.error(
        "Only future availability can be edited.",
      );

      return;
    }

    availability.resetMutationErrors();

    setForm({
      mode: "edit",
      availability: slot,
    });
  }

  // ==========================================================
  // ACTIVATE / DEACTIVATE
  // ==========================================================

  function handleToggleActive(
    slot: MentorAvailabilityResponse,
  ): void {
    if (
      controlsDisabled ||
      hasModal ||
      availability.isError ||
      availability.isFetching
    ) {
      return;
    }

    availability.resetMutationErrors();

    setConfirmation({
      action: slot.is_active
        ? "deactivate"
        : "activate",

      availability: slot,
    });
  }

  // ==========================================================
  // REMOVE AVAILABILITY
  // ==========================================================

  function handleDelete(
    slot: MentorAvailabilityResponse,
  ): void {
    if (
      controlsDisabled ||
      hasModal ||
      availability.isError ||
      availability.isFetching ||
      !slot.is_active
    ) {
      return;
    }

    availability.resetMutationErrors();

    setConfirmation({
      action: "delete",
      availability: slot,
    });
  }

  // ==========================================================
  // CONFIRM AVAILABILITY ACTION
  // ==========================================================

  async function handleConfirm(): Promise<void> {
    if (
      !confirmation ||
      controlsDisabled
    ) {
      return;
    }

    const generation =
      getAuthGeneration();

    const { action, availability: slot } =
      confirmation;

    const start = Date.parse(slot.start_time);

    if (
      !Number.isFinite(start) ||
      start <= Date.now()
    ) {
      throw new Error(
        "This time slot is no longer in the future.",
      );
    }

    let successMessage: string;

    if (action === "delete") {
      await availability.deleteAvailability(
        slot.id,
      );

      successMessage =
        "Availability removed successfully.";
    } else {
      const isActive =
        action === "activate";

      await availability.setAvailabilityActive(
        slot.id,
        isActive,
      );

      successMessage = isActive
        ? "Availability activated successfully."
        : "Availability deactivated successfully.";
    }

    if (
      generation !== getAuthGeneration() ||
      isLogoutInProgress()
    ) {
      return;
    }

    setConfirmation(null);

    toast.success(successMessage);
  }

  // ==========================================================
  // AUTHENTICATION GUARDS
  // ==========================================================

  if (authStatus === "initializing") {
    return <MentorAvailabilityPageSkeleton />;
  }

  if (authStatus !== "authenticated") {
    return (
      <Navigate
        to={APP_ROUTES.LOGIN}
        replace
      />
    );
  }

  if (
    !user ||
    user.role !== "mentor" ||
    !user.is_active
  ) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  const stats =
    availability.pageStatistics;

  const showStatValues =
    availability.hasData;

  const statsLoading =
    availability.isLoading &&
    !availability.hasData;

  // ==========================================================
  // PAGE RENDER
  // ==========================================================

  return (
    <div className="min-w-0 space-y-6 animate-fade-in motion-reduce:animate-none">
      {/* Page header */}

      <AvailabilityHeader
        disabled={
          controlsDisabled || hasModal
        }
        onAdd={handleAdd}
      />

      {/* Availability statistics */}

      <section
        aria-label="Availability statistics"
        className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4"
      >
        <AvailabilityStatCard
          title="Matching Slots"
          value={availability.totalSlots}
          description="Total matching backend records"
          icon={CalendarDays}
          iconClassName="bg-primary-soft text-primary"
          isLoading={statsLoading}
        />

        <AvailabilityStatCard
          title="Active Slots"
          value={
            showStatValues
              ? stats.active
              : null
          }
          description="On the current page"
          icon={CalendarCheck}
          iconClassName="bg-success-soft text-success"
          isLoading={statsLoading}
        />

        <AvailabilityStatCard
          title="Upcoming Slots"
          value={
            showStatValues
              ? stats.upcoming
              : null
          }
          description="On the current page"
          icon={CalendarClock}
          iconClassName="bg-info-soft text-info"
          isLoading={statsLoading}
        />

        <AvailabilityStatCard
          title="Inactive Slots"
          value={
            showStatValues
              ? stats.inactive
              : null
          }
          description="On the current page"
          icon={Power}
          iconClassName="bg-warning-soft text-warning"
          isLoading={statsLoading}
        />
      </section>

      {/* Timezone information */}

      <section className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Clock size={20} />
          </div>

          <div>
            <p className="text-sm font-semibold text-foreground">
              Your Local Time Zone
            </p>

            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Schedule times are displayed in your
              browser's local time zone.
            </p>
          </div>
        </div>

        <span className="self-start rounded-full bg-surface-secondary px-3 py-1.5 text-xs font-medium text-foreground sm:self-center">
          {
            Intl.DateTimeFormat()
              .resolvedOptions()
              .timeZone
          }
        </span>
      </section>

      {/* Actual availability management */}

      <AvailabilityList
        availabilitySlots={
          availability.availabilitySlots
        }
        totalSlots={
          availability.totalSlots
        }
        now={availability.now}
        filters={availability.filters}
        activeFilterCount={
          availability.activeFilterCount
        }
        currentPage={
          availability.currentPage
        }
        pageSize={availability.pageSize}
        totalPages={
          availability.totalPages
        }
        hasNextPage={
          availability.hasNextPage
        }
        hasPreviousPage={
          availability.hasPreviousPage
        }
        isLoading={
          availability.isLoading
        }
        isFetching={
          availability.isFetching
        }
        isError={availability.isError}
        errorMessage={
          availability.error?.message
        }
        isMutating={
          availability.isMutating
        }
        updatingAvailabilityId={
          availability.updatingAvailabilityId
        }
        deletingAvailabilityId={
          availability.deletingAvailabilityId
        }
        disabled={
          !availability.isEnabled ||
          hasModal
        }
        onAdd={handleAdd}
        onEdit={handleEdit}
        onToggleActive={handleToggleActive}
        onDelete={handleDelete}
        onFiltersChange={
          availability.setFilters
        }
        onClearFilters={
          availability.clearFilters
        }
        onPageChange={
          availability.setPage
        }
        onPageSizeChange={
          availability.setPageSize
        }
        onRetry={
          availability.refreshAvailability
        }
      />

      {/* Create and edit dialog */}

      <AvailabilityFormDialog
        isOpen={form !== null}
        existingAvailabilitySlots={
          availability.availabilitySlots
        }
        availability={
          form?.mode === "edit"
            ? form.availability
            : null
        }
        isSubmitting={
          availability.isCreating ||
          availability.isUpdating
        }
        onClose={() => setForm(null)}
        onCreate={
          availability.createAvailability
        }
        onUpdate={
          availability.updateAvailability
        }
      />

      {/* Confirmation dialog */}

      {confirmation && (
        <AvailabilityConfirmationDialog
          key={
            `${confirmation.action}:` +
            confirmation.availability.id
          }
          confirmation={confirmation}
          isSubmitting={
            availability.isMutating
          }
          onClose={() =>
            setConfirmation(null)
          }
          onConfirm={handleConfirm}
        />
      )}

      {/* Security footer */}

      <footer className="flex items-start justify-center gap-2 px-4 py-4 text-center text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck
          size={16}
          className="shrink-0 text-success"
        />

        <span>
          Your availability is securely managed
          through the platform API. Scheduling
          and booking restrictions are enforced
          by the server.
        </span>
      </footer>
    </div>
  );
}

export default MentorAvailabilityPage;