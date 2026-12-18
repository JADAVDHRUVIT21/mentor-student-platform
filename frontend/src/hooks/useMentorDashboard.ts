/**
 * Mentor Student Platform
 * Mentor Dashboard Data Hook
 *
 * Retrieves real dashboard data using authenticated
 * API services and TanStack React Query.
 */

import {
  useCallback,
  useMemo,
} from "react";

import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
  getAuthGeneration,
  isLogoutInProgress,
} from "../stores/authStore";

import { mentorApi } from "../api/mentor";
import { sessionApi } from "../api/session";
import { availabilityApi } from "../api/availability";

import { queryKeys } from "../lib/queryKeys";
import { QUERY_CONFIG } from "../lib/queryClient";

import { normalizeApiError } from "../utils/apiError";

import {
  SESSION_STATUS,
} from "../types/session";

import type {
  SessionStatus,
  SessionListParams,
  SessionDetailResponse,
  SessionRejectRequest,
} from "../types/session";

import type {
  MentorAvailabilityListParams,
} from "../types/availability";

// ============================================================
// DASHBOARD CONFIGURATION
// ============================================================

export const MENTOR_DASHBOARD_CONFIG = Object.freeze({
  UPCOMING_SESSION_LIMIT: 5,

  PENDING_REQUEST_LIMIT: 5,

  AVAILABILITY_LIMIT: 5,

  STATISTICS_PAGE_SIZE: 1,
} as const);

// ============================================================
// DASHBOARD STATISTICS
// ============================================================

export interface MentorDashboardStatistics {
  totalSessions: number | null;

  pendingRequests: number | null;

  upcomingSessions: number | null;

  completedSessions: number | null;

  activeAvailabilitySlots: number | null;
}

// ============================================================
// DASHBOARD MUTATION VARIABLES
// ============================================================

interface DashboardMutationContext {
  userId: string;
  authGeneration: number;
}

interface AcceptSessionVariables
  extends DashboardMutationContext {
  sessionId: string;
}

interface RejectSessionVariables
  extends DashboardMutationContext {
  sessionId: string;
  payload?: SessionRejectRequest | null;
}

// ============================================================
// QUERY PARAMETERS
// ============================================================

const TOTAL_SESSIONS_PARAMS: SessionListParams = {
  page: 1,

  page_size:
    MENTOR_DASHBOARD_CONFIG.STATISTICS_PAGE_SIZE,
};

const COMPLETED_SESSIONS_PARAMS: SessionListParams = {
  status: SESSION_STATUS.COMPLETED,

  page: 1,

  page_size:
    MENTOR_DASHBOARD_CONFIG.STATISTICS_PAGE_SIZE,
};

const PENDING_SESSIONS_PARAMS: SessionListParams = {
  status: SESSION_STATUS.PENDING,

  page: 1,

  page_size:
    MENTOR_DASHBOARD_CONFIG.PENDING_REQUEST_LIMIT,
};

const UPCOMING_SESSIONS_PARAMS: SessionListParams = {
  status: SESSION_STATUS.CONFIRMED,

  upcoming_only: true,

  page: 1,

  page_size:
    MENTOR_DASHBOARD_CONFIG.UPCOMING_SESSION_LIMIT,
};

const AVAILABILITY_PARAMS: MentorAvailabilityListParams = {
  is_active: true,

  page: 1,

  page_size:
    MENTOR_DASHBOARD_CONFIG.AVAILABILITY_LIMIT,
};

// ============================================================
// AUTHENTICATION CONTEXT VALIDATION
// ============================================================

function isCurrentMentorContext(
  context: DashboardMutationContext,
): boolean {
  const state = useAuthStore.getState();

  return (
    !isLogoutInProgress() &&
    getAuthGeneration() === context.authGeneration &&
    state.status === "authenticated" &&
    state.user?.id === context.userId &&
    state.user.role === "mentor" &&
    state.user.is_active === true
  );
}

function assertCurrentMentorContext(
  context: DashboardMutationContext,
): void {
  if (!isCurrentMentorContext(context)) {
    throw new Error(
      "Your authentication session has changed. Please try again.",
    );
  }
}

// ============================================================
// SESSION SORTING UTILITIES
// ============================================================

function sortSessionsByScheduledStart(
  sessions: readonly SessionDetailResponse[],
): SessionDetailResponse[] {
  return [...sessions].sort(
    (first, second) =>
      Date.parse(first.scheduled_start) -
      Date.parse(second.scheduled_start),
  );
}

function sortSessionsByCreatedAt(
  sessions: readonly SessionDetailResponse[],
): SessionDetailResponse[] {
  return [...sessions].sort(
    (first, second) =>
      Date.parse(second.created_at) -
      Date.parse(first.created_at),
  );
}

