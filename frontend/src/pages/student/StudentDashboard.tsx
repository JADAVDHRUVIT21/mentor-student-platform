/**
 * Mentor Student Platform
 * Complete Student Dashboard Page
 */

import { useCallback } from "react";

import {
  AlertCircle,
  GraduationCap,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";

import { Navigate } from "react-router-dom";

// ============================================================
// STUDENT DASHBOARD COMPONENTS
// ============================================================

import StudentWelcome from "../../components/student/StudentWelcome";

import StudentStats from "../../components/student/StudentStats";

import type {
  StudentStatsProps,
} from "../../components/student/StudentStats";

import StudentUpcomingSessions from "../../components/student/StudentUpcomingSessions";

import StudentPendingRequests from "../../components/student/StudentPendingRequests";

import StudentMentorDiscovery from "../../components/student/StudentMentorDiscovery";

import StudentQuickActions from "../../components/student/StudentQuickActions";

// ============================================================
// DASHBOARD HOOK
// ============================================================

import { useStudentDashboard } from "../../hooks/useStudentDashboard";

// ============================================================
// AUTHENTICATION
// ============================================================

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
} from "../../stores/authStore";

// ============================================================
// CONFIGURATION AND UTILITIES
// ============================================================

import { APP_ROUTES } from "../../config/navigation";

import { cn } from "../../utils/cn";

// ============================================================
// ENABLED QUICK ACTIONS
// ============================================================

const ENABLED_QUICK_ACTION_PATHS: readonly string[] = [
  APP_ROUTES.STUDENT.DISCOVER_MENTORS,
  APP_ROUTES.STUDENT.SESSIONS,
  APP_ROUTES.PROFILE,
  APP_ROUTES.SETTINGS,
];

// ============================================================
// DASHBOARD SKELETON
// ============================================================

export function StudentDashboardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading student dashboard"
      className="space-y-6 lg:space-y-8"
    >
      <div
        aria-hidden="true"
        className="animate-pulse space-y-6 motion-reduce:animate-none lg:space-y-8"
      >
        {/* Welcome skeleton */}

        <div
          className={cn(
            "min-h-64",
            "rounded-window",
            "border border-border",
            "bg-surface",
            "p-6 sm:p-8",
            "shadow-soft",
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="h-7 w-36 rounded-full bg-surface-secondary" />

            <div className="h-10 w-24 rounded-control bg-surface-secondary" />
          </div>

          <div className="mt-8 flex flex-col gap-5 sm:flex-row sm:items-center">
            <div className="size-20 shrink-0 rounded-full bg-surface-secondary sm:size-24" />

            <div className="min-w-0 flex-1 space-y-4">
              <div className="h-4 w-36 max-w-full rounded-full bg-surface-secondary" />

              <div className="h-9 w-72 max-w-full rounded-control bg-surface-secondary" />

              <div className="h-4 w-full max-w-lg rounded-full bg-surface-secondary" />

              <div className="h-4 w-48 max-w-full rounded-full bg-surface-secondary" />
            </div>
          </div>
        </div>

        {/* Statistics skeleton */}

        <div className="space-y-4">
          <div className="h-6 w-40 rounded-control bg-surface-secondary" />

          <div className="h-4 w-64 max-w-full rounded-full bg-surface-secondary" />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            {Array.from(
              { length: 4 },
              (_, index) => (
                <div
                  key={index}
                  className={cn(
                    "min-h-44",
                    "rounded-panel",
                    "border border-border",
                    "bg-surface",
                    "p-5",
                    "shadow-soft",
                  )}
                >
                  <div className="size-11 rounded-control bg-surface-secondary" />

                  <div className="mt-4 h-4 w-28 max-w-full rounded-full bg-surface-secondary" />

                  <div className="mt-3 h-9 w-16 rounded-control bg-surface-secondary" />

                  <div className="mt-3 h-3 w-full rounded-full bg-surface-secondary" />
                </div>
              ),
            )}
          </div>
        </div>

        {/* Session sections skeleton */}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {Array.from(
            { length: 2 },
            (_, index) => (
              <div
                key={index}
                className="rounded-window border border-border bg-surface p-5 shadow-soft"
              >
                <div className="h-6 w-40 max-w-full rounded-control bg-surface-secondary" />

                <div className="mt-2 h-4 w-56 max-w-full rounded-full bg-surface-secondary" />

                <div className="mt-5 space-y-4">
                  {Array.from(
                    { length: 2 },
                    (_, cardIndex) => (
                      <div
                        key={cardIndex}
                        className="rounded-panel border border-border bg-background p-4"
                      >
                        <div className="flex items-center gap-3">
                          <div className="size-12 shrink-0 rounded-full bg-surface-secondary" />

                          <div className="flex-1 space-y-2">
                            <div className="h-3 w-20 rounded-full bg-surface-secondary" />

                            <div className="h-4 w-32 max-w-full rounded-full bg-surface-secondary" />
                          </div>
                        </div>

                        <div className="mt-4 h-5 w-3/4 rounded-control bg-surface-secondary" />

                        <div className="mt-3 h-3 w-full rounded-full bg-surface-secondary" />

                        <div className="mt-4 h-16 rounded-control bg-surface-secondary" />
                      </div>
                    ),
                  )}
                </div>
              </div>
            ),
          )}
        </div>

        {/* Mentor discovery skeleton */}

        <div className="rounded-window border border-border bg-surface p-5 shadow-soft">
          <div className="h-6 w-40 rounded-control bg-surface-secondary" />

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {Array.from(
              { length: 2 },
              (_, index) => (
                <div
                  key={index}
                  className="rounded-panel border border-border bg-background p-5"
                >
                  <div className="flex items-center gap-3">
                    <div className="size-14 shrink-0 rounded-full bg-surface-secondary" />

                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-32 max-w-full rounded-full bg-surface-secondary" />

                      <div className="h-3 w-full rounded-full bg-surface-secondary" />
                    </div>
                  </div>

                  <div className="mt-5 h-20 rounded-control bg-surface-secondary" />

                  <div className="mt-4 h-4 w-3/4 rounded-full bg-surface-secondary" />
                </div>
              ),
            )}
          </div>
        </div>
      </div>

      <span className="sr-only">
        Loading your student dashboard.
      </span>
    </div>
  );
}

