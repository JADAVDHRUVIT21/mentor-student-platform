/**
 * Mentor Student Platform
 * Mentor Dashboard Page
 */

import { useCallback } from "react";

import {
  AlertCircle,
  RefreshCw,
} from "lucide-react";

import { Navigate } from "react-router-dom";

import { MentorWelcome } from "../../components/mentor/MentorWelcome";

import {
  MentorStats,
} from "../../components/mentor/MentorStats";

import type {
  MentorStatsProps,
} from "../../components/mentor/MentorStats";

import {
  MentorUpcomingSessions,
} from "../../components/mentor/MentorUpcomingSessions";

import {
  MentorPendingRequests,
} from "../../components/mentor/MentorPendingRequests";

import {
  MentorAvailabilityOverview,
} from "../../components/mentor/MentorAvailabilityOverview";

import {
  MentorQuickActions,
} from "../../components/mentor/MentorQuickActions";

import {
  MentorDashboardFeedback,
  MentorDashboardSkeleton,
} from "../../components/mentor/MentorDashboardFeedback";

import {
  useMentorDashboard,
} from "../../hooks/useMentorDashboard";

import {
  useAuthStore,
  selectAuthStatus,
} from "../../stores/authStore";

import { APP_ROUTES } from "../../config/navigation";

import { cn } from "../../utils/cn";

// ============================================================
// DASHBOARD CONFIGURATION
// ============================================================

/**
 * Enable navigation destinations only after their
 * corresponding pages have been implemented.
 */

const ENABLED_QUICK_ACTION_PATHS: readonly string[] = [
  APP_ROUTES.MENTOR.AVAILABILITY,
  APP_ROUTES.MENTOR.SESSIONS,
  APP_ROUTES.PROFILE,
  APP_ROUTES.SETTINGS,
];

// ============================================================
// PROFILE ERROR COMPONENT
// ============================================================

interface ProfileErrorNoticeProps {
  message?: string | null;

  isFetching: boolean;

  onRetry: () => void | Promise<void>;
}

function ProfileErrorNotice({
  message,
  isFetching,
  onRetry,
}: ProfileErrorNoticeProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col gap-3",
        "rounded-panel",
        "border border-warning/20",
        "bg-warning-soft p-4",
        "sm:flex-row sm:items-center",
        "sm:justify-between",
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <AlertCircle
          size={20}
          className="mt-0.5 shrink-0 text-warning"
          aria-hidden="true"
        />

        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-warning">
            Unable to load mentor profile
          </h2>

          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            {message ||
              "Your mentor profile information is temporarily unavailable."}
          </p>
        </div>
      </div>

      <button
        type="button"
        disabled={isFetching}
        onClick={() => {
          void onRetry();
        }}
        className={cn(
          "inline-flex min-h-10 shrink-0",
          "items-center justify-center gap-2",
          "rounded-control",
          "border border-border",
          "bg-surface px-4",
          "text-sm font-medium text-foreground",
          "transition-smooth",
          "hover:bg-surface-hover",
          "focus-visible:outline-none",
          "focus-visible:ring-2",
          "focus-visible:ring-ring",
          "disabled:cursor-not-allowed",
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
          : "Retry Profile"}
      </button>
    </div>
  );
}

// ============================================================
// MENTOR DASHBOARD PAGE
// ============================================================

