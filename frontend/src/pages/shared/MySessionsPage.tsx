/**
 * Mentor Student Platform
 * Shared My Sessions Page
 */

import {
  ArrowLeft,
  CalendarDays,
  CalendarCheck,
  Clock,
  CheckCircle2,
  Video,
  ShieldCheck,
  RefreshCw,
  GraduationCap,
  History,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import {
  Link,
  Navigate,
  useNavigate,
} from "react-router-dom";

import SessionFilters from "../../components/sessions/SessionFilters";
import SessionList from "../../components/sessions/SessionList";
import SessionDetailsDialog from "../../components/sessions/SessionDetailsDialog";

import {
  SessionListSkeleton,
} from "../../components/sessions/SessionList";

import useSessionManagement from "../../hooks/useSessionManagement";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
} from "../../stores/authStore";

import {
  APP_ROUTES,
  getDashboardPath,
  getSessionWorkspacePath,
} from "../../config/navigation";

import { cn } from "../../utils/cn";

// ============================================================
// PAGE SKELETON
// ============================================================

export function MySessionsPageSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading session management"
      className="space-y-6"
    >
      <div className="animate-pulse space-y-5 motion-reduce:animate-none">
        <div className="h-5 w-40 rounded bg-surface-secondary" />

        <div className="h-52 rounded-window bg-surface-secondary" />

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from(
            { length: 4 },
            (_, index) => (
              <div
                key={index}
                className="h-28 rounded-panel bg-surface-secondary"
              />
            ),
          )}
        </div>

        <div className="h-16 rounded-panel bg-surface-secondary" />
      </div>

      <SessionListSkeleton />
    </div>
  );
}

// ============================================================
// SESSION MANAGEMENT HEADER
// ============================================================

function MySessionsHeader({
  isMentor,
}: {
  isMentor: boolean;
}) {
  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-window",
        "border border-white/10",
        "bg-linear-to-br from-blue-600",
        "via-indigo-600 to-violet-700",
        "p-5 text-white shadow-card",
        "sm:p-8 lg:p-10",
      )}
    >
      {/* Decorative background */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -right-20 -top-32 size-96 rounded-full border border-white/10 bg-white/5" />

        <div className="absolute -bottom-32 right-20 size-80 rounded-full border border-white/10" />

        <div className="absolute right-10 top-10 hidden size-36 items-center justify-center rounded-full border border-white/15 bg-white/5 lg:flex">
          <CalendarDays
            size={76}
            strokeWidth={1.2}
            className="text-white/40"
          />
        </div>
      </div>

      {/* Header content */}

      <div className="relative z-10 max-w-2xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium backdrop-blur-sm">
          <CalendarDays size={15} />

          Session Management
        </div>

        <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
          My Sessions
        </h1>

        <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/80 sm:text-base">
          {isMentor
            ? "Manage student booking requests, organize your mentoring sessions and track your session history."
            : "Manage your booked mentoring sessions, track booking requests and continue your learning journey."}
        </p>

        <div className="mt-6 flex flex-wrap gap-2.5">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-medium">
            <CalendarCheck size={15} />

            Session Scheduling
          </span>

          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-medium">
            <Video size={15} />

            Mentoring Sessions
          </span>

          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-xs font-medium">
            <History size={15} />

            Session History
          </span>
        </div>
      </div>
    </section>
  );
}

// ============================================================
// STATISTICS CARD
// ============================================================

interface SessionStatCardProps {
  label: string;

  value: number | null;

  icon: LucideIcon;

  iconClassName: string;

  description: string;

  isLoading?: boolean;
}

function SessionStatCard({
  label,
  value,
  icon: Icon,
  iconClassName,
  description,
  isLoading = false,
}: SessionStatCardProps) {
  return (
    <article
      className={cn(
        "min-w-0 rounded-panel",
        "border border-border bg-surface",
        "p-4 shadow-soft sm:p-5",
      )}
    >
      <div
        className={cn(
          "flex size-10 items-center justify-center",
          "rounded-control",
          iconClassName,
        )}
      >
        <Icon
          size={21}
          strokeWidth={1.8}
        />
      </div>

      <p className="mt-4 text-xs font-medium text-muted-foreground sm:text-sm">
        {label}
      </p>

      {isLoading ? (
        <div className="mt-2 h-8 w-16 animate-pulse rounded bg-surface-secondary motion-reduce:animate-none" />
      ) : (
        <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums text-foreground sm:text-3xl">
          {value ?? "—"}
        </p>
      )}

      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
    </article>
  );
}

// ============================================================
// PAGE FOOTER
// ============================================================