// ============================================================
// DASHBOARD ERROR PROPS
// ============================================================

interface StudentDashboardErrorProps {
  isRetrying?: boolean;

  onRetry: () => void | Promise<void>;
}

// ============================================================
// COMPLETE DASHBOARD ERROR
// ============================================================

function StudentDashboardError({
  isRetrying = false,
  onRetry,
}: StudentDashboardErrorProps) {
  return (
    <section
      role="alert"
      className={cn(
        "flex min-h-[55dvh]",
        "flex-col items-center justify-center",
        "rounded-window",
        "border border-border",
        "bg-surface",
        "px-5 py-12",
        "text-center",
        "shadow-soft",
      )}
    >
      <div
        className={cn(
          "mb-5 flex size-20",
          "items-center justify-center",
          "rounded-window",
          "bg-danger-soft",
          "text-danger",
        )}
      >
        <AlertCircle
          size={38}
          strokeWidth={1.6}
          aria-hidden="true"
        />
      </div>

      <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
        Unable to load your dashboard
      </h1>

      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
        We could not retrieve your student
        dashboard information. Please check
        your connection and try again.
      </p>

      <button
        type="button"
        disabled={isRetrying}
        onClick={() => {
          void onRetry();
        }}
        className={cn(
          "mt-6 inline-flex min-h-11",
          "items-center justify-center gap-2",
          "rounded-control",
          "bg-primary px-5 py-2.5",
          "text-sm font-medium",
          "text-primary-foreground",
          "transition-smooth",
          "hover:bg-primary-hover",
          "focus-visible:outline-none",
          "focus-visible:ring-2",
          "focus-visible:ring-ring",
          "disabled:cursor-not-allowed",
          "disabled:opacity-60",
        )}
      >
        <RefreshCw
          size={17}
          aria-hidden="true"
          className={cn(
            isRetrying &&
              "animate-spin motion-reduce:animate-none",
          )}
        />

        {isRetrying
          ? "Retrying..."
          : "Try Again"}
      </button>
    </section>
  );
}