export function MentorDashboard() {
  const authStatus = useAuthStore(
    selectAuthStatus,
  );

  // ----------------------------------------------------------
  // Real dashboard data
  // ----------------------------------------------------------

  const dashboard = useMentorDashboard();

  const {
    user,

    isEnabled,

    hasMentorProfile,
    isProfileMissing,

    statistics,

    pendingRequests,
    upcomingSessions,
    availabilitySlots,

    pendingRequestsTotal,
    upcomingSessionsTotal,
    availabilityTotal,

    hasMorePendingRequests,
    hasMoreUpcomingSessions,
    hasMoreAvailability,

    isLoading,
    isFetching,
    hasData,
    hasPartialError,
    hasCompleteError,

    errors,

    profileQuery,
    totalSessionsQuery,
    completedSessionsQuery,
    pendingRequestsQuery,
    upcomingSessionsQuery,
    availabilityQuery,

    acceptSession,
    rejectSession,

    isUpdatingSession,
    acceptingSessionId,
    rejectingSessionId,

    refreshDashboard,
  } = dashboard;

  // ----------------------------------------------------------
  // Dashboard refresh
  // ----------------------------------------------------------

  const handleRefresh = useCallback(async () => {
    await refreshDashboard();
  }, [refreshDashboard]);

  // ----------------------------------------------------------
  // Individual query retry handlers
  // ----------------------------------------------------------

  const retryProfile = async () => {
    await profileQuery.refetch();
  };

  const retryTotalSessions = async () => {
    await totalSessionsQuery.refetch();
  };

  const retryCompletedSessions = async () => {
    await completedSessionsQuery.refetch();
  };

  const retryPendingRequests = async () => {
    await pendingRequestsQuery.refetch();
  };

  const retryUpcomingSessions = async () => {
    await upcomingSessionsQuery.refetch();
  };

  const retryAvailability = async () => {
    await availabilityQuery.refetch();
  };

  // ----------------------------------------------------------
  // Individual statistics states
  // ----------------------------------------------------------

  const statisticStates: MentorStatsProps["states"] = {
    totalSessions: {
      isLoading: totalSessionsQuery.isPending,

      isFetching: totalSessionsQuery.isFetching,

      isError: totalSessionsQuery.isError,

      onRetry: retryTotalSessions,
    },

    pendingRequests: {
      isLoading: pendingRequestsQuery.isPending,

      isFetching: pendingRequestsQuery.isFetching,

      isError: pendingRequestsQuery.isError,

      onRetry: retryPendingRequests,
    },

    upcomingSessions: {
      isLoading: upcomingSessionsQuery.isPending,

      isFetching: upcomingSessionsQuery.isFetching,

      isError: upcomingSessionsQuery.isError,

      onRetry: retryUpcomingSessions,
    },

    completedSessions: {
      isLoading: completedSessionsQuery.isPending,

      isFetching: completedSessionsQuery.isFetching,

      isError: completedSessionsQuery.isError,

      onRetry: retryCompletedSessions,
    },

    activeAvailabilitySlots: {
      isLoading: availabilityQuery.isPending,

      isFetching: availabilityQuery.isFetching,

      isError: availabilityQuery.isError,

      onRetry: retryAvailability,
    },
  };

  // ----------------------------------------------------------
  // Authentication protection
  // ----------------------------------------------------------

  if (authStatus === "initializing") {
    return <MentorDashboardSkeleton />;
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
    user.role !== "mentor"
  ) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  // The dashboard hook disables queries during
  // invalid authentication or logout transitions.

  if (!isEnabled) {
    return <MentorDashboardSkeleton />;
  }

  // ----------------------------------------------------------
  // Dashboard-wide feedback
  // ----------------------------------------------------------

  const showInitialLoading =
    isLoading && !hasData;

  const showBlockingFeedback =
    showInitialLoading || hasCompleteError;

  const dashboardFeedback = (
    <MentorDashboardFeedback
      isLoading={isLoading}
      isFetching={isFetching}
      hasData={hasData}
      hasPartialError={hasPartialError}
      hasCompleteError={hasCompleteError}
      onRetry={handleRefresh}
    />
  );

  if (showBlockingFeedback) {
    return (
      <div className="min-w-0">
        {dashboardFeedback}
      </div>
    );
  }

  // ----------------------------------------------------------
  // Complete dashboard
  // ----------------------------------------------------------

  return (
    <div
      className={cn(
        "mx-auto w-full min-w-0",
        "space-y-5 sm:space-y-6",
        "animate-fade-in",
      )}
    >
      {/* Personalized welcome section */}

      <MentorWelcome
        fullName={user.full_name}
        avatarUrl={user.avatar_url}
        hasMentorProfile={hasMentorProfile}
        isProfileMissing={isProfileMissing}
        isRefreshing={isFetching}
        onRefresh={handleRefresh}
      />

      {/* Dashboard-wide feedback */}

      {dashboardFeedback}

      {/* Profile-specific error */}

      {profileQuery.isError && (
        <ProfileErrorNotice
          message={errors.profile?.message}
          isFetching={profileQuery.isFetching}
          onRetry={retryProfile}
        />
      )}

      {/* Real statistics */}

      <MentorStats
        statistics={statistics}
        states={statisticStates}
      />

      {/* Main dashboard workspace */}

      <div
        className={cn(
          "grid min-w-0",
          "grid-cols-1 items-start gap-5",
          "sm:gap-6",
          "xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]",
        )}
      >
        {/* Left column */}

        <div className="min-w-0 space-y-5 sm:space-y-6">
          {/* Upcoming mentoring sessions */}

          <MentorUpcomingSessions
            sessions={upcomingSessions}
            total={upcomingSessionsTotal}
            hasMore={hasMoreUpcomingSessions}
            isLoading={upcomingSessionsQuery.isPending}
            isFetching={upcomingSessionsQuery.isFetching}
            isError={upcomingSessionsQuery.isError}
            errorMessage={
              errors.upcomingSessions?.message
            }
            onRetry={retryUpcomingSessions}
          />

          {/* Mentor availability overview */}

          <MentorAvailabilityOverview
            slots={availabilitySlots}
            total={availabilityTotal}
            hasMore={hasMoreAvailability}
            isLoading={availabilityQuery.isPending}
            isFetching={availabilityQuery.isFetching}
            isError={availabilityQuery.isError}
            errorMessage={
              errors.availability?.message
            }
            onRetry={retryAvailability}
          />
        </div>

        {/* Right column */}

        <div className="min-w-0 space-y-5 sm:space-y-6">
          {/* Pending student requests */}

          <MentorPendingRequests
            requests={pendingRequests}
            total={pendingRequestsTotal}
            hasMore={hasMorePendingRequests}
            isLoading={pendingRequestsQuery.isPending}
            isFetching={pendingRequestsQuery.isFetching}
            isError={pendingRequestsQuery.isError}
            errorMessage={
              errors.pendingRequests?.message
            }
            isUpdatingSession={isUpdatingSession}
            acceptingSessionId={acceptingSessionId}
            rejectingSessionId={rejectingSessionId}
            onAccept={acceptSession}
            onReject={rejectSession}
            onRetry={retryPendingRequests}
          />

          {/* Quick workspace actions */}

          <MentorQuickActions
            hasMentorProfile={hasMentorProfile}
            enabledPaths={ENABLED_QUICK_ACTION_PATHS}
          />
        </div>
      </div>

      {/* Dashboard footer */}

      <footer
        className={cn(
          "border-t border-border",
          "py-4 text-center",
        )}
      >
        <p className="text-xs text-muted-foreground">
          Mentor Student Platform
          <span
            aria-hidden="true"
            className="mx-2"
          >
            ·
          </span>
          Mentor Workspace
        </p>
      </footer>
    </div>
  );
}

export default MentorDashboard;