/**
 * Mentor Student Platform
 * Student Dashboard Data Hook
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

import { studentApi } from "../api/student";

import { mentorApi } from "../api/mentor";

import { sessionApi } from "../api/session";

import { queryKeys } from "../lib/queryKeys";

import { QUERY_CONFIG } from "../lib/queryClient";

import {
  normalizeApiError,
} from "../utils/apiError";

import {
  SESSION_STATUS,
} from "../types/session";

import type {
  SessionDetailResponse,
  SessionCancelRequest,
  SessionActionResponse,
  SessionListParams,
} from "../types/session";

import type {
  MentorListParams,
} from "../types/mentor";

// ============================================================
// DASHBOARD CONFIGURATION
// ============================================================

export const STUDENT_DASHBOARD_CONFIG =
  Object.freeze({
    STATISTICS_PAGE_SIZE: 1,

    PENDING_REQUESTS_LIMIT: 5,

    UPCOMING_SESSIONS_LIMIT: 5,

    DISCOVER_MENTORS_LIMIT: 4,
  });

// ============================================================
// DASHBOARD STATISTICS
// ============================================================

export interface StudentDashboardStatistics {
  totalSessions: number | null;

  pendingRequests: number | null;

  upcomingSessions: number | null;

  completedSessions: number | null;
}

// ============================================================
// DASHBOARD AUTHENTICATION CONTEXT
// ============================================================

interface StudentDashboardContext {
  userId: string;

  authGeneration: number;
}

// ============================================================
// SESSION CANCELLATION VARIABLES
// ============================================================

interface CancelSessionVariables {
  sessionId: string;

  payload?: SessionCancelRequest | null;

  context: StudentDashboardContext;
}

// ============================================================
// QUERY PARAMETERS
// ============================================================

const TOTAL_SESSIONS_PARAMS: SessionListParams = {
  page: 1,

  page_size:
    STUDENT_DASHBOARD_CONFIG.STATISTICS_PAGE_SIZE,
};

const COMPLETED_SESSIONS_PARAMS: SessionListParams = {
  status: SESSION_STATUS.COMPLETED,

  page: 1,

  page_size:
    STUDENT_DASHBOARD_CONFIG.STATISTICS_PAGE_SIZE,
};

const PENDING_REQUESTS_PARAMS: SessionListParams = {
  status: SESSION_STATUS.PENDING,

  page: 1,

  page_size:
    STUDENT_DASHBOARD_CONFIG.PENDING_REQUESTS_LIMIT,
};

const UPCOMING_SESSIONS_PARAMS: SessionListParams = {
  status: SESSION_STATUS.CONFIRMED,

  upcoming_only: true,

  page: 1,

  page_size:
    STUDENT_DASHBOARD_CONFIG.UPCOMING_SESSIONS_LIMIT,
};

const DISCOVER_MENTORS_PARAMS: MentorListParams = {
  is_available: true,

  page: 1,

  page_size:
    STUDENT_DASHBOARD_CONFIG.DISCOVER_MENTORS_LIMIT,
};

// ============================================================
// AUTHENTICATION CONTEXT VALIDATION
// ============================================================

function isCurrentStudentContext(
  context: StudentDashboardContext,
): boolean {
  const state = useAuthStore.getState();

  return (
    !isLogoutInProgress() &&
    state.status === "authenticated" &&
    state.user !== null &&
    state.user.is_active &&
    state.user.role === "student" &&
    state.user.id === context.userId &&
    getAuthGeneration() === context.authGeneration
  );
}

function assertStudentContext(
  context: StudentDashboardContext,
): void {
  if (!isCurrentStudentContext(context)) {
    throw new Error(
      "Your authentication session has changed.",
    );
  }
}

// ============================================================
// SESSION SORTING HELPERS
// ============================================================

function getTimestamp(
  value: string | null | undefined,
  fallback: number,
): number {
  if (!value) {
    return fallback;
  }

  const timestamp = Date.parse(value);

  return Number.isFinite(timestamp)
    ? timestamp
    : fallback;
}

function sortUpcomingSessions(
  sessions: readonly SessionDetailResponse[],
): SessionDetailResponse[] {
  return [...sessions].sort((first, second) => {
    const firstTime = getTimestamp(
      first.scheduled_start,
      Number.MAX_SAFE_INTEGER,
    );

    const secondTime = getTimestamp(
      second.scheduled_start,
      Number.MAX_SAFE_INTEGER,
    );

    return firstTime - secondTime;
  });
}

function sortPendingRequests(
  sessions: readonly SessionDetailResponse[],
): SessionDetailResponse[] {
  return [...sessions].sort((first, second) => {
    const firstTime = getTimestamp(
      first.created_at,
      0,
    );

    const secondTime = getTimestamp(
      second.created_at,
      0,
    );

    return secondTime - firstTime;
  });
}

// ============================================================
// STUDENT DASHBOARD HOOK
// ============================================================

export function useStudentDashboard() {
  const queryClient = useQueryClient();

  const user = useAuthStore(selectUser);

  const authStatus = useAuthStore(
    selectAuthStatus,
  );

  const userId = user?.id ?? "";

  const authGeneration = getAuthGeneration();

  const isEnabled =
    authStatus === "authenticated" &&
    user !== null &&
    user.is_active &&
    user.role === "student" &&
    userId.length > 0 &&
    !isLogoutInProgress();

  const context = useMemo<StudentDashboardContext>(
    () => ({
      userId,

      authGeneration,
    }),
    [userId, authGeneration],
  );

  // ==========================================================
  // STUDENT PROFILE QUERY
  // ==========================================================

  const profileQuery = useQuery({
    queryKey:
      queryKeys.students.myProfile(userId),

    enabled: isEnabled,

    staleTime:
      QUERY_CONFIG.PROFILE_STALE_TIME,

    queryFn: async ({ signal }) => {
      assertStudentContext(context);

      try {
        const profile =
          await studentApi.getMyProfile({
            signal,
          });

        assertStudentContext(context);

        return profile;
      } catch (error) {
        assertStudentContext(context);

        const normalized =
          normalizeApiError(error);

        // A student account may not have
        // created its extended profile yet.

        if (normalized.status === 404) {
          return null;
        }

        throw error;
      }
    },
  });

  // ==========================================================
  // TOTAL SESSIONS QUERY
  // ==========================================================

  const totalSessionsQuery = useQuery({
    queryKey: queryKeys.sessions.list(
      userId,
      TOTAL_SESSIONS_PARAMS,
    ),

    enabled: isEnabled,

    staleTime:
      QUERY_CONFIG.DASHBOARD_STALE_TIME,

    queryFn: async ({ signal }) => {
      assertStudentContext(context);

      const response =
        await sessionApi.getMySessions(
          TOTAL_SESSIONS_PARAMS,
          { signal },
        );

      assertStudentContext(context);

      return response;
    },
  });

  // ==========================================================
  // COMPLETED SESSIONS QUERY
  // ==========================================================

  const completedSessionsQuery = useQuery({
    queryKey: queryKeys.sessions.list(
      userId,
      COMPLETED_SESSIONS_PARAMS,
    ),

    enabled: isEnabled,

    staleTime:
      QUERY_CONFIG.DASHBOARD_STALE_TIME,

    queryFn: async ({ signal }) => {
      assertStudentContext(context);

      const response =
        await sessionApi.getMySessions(
          COMPLETED_SESSIONS_PARAMS,
          { signal },
        );

      assertStudentContext(context);

      return response;
    },
  });

  // ==========================================================
  // PENDING BOOKING REQUESTS QUERY
  // ==========================================================

  const pendingRequestsQuery = useQuery({
    queryKey: queryKeys.sessions.list(
      userId,
      PENDING_REQUESTS_PARAMS,
    ),

    enabled: isEnabled,

    staleTime:
      QUERY_CONFIG.SESSION_STALE_TIME,

    queryFn: async ({ signal }) => {
      assertStudentContext(context);

      const response =
        await sessionApi.getMySessions(
          PENDING_REQUESTS_PARAMS,
          { signal },
        );

      assertStudentContext(context);

      return response;
    },
  });

  // ==========================================================
  // UPCOMING SESSIONS QUERY
  // ==========================================================

  const upcomingSessionsQuery = useQuery({
    queryKey: queryKeys.sessions.list(
      userId,
      UPCOMING_SESSIONS_PARAMS,
    ),

    enabled: isEnabled,

    staleTime:
      QUERY_CONFIG.SESSION_STALE_TIME,

    queryFn: async ({ signal }) => {
      assertStudentContext(context);

      const response =
        await sessionApi.getMySessions(
          UPCOMING_SESSIONS_PARAMS,
          { signal },
        );

      assertStudentContext(context);

      return response;
    },
  });

  // ==========================================================
  // MENTOR DISCOVERY QUERY
  // ==========================================================

  const mentorsQuery = useQuery({
    queryKey: queryKeys.mentors.list(
      userId,
      DISCOVER_MENTORS_PARAMS,
    ),

    enabled: isEnabled,

    staleTime:
      QUERY_CONFIG.DASHBOARD_STALE_TIME,

    queryFn: async ({ signal }) => {
      assertStudentContext(context);

      const response =
        await mentorApi.listMentors(
          DISCOVER_MENTORS_PARAMS,
          { signal },
        );

      assertStudentContext(context);

      return response;
    },
  });

  // ==========================================================
  // STUDENT PROFILE INFORMATION
  // ==========================================================

  const profile = isEnabled
    ? profileQuery.data ?? null
    : null;

  const hasStudentProfile =
    profile !== null;

  const isProfileMissing =
    isEnabled &&
    profileQuery.isSuccess &&
    profileQuery.data === null;

  // ==========================================================
  // DASHBOARD STATISTICS
  // ==========================================================

  const statistics =
    useMemo<StudentDashboardStatistics>(
      () => ({
        totalSessions: isEnabled
          ? totalSessionsQuery.data?.total ?? null
          : null,

        pendingRequests: isEnabled
          ? pendingRequestsQuery.data?.total ?? null
          : null,

        upcomingSessions: isEnabled
          ? upcomingSessionsQuery.data?.total ?? null
          : null,

        completedSessions: isEnabled
          ? completedSessionsQuery.data?.total ?? null
          : null,
      }),
      [
        isEnabled,

        totalSessionsQuery.data,

        pendingRequestsQuery.data,

        upcomingSessionsQuery.data,

        completedSessionsQuery.data,
      ],
    );

  // ==========================================================
  // PENDING REQUESTS
  // ==========================================================

  const pendingRequests = useMemo(() => {
    if (!isEnabled) {
      return [];
    }

    const sessions =
      pendingRequestsQuery.data?.items ?? [];

    return sortPendingRequests(
      sessions.filter(
        (session) =>
          session.status === SESSION_STATUS.PENDING,
      ),
    );
  }, [
    isEnabled,
    pendingRequestsQuery.data,
  ]);

  // ==========================================================
  // UPCOMING SESSIONS
  // ==========================================================

  const upcomingSessions = useMemo(() => {
    if (!isEnabled) {
      return [];
    }

    const sessions =
      upcomingSessionsQuery.data?.items ?? [];

    return sortUpcomingSessions(
      sessions.filter(
        (session) =>
          session.status === SESSION_STATUS.CONFIRMED,
      ),
    );
  }, [
    isEnabled,
    upcomingSessionsQuery.data,
  ]);

  // ==========================================================
  // DISCOVER MENTORS
  // ==========================================================

  const mentors = useMemo(() => {
    if (!isEnabled) {
      return [];
    }

    return (
      mentorsQuery.data?.items ?? []
    ).filter(
      (mentor) =>
        mentor.is_available === true,
    );
  }, [
    isEnabled,
    mentorsQuery.data,
  ]);

  // ==========================================================
  // PAGINATION INFORMATION
  // ==========================================================

  const pendingRequestsTotal = isEnabled
    ? pendingRequestsQuery.data?.total ?? null
    : null;

  const upcomingSessionsTotal = isEnabled
    ? upcomingSessionsQuery.data?.total ?? null
    : null;

  const mentorsTotal = isEnabled
    ? mentorsQuery.data?.total ?? null
    : null;

  const hasMorePendingRequests =
    isEnabled &&
    pendingRequestsQuery.data?.has_next === true;

  const hasMoreUpcomingSessions =
    isEnabled &&
    upcomingSessionsQuery.data?.has_next === true;

  const hasMoreMentors =
    isEnabled &&
    mentorsQuery.data?.has_next === true;

  // ==========================================================
  // DASHBOARD QUERY INVALIDATION
  // ==========================================================

  const invalidateSessionQueries = useCallback(
    async (
      mutationContext: StudentDashboardContext,
    ) => {
      if (
        !isCurrentStudentContext(mutationContext)
      ) {
        return;
      }

      const currentUserId =
        mutationContext.userId;

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey:
            queryKeys.sessions.lists(
              currentUserId,
            ),
        }),

        queryClient.invalidateQueries({
          queryKey:
            ["availability"] as const,
        }),

        queryClient.invalidateQueries({
          queryKey:
            queryKeys.dashboard.student(
              currentUserId,
            ),
        }),
      ]);
    },
    [queryClient],
  );

  // ==========================================================
  // SESSION CANCELLATION MUTATION
  // ==========================================================

  const cancelSessionMutation = useMutation<
    SessionActionResponse,
    Error,
    CancelSessionVariables
  >({
    mutationKey: [
      "student-dashboard",
      userId,
      "cancel-session",
    ],

    scope: {
      id: `student-dashboard-session-actions:${userId}`,
    },

    retry: false,

    mutationFn: async ({
      sessionId,

      payload,

      context: mutationContext,
    }) => {
      assertStudentContext(mutationContext);

      const response =
        await sessionApi.cancelSession(
          sessionId,
          payload,
        );

      assertStudentContext(mutationContext);

      return response;
    },

    onSuccess: async (
      response,
      variables,
    ) => {
      if (
        !isCurrentStudentContext(
          variables.context,
        )
      ) {
        return;
      }

      queryClient.setQueryData(
        queryKeys.sessions.detail(
          variables.context.userId,
          response.session.id,
        ),

        response.session,
      );

      await invalidateSessionQueries(
        variables.context,
      );
    },

    onError: async (
      _error,
      variables,
    ) => {
      if (
        !isCurrentStudentContext(
          variables.context,
        )
      ) {
        return;
      }

      // Reload session information because
      // its status may have changed.

      await invalidateSessionQueries(
        variables.context,
      );
    },
  });

  // ==========================================================
  // CANCEL SESSION ACTION
  // ==========================================================

  const {
    mutateAsync: executeCancelSession,

    reset: resetCancelSessionMutation,
  } = cancelSessionMutation;

  const cancelSession = useCallback(
    async (
      sessionId: string,

      payload?: SessionCancelRequest | null,
    ): Promise<SessionActionResponse> => {
      assertStudentContext(context);

      return executeCancelSession({
        sessionId,

        payload,

        context,
      });
    },
    [
      context,

      executeCancelSession,
    ],
  );

  // ==========================================================
  // DASHBOARD LOADING AND ERROR STATES
  // ==========================================================

  const dashboardQueries = [
    profileQuery,

    totalSessionsQuery,

    completedSessionsQuery,

    pendingRequestsQuery,

    upcomingSessionsQuery,

    mentorsQuery,
  ];

  const isLoading =
    isEnabled &&
    dashboardQueries.some(
      (query) => query.isPending,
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

  const hasCompleteError =
    isEnabled &&
    !hasData &&
    dashboardQueries.every(
      (query) => query.isError,
    );

  const hasPartialError =
    isError &&
    !hasCompleteError;

  // ==========================================================
  // NORMALIZED QUERY ERRORS
  // ==========================================================

  const errors = {
    profile: profileQuery.error
      ? normalizeApiError(profileQuery.error)
      : null,

    totalSessions: totalSessionsQuery.error
      ? normalizeApiError(
          totalSessionsQuery.error,
        )
      : null,

    completedSessions: completedSessionsQuery.error
      ? normalizeApiError(
          completedSessionsQuery.error,
        )
      : null,

    pendingRequests: pendingRequestsQuery.error
      ? normalizeApiError(
          pendingRequestsQuery.error,
        )
      : null,

    upcomingSessions: upcomingSessionsQuery.error
      ? normalizeApiError(
          upcomingSessionsQuery.error,
        )
      : null,

    mentors: mentorsQuery.error
      ? normalizeApiError(mentorsQuery.error)
      : null,
  };

  // ==========================================================
  // REFRESH DASHBOARD
  // ==========================================================

  const {
    refetch: refetchProfile,
  } = profileQuery;

  const {
    refetch: refetchTotalSessions,
  } = totalSessionsQuery;

  const {
    refetch: refetchCompletedSessions,
  } = completedSessionsQuery;

  const {
    refetch: refetchPendingRequests,
  } = pendingRequestsQuery;

  const {
    refetch: refetchUpcomingSessions,
  } = upcomingSessionsQuery;

  const {
    refetch: refetchMentors,
  } = mentorsQuery;

  const refreshDashboard = useCallback(
    async (): Promise<void> => {
      if (!isCurrentStudentContext(context)) {
        return;
      }

      await Promise.all([
        refetchProfile(),

        refetchTotalSessions(),

        refetchCompletedSessions(),

        refetchPendingRequests(),

        refetchUpcomingSessions(),

        refetchMentors(),
      ]);
    },
    [
      context,

      refetchProfile,

      refetchTotalSessions,

      refetchCompletedSessions,

      refetchPendingRequests,

      refetchUpcomingSessions,

      refetchMentors,
    ],
  );

  // ==========================================================
  // MUTATION STATE
  // ==========================================================

  const isCancellingSession =
    isEnabled &&
    cancelSessionMutation.isPending;

  const cancellingSessionId =
    isCancellingSession
      ? cancelSessionMutation.variables?.sessionId ??
        null
      : null;

  const mutationError =
    isEnabled && cancelSessionMutation.error
      ? normalizeApiError(
          cancelSessionMutation.error,
        )
      : null;

  const resetMutationErrors = useCallback(
    () => {
      resetCancelSessionMutation();
    },
    [resetCancelSessionMutation],
  );

  // ==========================================================
  // DASHBOARD HOOK RETURN VALUE
  // ==========================================================

  return {
    // Authentication

    user,

    userId,

    isEnabled,

    // Student profile

    profile,

    hasStudentProfile,

    isProfileMissing,

    // Statistics

    statistics,

    // Dashboard records

    pendingRequests,

    upcomingSessions,

    mentors,

    // Pagination

    pendingRequestsTotal,

    upcomingSessionsTotal,

    mentorsTotal,

    hasMorePendingRequests,

    hasMoreUpcomingSessions,

    hasMoreMentors,

    // Dashboard state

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

    mentorsQuery,

    // Session actions

    cancelSession,

    isCancellingSession,

    isUpdatingSession: isCancellingSession,

    cancellingSessionId,

    mutationError,

    resetMutationErrors,

    // Dashboard actions

    refreshDashboard,
  };
}

// ============================================================
// INFERRED DASHBOARD DATA TYPE
// ============================================================

export type StudentDashboardData =
  ReturnType<typeof useStudentDashboard>;

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default useStudentDashboard;