// ============================================================
// DASHBOARD NOTICE PROPS
// ============================================================

interface DashboardNoticeProps {
  title: string;

  message: string;

  isRetrying?: boolean;

  onRetry?: () => void | Promise<void>;
}

// ============================================================
// PARTIAL ERROR AND PROFILE ERROR NOTICE
// ============================================================

function DashboardNotice({
  title,
  message,
  isRetrying = false,
  onRetry,
}: DashboardNoticeProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-3",
        "rounded-panel",
        "border border-warning/20",
        "bg-warning-soft",
        "p-4",
        "sm:flex-row sm:items-center",
      )}
    >
      <AlertCircle
        size={21}
        aria-hidden="true"
        className="shrink-0 text-warning"
      />

      <div className="min-w-0 flex-1">
        <h2 className="text-sm font-semibold text-foreground">
          {title}
        </h2>

        <p className="mt-1 wrap-break-word text-sm leading-relaxed text-muted-foreground">
          {message}
        </p>
      </div>

      {onRetry && (
        <button
          type="button"
          disabled={isRetrying}
          onClick={() => {
            void onRetry();
          }}
          className={cn(
            "inline-flex min-h-9 shrink-0",
            "items-center justify-center gap-2",
            "rounded-control",
            "border border-border",
            "bg-surface px-3 py-2",
            "text-xs font-medium",
            "text-foreground",
            "transition-smooth",
            "hover:bg-surface-hover",
            "focus-visible:outline-none",
            "focus-visible:ring-2",
            "focus-visible:ring-ring",
            "disabled:opacity-50",
          )}
        >
          <RefreshCw
            size={14}
            aria-hidden="true"
            className={cn(
              isRetrying &&
                "animate-spin motion-reduce:animate-none",
            )}
          />

          {isRetrying
            ? "Retrying..."
            : "Retry"}
        </button>
      )}
    </div>
  );
}

// ============================================================
// BACKGROUND REFRESH INDICATOR
// ============================================================

function DashboardRefreshing() {
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-2",
        "rounded-control",
        "border border-border",
        "bg-surface",
        "px-3 py-2",
        "text-xs",
        "text-muted-foreground",
      )}
    >
      <RefreshCw
        size={14}
        aria-hidden="true"
        className="shrink-0 animate-spin motion-reduce:animate-none"
      />

      Updating your dashboard information...
    </div>
  );
}

// ============================================================
// DASHBOARD FOOTER
// ============================================================

function StudentDashboardFooter() {
  return (
    <footer
      className={cn(
        "flex flex-col gap-3",
        "border-t border-border",
        "pt-5",
        "text-xs text-muted-foreground",
        "sm:flex-row sm:items-center",
        "sm:justify-between",
      )}
    >
      <div className="flex items-center gap-2">
        <GraduationCap
          size={17}
          aria-hidden="true"
          className="shrink-0 text-primary"
        />

        <span>
          Mentor Student Platform
          {" · "}
          Student Workspace
        </span>
      </div>

      <div className="flex items-center gap-2">
        <ShieldCheck
          size={15}
          aria-hidden="true"
          className="shrink-0"
        />

        <span>
          Protected student workspace
        </span>
      </div>
    </footer>
  );
}

// ============================================================
// COMPLETE STUDENT DASHBOARD
// ============================================================