// ============================================================
// SESSION STATUS UTILITY
// ============================================================

export function isPendingDashboardSession(
  status: SessionStatus,
): boolean {
  return status === SESSION_STATUS.PENDING;
}

// ============================================================
// MENTOR DASHBOARD HOOK
// ============================================================

export function useMentorDashboard() {
  const queryClient = useQueryClient();

  const user = useAuthStore(selectUser);

  const authStatus = useAuthStore(
    selectAuthStatus,
  );

  const userId = user?.id ?? "";

  const isEnabled =
    authStatus === "authenticated" &&
    user !== null &&
    user.role === "mentor" &&
    user.is_active === true &&
    !isLogoutInProgress();

  // ==========================================================
  // MENTOR PROFILE QUERY
  // ==========================================================

  const profileQuery = useQuery({
    queryKey: queryKeys.mentors.myProfile(userId),

    queryFn: async ({ signal }) => {
      try {
        return await mentorApi.getMyProfile({
          signal,
        });
      } catch (error) {
        const normalized = normalizeApiError(error);

        // A newly registered mentor may not have
        // created a professional profile yet.
        if (normalized.status === 404) {
          return null;
        }

        throw error;
      }
    },

    enabled: isEnabled,

    staleTime: QUERY_CONFIG.PROFILE_STALE_TIME,
  });

  // ==========================================================
  // TOTAL SESSIONS QUERY
  // ==========================================================

  const totalSessionsQuery = useQuery({
    queryKey: queryKeys.sessions.list(
      userId,
      TOTAL_SESSIONS_PARAMS,
    ),

    queryFn: ({ signal }) =>
      sessionApi.getMySessions(
        TOTAL_SESSIONS_PARAMS,
        { signal },
      ),

    enabled: isEnabled,

    staleTime: QUERY_CONFIG.DASHBOARD_STALE_TIME,
  });

  // ==========================================================
  // COMPLETED SESSIONS QUERY
  // ==========================================================

  const completedSessionsQuery = useQuery({
    queryKey: queryKeys.sessions.list(
      userId,
      COMPLETED_SESSIONS_PARAMS,
    ),

    queryFn: ({ signal }) =>
      sessionApi.getMySessions(
        COMPLETED_SESSIONS_PARAMS,
        { signal },
      ),

    enabled: isEnabled,

    staleTime: QUERY_CONFIG.DASHBOARD_STALE_TIME,
  });

  // ==========================================================
  // PENDING SESSION REQUESTS QUERY
  // ==========================================================

  const pendingRequestsQuery = useQuery({
    queryKey: queryKeys.sessions.list(
      userId,
      PENDING_SESSIONS_PARAMS,
    ),

    queryFn: ({ signal }) =>
      sessionApi.getMySessions(
        PENDING_SESSIONS_PARAMS,
        { signal },
      ),

    enabled: isEnabled,

    staleTime: QUERY_CONFIG.SESSION_STALE_TIME,
  });

  // ==========================================================
  // UPCOMING SESSIONS QUERY
  // ==========================================================

  const upcomingSessionsQuery = useQuery({
    queryKey: queryKeys.sessions.list(
      userId,
      UPCOMING_SESSIONS_PARAMS,
    ),

    queryFn: ({ signal }) =>
      sessionApi.getMySessions(
        UPCOMING_SESSIONS_PARAMS,
        { signal },
      ),

    enabled: isEnabled,

    staleTime: QUERY_CONFIG.SESSION_STALE_TIME,
  });

  // ==========================================================
  // MENTOR AVAILABILITY QUERY
  // ==========================================================

  const availabilityQuery = useQuery({
    queryKey: queryKeys.availability.myList(
      userId,
      AVAILABILITY_PARAMS,
    ),

    queryFn: ({ signal }) =>
      availabilityApi.getMyAvailability(
        AVAILABILITY_PARAMS,
        { signal },
      ),

    enabled: isEnabled,

    staleTime: QUERY_CONFIG.AVAILABILITY_STALE_TIME,
  });

  // ==========================================================
  // DASHBOARD STATISTICS
  // ==========================================================

  const statistics = useMemo<MentorDashboardStatistics>(
    () => ({
      totalSessions:
        totalSessionsQuery.data?.total ?? null,

      pendingRequests:
        pendingRequestsQuery.data?.total ?? null,

      upcomingSessions:
        upcomingSessionsQuery.data?.total ?? null,

      completedSessions:
        completedSessionsQuery.data?.total ?? null,

      activeAvailabilitySlots:
        availabilityQuery.data?.total ?? null,
    }),
    [
      totalSessionsQuery.data,
      pendingRequestsQuery.data,
      upcomingSessionsQuery.data,
      completedSessionsQuery.data,
      availabilityQuery.data,
    ],
  );

  // ==========================================================
  // PENDING REQUESTS
  // ==========================================================

  const pendingRequests = useMemo(
    () =>
      sortSessionsByCreatedAt(
        pendingRequestsQuery.data?.items ?? [],
      ),
    [pendingRequestsQuery.data],
  );

  // ==========================================================
  // UPCOMING SESSIONS
  // ==========================================================

  const upcomingSessions = useMemo(
    () =>
      sortSessionsByScheduledStart(
        upcomingSessionsQuery.data?.items ?? [],
      ),
    [upcomingSessionsQuery.data],
  );

  // ==========================================================
  // AVAILABILITY SLOTS
  // ==========================================================

  const availabilitySlots = useMemo(
    () =>
      [...(availabilityQuery.data?.items ?? [])].sort(
        (first, second) =>
          Date.parse(first.start_time) -
          Date.parse(second.start_time),
      ),
    [availabilityQuery.data],
  );

  // ==========================================================
  // INVALIDATE DASHBOARD DATA
  // ==========================================================

  const invalidateDashboard = useCallback(
    async (context: DashboardMutationContext) => {
      if (!isCurrentMentorContext(context)) {
        return;
      }

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.sessions.all(
            context.userId,
          ),
        }),

        queryClient.invalidateQueries({
          queryKey: queryKeys.availability.all(
            context.userId,
          ),
        }),

        queryClient.invalidateQueries({
          queryKey: queryKeys.dashboard.all(
            context.userId,
          ),
        }),
      ]);
    },
    [queryClient],
  );

  // ==========================================================
  // ACCEPT SESSION MUTATION
  // ==========================================================

  const acceptSessionMutation = useMutation({
    mutationKey: [
      "mentor-dashboard",
      userId,
      "accept-session",
    ],

    scope: {
      id: `mentor-dashboard-session-actions:${userId}`,
    },

    mutationFn: async (
      variables: AcceptSessionVariables,
    ) => {
      assertCurrentMentorContext(variables);

      const response =
        await sessionApi.acceptSession(
          variables.sessionId,
        );

      assertCurrentMentorContext(variables);

      return response;
    },

    onSuccess: async (response, variables) => {
      if (!isCurrentMentorContext(variables)) {
        return;
      }

      queryClient.setQueryData(
        queryKeys.sessions.detail(
          variables.userId,
          response.session.id,
        ),
        response.session,
      );

      await invalidateDashboard(variables);
    },

    onError: async (_error, variables) => {
      await invalidateDashboard(variables);
    },

    retry: false,
  });

  // ==========================================================
  // REJECT SESSION MUTATION
  // ==========================================================

  const rejectSessionMutation = useMutation({
    mutationKey: [
      "mentor-dashboard",
      userId,
      "reject-session",
    ],

    scope: {
      id: `mentor-dashboard-session-actions:${userId}`,
    },

    mutationFn: async (
      variables: RejectSessionVariables,
    ) => {
      assertCurrentMentorContext(variables);

      const response =
        await sessionApi.rejectSession(
          variables.sessionId,
          variables.payload,
        );

      assertCurrentMentorContext(variables);

      return response;
    },

    onSuccess: async (response, variables) => {
      if (!isCurrentMentorContext(variables)) {
        return;
      }

      queryClient.setQueryData(
        queryKeys.sessions.detail(
          variables.userId,
          response.session.id,
        ),
        response.session,
      );

      await invalidateDashboard(variables);
    },

    onError: async (_error, variables) => {
      await invalidateDashboard(variables);
    },

    retry: false,
  });

  // ==========================================================
  // ACCEPT SESSION ACTION
  // ==========================================================

  const acceptSession = async (
    sessionId: string,
  ) => {
    const context: DashboardMutationContext = {
      userId,

      authGeneration: getAuthGeneration(),
    };

    assertCurrentMentorContext(context);

    return acceptSessionMutation.mutateAsync({
      ...context,
      sessionId,
    });
  };

  // ==========================================================
  // REJECT SESSION ACTION
  // ==========================================================

  const rejectSession = async (
    sessionId: string,
    payload?: SessionRejectRequest | null,
  ) => {
    const context: DashboardMutationContext = {
      userId,

      authGeneration: getAuthGeneration(),
    };

    assertCurrentMentorContext(context);

    return rejectSessionMutation.mutateAsync({
      ...context,
      sessionId,
      payload,
    });
  };

  // ==========================================================
  // REFRESH ALL DASHBOARD DATA
  // ==========================================================

  const refreshDashboard = async (): Promise<void> => {
    if (!isEnabled) {
      return;
    }

    const context: DashboardMutationContext = {
      userId,

      authGeneration: getAuthGeneration(),
    };

    if (!isCurrentMentorContext(context)) {
      return;
    }

    await Promise.all([
      profileQuery.refetch(),

      totalSessionsQuery.refetch(),

      completedSessionsQuery.refetch(),

      pendingRequestsQuery.refetch(),

      upcomingSessionsQuery.refetch(),

      availabilityQuery.refetch(),
    ]);
  };

  // ==========================================================
  // DASHBOARD QUERY STATES
  // ==========================================================

  const dashboardQueries = [
    profileQuery,

    totalSessionsQuery,

    completedSessionsQuery,

    pendingRequestsQuery,

    upcomingSessionsQuery,

    availabilityQuery,
  ];

  const isLoading =
    isEnabled &&
    dashboardQueries.some(
      (query) => query.isLoading,
    );

  const isFetching =
    isEnabled &&
    dashboardQueries.some(
      (query) => query.isFetching,
    );

  const isError =
    isEnabled &&
    dashboardQueries.some(
      (query) => query.isError,
    );

  const hasData =
    isEnabled &&
    dashboardQueries.some(
      (query) => query.data !== undefined,
    );

  const hasPartialError =
    isError && hasData;

  const hasCompleteError =
    isError && !hasData && !isLoading;

  // ==========================================================
  // NORMALIZED ERRORS
  // ==========================================================

  const errors = {
    profile: profileQuery.error
      ? normalizeApiError(profileQuery.error)
      : null,

    totalSessions: totalSessionsQuery.error
      ? normalizeApiError(totalSessionsQuery.error)
      : null,

    completedSessions: completedSessionsQuery.error
      ? normalizeApiError(completedSessionsQuery.error)
      : null,

    pendingRequests: pendingRequestsQuery.error
      ? normalizeApiError(pendingRequestsQuery.error)
      : null,

    upcomingSessions: upcomingSessionsQuery.error
      ? normalizeApiError(upcomingSessionsQuery.error)
      : null,

    availability: availabilityQuery.error
      ? normalizeApiError(availabilityQuery.error)
      : null,
  };

  // ==========================================================
  // MUTATION STATES
  // ==========================================================

  const isAcceptingSession =
    acceptSessionMutation.isPending;

  const isRejectingSession =
    rejectSessionMutation.isPending;

  const isUpdatingSession =
    isAcceptingSession || isRejectingSession;

  const acceptingSessionId =
    isAcceptingSession
      ? acceptSessionMutation.variables?.sessionId ?? null
      : null;

  const rejectingSessionId =
    isRejectingSession
      ? rejectSessionMutation.variables?.sessionId ?? null
      : null;

  const mutationError =
    acceptSessionMutation.error ??
    rejectSessionMutation.error ??
    null;

  const resetMutationErrors = () => {
    if (!acceptSessionMutation.isPending) {
      acceptSessionMutation.reset();
    }

    if (!rejectSessionMutation.isPending) {
      rejectSessionMutation.reset();
    }
  };

  // ==========================================================
  // HOOK RETURN VALUE
  // ==========================================================

  return {
    // Authentication

    user,
    userId,
    isEnabled,

    // Mentor profile

    profile: profileQuery.data ?? null,

    hasMentorProfile:
      profileQuery.data != null,

    isProfileMissing:
      profileQuery.isSuccess &&
      profileQuery.data === null,

    // Dashboard data

    statistics,

    pendingRequests,

    upcomingSessions,

    availabilitySlots,

    // Pagination information

    pendingRequestsTotal:
      pendingRequestsQuery.data?.total ?? null,

    upcomingSessionsTotal:
      upcomingSessionsQuery.data?.total ?? null,

    availabilityTotal:
      availabilityQuery.data?.total ?? null,

    hasMorePendingRequests:
      pendingRequestsQuery.data?.has_next ?? false,

    hasMoreUpcomingSessions:
      upcomingSessionsQuery.data?.has_next ?? false,

    hasMoreAvailability:
      availabilityQuery.data?.has_next ?? false,

    // Loading and error states

    isLoading,

    isFetching,

    isError,

    hasData,

    hasPartialError,

    hasCompleteError,

    errors,

    // Individual queries

    profileQuery,

    totalSessionsQuery,

    completedSessionsQuery,

    pendingRequestsQuery,

    upcomingSessionsQuery,

    availabilityQuery,

    // Session actions

    acceptSession,

    rejectSession,

    isAcceptingSession,

    isRejectingSession,

    isUpdatingSession,

    acceptingSessionId,

    rejectingSessionId,

    mutationError: mutationError
      ? normalizeApiError(mutationError)
      : null,

    resetMutationErrors,

    // Dashboard actions

    refreshDashboard,
  };
}

// ============================================================
// DASHBOARD HOOK RETURN TYPE
// ============================================================

export type MentorDashboardData =
  ReturnType<typeof useMentorDashboard>;

export default useMentorDashboard;