function MySessionsFooter() {
  return (
    <footer className="flex flex-col gap-2 border-t border-border pt-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-2">
        <ShieldCheck
          size={16}
          className="shrink-0 text-primary"
        />

        Mentor Student Platform
      </div>

      <p>
        Session actions are controlled by
        backend permissions.
      </p>
    </footer>
  );
}

// ============================================================
// COMPLETE SHARED SESSIONS PAGE
// ============================================================

export function MySessionsPage() {
  const navigate = useNavigate();

  // ==========================================================
  // AUTHENTICATION
  // ==========================================================

  const user = useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  // ==========================================================
  // SESSION MANAGEMENT
  // ==========================================================

  const management =
    useSessionManagement();

  // ==========================================================
  // AUTHENTICATION GUARDS
  // ==========================================================

  if (authStatus === "initializing") {
    return <MySessionsPageSkeleton />;
  }

  if (
    authStatus !== "authenticated" ||
    !user
  ) {
    return (
      <Navigate
        to={APP_ROUTES.LOGIN}
        replace
      />
    );
  }

  if (
    !user.is_active ||
    (
      user.role !== "mentor" &&
      user.role !== "student"
    )
  ) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  // ==========================================================
  // DERIVED PAGE STATE
  // ==========================================================

  const isMentor =
    user.role === "mentor";

  const dashboardPath =
    getDashboardPath(user.role);

  const controlsDisabled =
    !management.isEnabled ||
    management.isMutating ||
    management.isSessionDetailsOpen;

  const hasStatistics =
    management.hasData &&
    !management.isError;

  // ==========================================================
  // PAGINATION HANDLERS
  // ==========================================================

  function scrollToResults(): void {
    document
      .getElementById("my-session-results")
      ?.scrollIntoView({
        behavior: "instant",
        block: "start",
      });
  }

  function handlePageChange(
    page: number,
  ): void {
    if (controlsDisabled) {
      return;
    }

    management.setPage(page);

    scrollToResults();
  }

  function handlePageSizeChange(
    pageSize: number,
  ): void {
    if (controlsDisabled) {
      return;
    }

    management.setPageSize(pageSize);

    scrollToResults();
  }

  // ==========================================================
  // OPEN SESSION DETAILS
  // ==========================================================

  function handleViewDetails(
    sessionId: string,
  ): void {
    if (controlsDisabled) {
      return;
    }

    management.openSessionDetails(
      sessionId,
    );
  }

  // ==========================================================
  // PAGE RENDER
  // ==========================================================

  return (
    <div
      className={cn(
        "mx-auto w-full min-w-0",
        "space-y-5 sm:space-y-6",
        "animate-fade-in",
        "motion-reduce:animate-none",
      )}
    >
      {/* ================================================== */}
      {/* PAGE NAVIGATION                                    */}
      {/* ================================================== */}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={dashboardPath}
          className={cn(
            "inline-flex items-center gap-2",
            "rounded-control px-2 py-2",
            "text-sm font-medium",
            "text-muted-foreground",
            "transition-smooth",
            "hover:bg-surface-hover hover:text-primary",
            "focus-visible:outline-none",
            "focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          <ArrowLeft
            size={17}
            strokeWidth={1.8}
          />

          Back to Dashboard
        </Link>

        <button
          type="button"
          disabled={
            controlsDisabled ||
            management.isFetching
          }
          onClick={() =>
            void management.refreshSessions()
          }
          className={cn(
            "inline-flex min-h-10 items-center gap-2",
            "rounded-control border border-border",
            "bg-surface px-3 py-2",
            "text-sm font-medium text-foreground",
            "transition-smooth hover:bg-surface-hover",
            "disabled:cursor-not-allowed disabled:opacity-50",
          )}
        >
          <RefreshCw
            size={16}
            className={cn(
              management.isFetching &&
                "animate-spin motion-reduce:animate-none",
            )}
          />

          Refresh
        </button>
      </div>

      {/* ================================================== */}
      {/* PAGE HEADER                                        */}
      {/* ================================================== */}

      <MySessionsHeader
        isMentor={isMentor}
      />

      {/* ================================================== */}
      {/* SESSION STATISTICS                                 */}
      {/* ================================================== */}

      <section
        aria-label="Session statistics"
        className="space-y-3"
      >
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Session Overview
          </h2>

          <p className="mt-1 text-xs text-muted-foreground">
            Total matching sessions and
            statistics for the current page.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <SessionStatCard
            label="Total Sessions"
            value={
              management.isError
                ? null
                : management.totalSessions
            }
            icon={CalendarDays}
            iconClassName="bg-primary-soft text-primary"
            description={
              management.hasActiveFilters
                ? "Matching active filters"
                : "All your sessions"
            }
            isLoading={
              management.isLoading
            }
          />

          <SessionStatCard
            label="Pending Requests"
            value={
              hasStatistics
                ? management.pageStatistics.pending
                : null
            }
            icon={Clock}
            iconClassName="bg-warning-soft text-warning"
            description="On this page"
            isLoading={
              management.isLoading
            }
          />

          <SessionStatCard
            label="Confirmed"
            value={
              hasStatistics
                ? management.pageStatistics.confirmed
                : null
            }
            icon={CalendarCheck}
            iconClassName="bg-info-soft text-info"
            description="On this page"
            isLoading={
              management.isLoading
            }
          />

          <SessionStatCard
            label="Completed"
            value={
              hasStatistics
                ? management.pageStatistics.completed
                : null
            }
            icon={CheckCircle2}
            iconClassName="bg-success-soft text-success"
            description="On this page"
            isLoading={
              management.isLoading
            }
          />
        </div>
      </section>

      {/* ================================================== */}
      {/* ROLE-SPECIFIC QUICK ACTION                          */}
      {/* ================================================== */}

      <section className="flex flex-col gap-4 rounded-window border border-border bg-surface p-4 shadow-soft sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-panel bg-primary-soft text-primary">
            {isMentor ? (
              <CalendarDays size={23} />
            ) : (
              <GraduationCap size={23} />
            )}
          </div>

          <div className="min-w-0">
            <h3 className="font-semibold text-foreground">
              {isMentor
                ? "Manage Your Availability"
                : "Book a New Session"}
            </h3>

            <p className="mt-1 text-xs leading-relaxed text-muted-foreground sm:text-sm">
              {isMentor
                ? "Create and manage available mentoring time slots."
                : "Discover mentors and book an available time slot."}
            </p>
          </div>
        </div>

        <Link
          to={
            isMentor
              ? APP_ROUTES.MENTOR.AVAILABILITY
              : APP_ROUTES.STUDENT.DISCOVER_MENTORS
          }
          className={cn(
            "inline-flex min-h-11 shrink-0",
            "items-center justify-center gap-2",
            "rounded-control bg-primary px-4 py-2.5",
            "text-sm font-semibold text-primary-foreground",
            "transition-smooth hover:bg-primary-hover",
            "focus-visible:outline-none",
            "focus-visible:ring-2 focus-visible:ring-ring",
          )}
        >
          {isMentor
            ? "Manage Availability"
            : "Find Mentors"}
        </Link>
      </section>

      {/* ================================================== */}
      {/* SESSION FILTERS                                    */}
      {/* ================================================== */}

      <SessionFilters
        filters={management.filters}
        activeFilterCount={
          management.activeFilterCount
        }
        disabled={controlsDisabled}
        isFetching={
          management.isFetching
        }
        onChange={
          management.setFilters
        }
        onClear={
          management.clearFilters
        }
      />

      {/* ================================================== */}
      {/* ACTUAL SESSION RESULTS                             */}
      {/* ================================================== */}

      <div
        id="my-session-results"
        className="min-w-0 scroll-mt-24"
      >
        <SessionList
          sessions={management.sessions}
          role={user.role}
          totalSessions={
            management.totalSessions
          }
          currentPage={
            management.currentPage
          }
          pageSize={
            management.pageSize
          }
          totalPages={
            management.totalPages
          }
          hasNextPage={
            management.hasNextPage
          }
          hasPreviousPage={
            management.hasPreviousPage
          }
          hasActiveFilters={
            management.hasActiveFilters
          }
          isLoading={
            management.isLoading
          }
          isFetching={
            management.isFetching
          }
          isError={
            management.isError
          }
          errorMessage={
            management.error?.message
          }
          disabled={controlsDisabled}
          onViewDetails={
            handleViewDetails
          }
          onPageChange={
            handlePageChange
          }
          onPageSizeChange={
            handlePageSizeChange
          }
          onRetry={
            management.refreshSessions
          }
          onClearFilters={
            management.clearFilters
          }
        />
      </div>

      {/* ================================================== */}
      {/* SESSION DETAILS AND ACTIONS                        */}
      {/* ================================================== */}

      <SessionDetailsDialog
        management={management}
        workspaceEnabled={true}
        onJoinSession={(sessionId) => {
          navigate(getSessionWorkspacePath(sessionId));
        }}
      />

      {/* ================================================== */}
      {/* PAGE FOOTER                                        */}
      {/* ================================================== */}

      <MySessionsFooter />
    </div>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default MySessionsPage;