export function StudentDashboard() {
  // ----------------------------------------------------------
  // Authentication state
  // ----------------------------------------------------------

  const user = useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  // ----------------------------------------------------------
  // Actual dashboard data
  // ----------------------------------------------------------

  const {
    hasStudentProfile,

    isProfileMissing,

    statistics,

    upcomingSessions,

    pendingRequests,

    mentors,

    upcomingSessionsTotal,

    pendingRequestsTotal,

    mentorsTotal,

    hasMoreUpcomingSessions,

    hasMorePendingRequests,

    hasMoreMentors,

    errors,

    profileQuery,

    totalSessionsQuery,

    pendingRequestsQuery,

    upcomingSessionsQuery,

    completedSessionsQuery,

    mentorsQuery,

    cancelSession,

    isCancellingSession,

    cancellingSessionId,

    refreshDashboard,
  } = useStudentDashboard();

  // ----------------------------------------------------------
  // Combined dashboard query states
  // ----------------------------------------------------------

  const dashboardQueries = [
    profileQuery,

    totalSessionsQuery,

    pendingRequestsQuery,

    upcomingSessionsQuery,

    completedSessionsQuery,

    mentorsQuery,
  ];

  const isFetching =
    dashboardQueries.some(
      (query) => query.isFetching,
    );

  const isLoading =
    dashboardQueries.some(
      (query) =>
        query.isPending &&
        query.data === undefined,
    );

  const hasData =
    dashboardQueries.some(
      (query) =>
        query.data !== undefined,
    );

  const hasError =
    dashboardQueries.some(
      (query) => query.isError,
    );

  const hasCompleteError =
    !hasData &&
    dashboardQueries.every(
      (query) => query.isError,
    );

  const hasPartialError =
    hasError &&
    !hasCompleteError;

  // ==========================================================
  // REFRESH HANDLERS
  // ==========================================================

  const handleRefresh = useCallback(
    async (): Promise<void> => {
      await refreshDashboard();
    },
    [refreshDashboard],
  );

  const handleProfileRetry =
    async (): Promise<void> => {
      await profileQuery.refetch();
    };

  const handleTotalSessionsRetry =
    async (): Promise<void> => {
      await totalSessionsQuery.refetch();
    };

  const handlePendingRequestsRetry =
    async (): Promise<void> => {
      await pendingRequestsQuery.refetch();
    };

  const handleUpcomingSessionsRetry =
    async (): Promise<void> => {
      await upcomingSessionsQuery.refetch();
    };

  const handleCompletedSessionsRetry =
    async (): Promise<void> => {
      await completedSessionsQuery.refetch();
    };

  const handleMentorsRetry =
    async (): Promise<void> => {
      await mentorsQuery.refetch();
    };

  // ==========================================================
  // INDIVIDUAL STATISTIC STATES
  // ==========================================================

  const statisticStates: StudentStatsProps["states"] = {
    totalSessions: {
      isLoading:
        totalSessionsQuery.isPending,

      isFetching:
        totalSessionsQuery.isFetching,

      isError:
        totalSessionsQuery.isError,

      onRetry:
        handleTotalSessionsRetry,
    },

    pendingRequests: {
      isLoading:
        pendingRequestsQuery.isPending,

      isFetching:
        pendingRequestsQuery.isFetching,

      isError:
        pendingRequestsQuery.isError,

      onRetry:
        handlePendingRequestsRetry,
    },

    upcomingSessions: {
      isLoading:
        upcomingSessionsQuery.isPending,

      isFetching:
        upcomingSessionsQuery.isFetching,

      isError:
        upcomingSessionsQuery.isError,

      onRetry:
        handleUpcomingSessionsRetry,
    },

    completedSessions: {
      isLoading:
        completedSessionsQuery.isPending,

      isFetching:
        completedSessionsQuery.isFetching,

      isError:
        completedSessionsQuery.isError,

      onRetry:
        handleCompletedSessionsRetry,
    },
  };

  // ==========================================================
  // AUTHENTICATION GUARDS
  // ==========================================================

  if (authStatus === "initializing") {
    return <StudentDashboardSkeleton />;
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
    !user.is_active ||
    user.role !== "student"
  ) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  // ==========================================================
  // INITIAL DASHBOARD LOADING
  // ==========================================================

  if (isLoading && !hasData && !hasError) {
    return <StudentDashboardSkeleton />;
  }

  // ==========================================================
  // COMPLETE DASHBOARD ERROR
  // ==========================================================

  if (hasCompleteError) {
    return (
      <StudentDashboardError
        isRetrying={isFetching}
        onRetry={handleRefresh}
      />
    );
  }

  // ==========================================================
  // COMPLETE DASHBOARD RENDER
  // ==========================================================

  return (
    <div
      className={cn(
        "mx-auto w-full min-w-0",
        "space-y-6 lg:space-y-8",
        "animate-fade-in",
        "motion-reduce:animate-none",
      )}
    >
      {/* ================================================== */}
      {/* 1. PERSONALIZED STUDENT WELCOME                    */}
      {/* ================================================== */}

      <StudentWelcome
        fullName={user.full_name}
        avatarUrl={user.avatar_url}
        hasStudentProfile={hasStudentProfile}
        isProfileMissing={isProfileMissing}
        isRefreshing={isFetching}
        onRefresh={handleRefresh}
      />

      {/* ================================================== */}
      {/* 2. PARTIAL DASHBOARD ERROR                         */}
      {/* ================================================== */}

      {hasPartialError && (
        <DashboardNotice
          title="Some dashboard information is unavailable"
          message="Certain sections could not be refreshed. Previously loaded information may still be displayed. You can retry the affected sections individually or refresh the entire dashboard."
          isRetrying={isFetching}
          onRetry={handleRefresh}
        />
      )}

      {/* ================================================== */}
      {/* 3. BACKGROUND REFRESH                              */}
      {/* ================================================== */}

      {isFetching &&
        hasData &&
        !hasPartialError && (
          <DashboardRefreshing />
        )}

      {/* ================================================== */}
      {/* 4. STUDENT PROFILE ERROR                           */}
      {/* ================================================== */}

      {profileQuery.isError && (
        <DashboardNotice
          title="Unable to load student profile"
          message={
            errors.profile?.message ||
            "Your student profile information could not be retrieved."
          }
          isRetrying={
            profileQuery.isFetching
          }
          onRetry={
            handleProfileRetry
          }
        />
      )}

      {/* ================================================== */}
      {/* 5. STUDENT STATISTICS                              */}
      {/* ================================================== */}

      <StudentStats
        statistics={statistics}
        states={statisticStates}
      />

      {/* ================================================== */}
      {/* 6. SESSION MANAGEMENT OVERVIEW                     */}
      {/* ================================================== */}

      <div
        className={cn(
          "grid grid-cols-1",
          "items-start",
          "gap-5 lg:gap-6",
          "xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]",
        )}
      >
        {/* Upcoming confirmed sessions */}

        <StudentUpcomingSessions
          sessions={upcomingSessions}
          total={upcomingSessionsTotal}
          hasMore={hasMoreUpcomingSessions}
          isLoading={
            upcomingSessionsQuery.isPending
          }
          isFetching={
            upcomingSessionsQuery.isFetching
          }
          isError={
            upcomingSessionsQuery.isError
          }
          errorMessage={
            errors.upcomingSessions?.message
          }
          onRetry={
            handleUpcomingSessionsRetry
          }
        />

        {/* Pending booking requests */}

        <StudentPendingRequests
          requests={pendingRequests}
          total={pendingRequestsTotal}
          hasMore={hasMorePendingRequests}
          isLoading={
            pendingRequestsQuery.isPending
          }
          isFetching={
            pendingRequestsQuery.isFetching
          }
          isError={
            pendingRequestsQuery.isError
          }
          errorMessage={
            errors.pendingRequests?.message
          }
          isCancellingSession={
            isCancellingSession
          }
          cancellingSessionId={
            cancellingSessionId
          }
          onCancel={cancelSession}
          onRetry={
            handlePendingRequestsRetry
          }
        />
      </div>

      {/* ================================================== */}
      {/* 7. MENTOR DISCOVERY                                */}
      {/* ================================================== */}

      <StudentMentorDiscovery
        mentors={mentors}
        total={mentorsTotal}
        hasMore={hasMoreMentors}
        isLoading={
          mentorsQuery.isPending
        }
        isFetching={
          mentorsQuery.isFetching
        }
        isError={
          mentorsQuery.isError
        }
        errorMessage={
          errors.mentors?.message
        }
        onRetry={
          handleMentorsRetry
        }
      />

      {/* ================================================== */}
      {/* 8. STUDENT QUICK ACTIONS                           */}
      {/* ================================================== */}

      <StudentQuickActions
        hasStudentProfile={
          hasStudentProfile
        }
        enabledPaths={
          ENABLED_QUICK_ACTION_PATHS
        }
      />

      {/* ================================================== */}
      {/* 9. DASHBOARD FOOTER                                */}
      {/* ================================================== */}

      <StudentDashboardFooter />
    </div>
  );
}

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default StudentDashboard;