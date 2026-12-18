/**
 * Mentor Student Platform
 * Shared Session Management Hook
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { sessionApi } from "../api/session";

import { queryKeys } from "../lib/queryKeys";

import { QUERY_CONFIG } from "../lib/queryClient";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
  getAuthGeneration,
  isLogoutInProgress,
} from "../stores/authStore";

import {
  SESSION_STATUS,
  SESSION_VALIDATION,
  isSessionStatus,
  isProgrammingLanguage,
} from "../types/session";

import type {
  SessionStatus,
  ProgrammingLanguage,
  SessionListParams,
  SessionActionResponse,
} from "../types/session";

import { normalizeApiError } from "../utils/apiError";

// ============================================================
// CONFIGURATION
// ============================================================

export const SESSION_MANAGEMENT_CONFIG = Object.freeze({
  DEFAULT_PAGE: 1,

  DEFAULT_PAGE_SIZE: 10,

  PAGE_SIZE_OPTIONS: [10, 20, 50] as const,

  EVENT_PAGE_SIZE: 20,

  CLOCK_REFRESH_INTERVAL: 30_000,

  REASON_MAX_LENGTH:
    SESSION_VALIDATION.REASON_MAX_LENGTH,
});

// ============================================================
// FILTER TYPES
// ============================================================

export type SessionStatusFilter =
  | "all"
  | SessionStatus;

export type SessionLanguageFilter =
  | "all"
  | ProgrammingLanguage;

export interface SessionManagementFilters {
  status: SessionStatusFilter;

  programmingLanguage: SessionLanguageFilter;

  startDate: string;

  endDate: string;

  upcomingOnly: boolean;
}

export const DEFAULT_SESSION_FILTERS:
  SessionManagementFilters = Object.freeze({
    status: "all",

    programmingLanguage: "all",

    startDate: "",

    endDate: "",

    upcomingOnly: false,
  });

// ============================================================
// SESSION ACTION TYPES
// ============================================================

export type SessionManagementAction =
  | "accept"
  | "reject"
  | "cancel";

export interface SessionActionInput {
  sessionId: string;

  action: SessionManagementAction;

  reason?: string | null;
}

// ============================================================
// INTERNAL STATE
// ============================================================

interface ManagementState {
  filters: SessionManagementFilters;

  page: number;

  pageSize: number;
}

function createDefaultState(): ManagementState {
  return {
    filters: {
      ...DEFAULT_SESSION_FILTERS,
    },

    page:
      SESSION_MANAGEMENT_CONFIG.DEFAULT_PAGE,

    pageSize:
      SESSION_MANAGEMENT_CONFIG.DEFAULT_PAGE_SIZE,
  };
}

// ============================================================
// VALIDATION UTILITIES
// ============================================================

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(
    `${value}T00:00:00.000Z`,
  );

  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function validateFilters(
  filters: SessionManagementFilters,
): void {
  if (
    filters.status !== "all" &&
    !isSessionStatus(filters.status)
  ) {
    throw new Error(
      "Invalid session status.",
    );
  }

  if (
    filters.programmingLanguage !== "all" &&
    !isProgrammingLanguage(
      filters.programmingLanguage,
    )
  ) {
    throw new Error(
      "Invalid programming language.",
    );
  }

  if (
    filters.startDate &&
    !isValidDate(filters.startDate)
  ) {
    throw new Error(
      "Invalid start date.",
    );
  }

  if (
    filters.endDate &&
    !isValidDate(filters.endDate)
  ) {
    throw new Error(
      "Invalid end date.",
    );
  }

  if (
    filters.startDate &&
    filters.endDate &&
    filters.startDate > filters.endDate
  ) {
    throw new Error(
      "End date must not be before start date.",
    );
  }
}

// ============================================================
// AUTHENTICATION GUARD
// ============================================================

function assertSessionAuth(
  userId: string,
  generation: number,
): void {
  const state = useAuthStore.getState();

  if (
    isLogoutInProgress() ||
    generation !== getAuthGeneration() ||
    state.status !== "authenticated" ||
    !state.user ||
    !state.user.is_active ||
    state.user.id !== userId ||
    (
      state.user.role !== "mentor" &&
      state.user.role !== "student"
    )
  ) {
    throw new Error(
      "Your authentication session has changed. Please sign in again.",
    );
  }
}

// ============================================================
// MAIN SESSION MANAGEMENT HOOK
// ============================================================

export function useSessionManagement() {
  const queryClient = useQueryClient();

  // ==========================================================
  // AUTHENTICATION
  // ==========================================================

  const user = useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const userId = user?.id ?? "";

  const generation = getAuthGeneration();

  const isMentor =
    user?.role === "mentor";

  const isStudent =
    user?.role === "student";

  const isEnabled =
    authStatus === "authenticated" &&
    Boolean(userId) &&
    user?.is_active === true &&
    (isMentor || isStudent) &&
    !isLogoutInProgress();

  // ==========================================================
  // LOCAL STATE
  // ==========================================================

  const [state, setState] =
    useState<ManagementState>(
      createDefaultState,
    );

  const [
    selectedSessionId,
    setSelectedSessionId,
  ] = useState<string | null>(null);

  const [
    eventsPage,
    setEventsPage,
  ] = useState(1);

  const [now, setNow] =
    useState(() => Date.now());

  const actionLockRef = useRef(false);

  const [
    activeAction,
    setActiveAction,
  ] = useState<SessionActionInput | null>(
    null,
  );

  // ==========================================================
  // RESET STATE WHEN AUTHENTICATION CHANGES
  // ==========================================================

  useEffect(() => {
    setState(createDefaultState());

    setSelectedSessionId(null);

    setEventsPage(1);
  }, [userId, generation]);

  // ==========================================================
  // LOCAL CLOCK
  // ==========================================================

  useEffect(() => {
    if (!isEnabled) {
      return;
    }

    const timer = window.setInterval(
      () => setNow(Date.now()),

      SESSION_MANAGEMENT_CONFIG
        .CLOCK_REFRESH_INTERVAL,
    );

    return () => {
      window.clearInterval(timer);
    };
  }, [isEnabled]);

  // ==========================================================
  // BUILD BACKEND QUERY PARAMETERS
  // ==========================================================

  const queryParams =
    useMemo<SessionListParams>(() => {
      const params: SessionListParams = {
        page: state.page,

        page_size: state.pageSize,
      };

      if (state.filters.status !== "all") {
        params.status =
          state.filters.status;
      }

      if (
        state.filters.programmingLanguage !==
        "all"
      ) {
        params.programming_language =
          state.filters.programmingLanguage;
      }

      if (state.filters.startDate) {
        params.start_date =
          state.filters.startDate;
      }

      if (state.filters.endDate) {
        params.end_date =
          state.filters.endDate;
      }

      if (state.filters.upcomingOnly) {
        params.upcoming_only = true;
      }

      return params;
    }, [state]);

  // ==========================================================
  // GET AUTHENTICATED USER'S SESSIONS
  // ==========================================================

  const sessionsQuery = useQuery({
    queryKey: queryKeys.sessions.list(
      userId,
      queryParams,
    ),

    enabled: isEnabled,

    staleTime:
      QUERY_CONFIG.SESSION_STALE_TIME,

    retry: false,

    refetchOnWindowFocus: true,

    refetchOnReconnect: true,

    queryFn: async ({ signal }) => {
      assertSessionAuth(
        userId,
        generation,
      );

      const response =
        await sessionApi.getMySessions(
          queryParams,
          { signal },
        );

      assertSessionAuth(
        userId,
        generation,
      );

      return response;
    },
  });

  // ==========================================================
  // SELECTED SESSION DETAILS
  // ==========================================================

  const detailEnabled =
    isEnabled &&
    selectedSessionId !== null &&
    isValidUuid(selectedSessionId);

  const sessionDetailQuery = useQuery({
    queryKey: queryKeys.sessions.detail(
      userId,
      selectedSessionId ?? "",
    ),

    enabled: detailEnabled,

    staleTime:
      QUERY_CONFIG.SESSION_STALE_TIME,

    retry: false,

    queryFn: async ({ signal }) => {
      if (!selectedSessionId) {
        throw new Error(
          "No session selected.",
        );
      }

      assertSessionAuth(
        userId,
        generation,
      );

      const response =
        await sessionApi.getSessionById(
          selectedSessionId,
          { signal },
        );

      assertSessionAuth(
        userId,
        generation,
      );

      return response;
    },
  });

  // ==========================================================
  // SELECTED SESSION ACCESS PERMISSIONS
  // ==========================================================

  const sessionAccessQuery = useQuery({
    queryKey: queryKeys.sessions.access(
      userId,
      selectedSessionId ?? "",
    ),

    enabled: detailEnabled,

    staleTime: 0,

    retry: false,

    refetchInterval:
      detailEnabled ? 15_000 : false,

    refetchOnWindowFocus: true,

    queryFn: async ({ signal }) => {
      if (!selectedSessionId) {
        throw new Error(
          "No session selected.",
        );
      }

      assertSessionAuth(
        userId,
        generation,
      );

      const response =
        await sessionApi.getSessionAccess(
          selectedSessionId,
          { signal },
        );

      assertSessionAuth(
        userId,
        generation,
      );

      return response;
    },
  });

  // ==========================================================
  // SESSION ACTIVITY HISTORY
  // ==========================================================

  const eventParams = useMemo(
    () => ({
      page: eventsPage,

      page_size:
        SESSION_MANAGEMENT_CONFIG
          .EVENT_PAGE_SIZE,
    }),
    [eventsPage],
  );

  const sessionEventsQuery = useQuery({
    queryKey: queryKeys.sessions.events(
      userId,
      selectedSessionId ?? "",
      eventParams,
    ),

    enabled: detailEnabled,

    staleTime:
      QUERY_CONFIG.SESSION_STALE_TIME,

    retry: false,

    queryFn: async ({ signal }) => {
      if (!selectedSessionId) {
        throw new Error(
          "No session selected.",
        );
      }

      assertSessionAuth(
        userId,
        generation,
      );

      const response =
        await sessionApi.getSessionEvents(
          selectedSessionId,
          eventParams,
          { signal },
        );

      assertSessionAuth(
        userId,
        generation,
      );

      return response;
    },
  });

  // ==========================================================
  // SESSION LIST DATA
  // ==========================================================

  const sessions =
    sessionsQuery.data?.items ?? [];

  const totalSessions =
    sessionsQuery.data?.total ?? null;

  const totalPages =
    sessionsQuery.data?.total_pages ?? null;

  const currentPage =
    sessionsQuery.data?.page ??
    state.page;

  const hasNextPage =
    sessionsQuery.data?.has_next ?? false;

  const hasPreviousPage =
    sessionsQuery.data?.has_previous ??
    false;

  // ==========================================================
  // HANDLE OUT-OF-RANGE PAGES
  // ==========================================================

  useEffect(() => {
    if (
      !sessionsQuery.isSuccess ||
      totalPages === null
    ) {
      return;
    }

    const lastPage =
      Math.max(1, totalPages);

    if (state.page > lastPage) {
      setState((previous) => ({
        ...previous,

        page: lastPage,
      }));
    }
  }, [
    sessionsQuery.isSuccess,
    totalPages,
    state.page,
  ]);

  // ==========================================================
  // PAGE STATISTICS
  // Statistics represent the current page only.
  // ==========================================================

  const pageStatistics = useMemo(() => {
    const statistics = {
      displayed: sessions.length,

      pending: 0,

      confirmed: 0,

      inProgress: 0,

      completed: 0,

      rejected: 0,

      cancelled: 0,

      expired: 0,
    };

    for (const session of sessions) {
      switch (session.status) {
        case SESSION_STATUS.PENDING:
          statistics.pending++;
          break;

        case SESSION_STATUS.CONFIRMED:
          statistics.confirmed++;
          break;

        case SESSION_STATUS.IN_PROGRESS:
          statistics.inProgress++;
          break;

        case SESSION_STATUS.COMPLETED:
          statistics.completed++;
          break;

        case SESSION_STATUS.REJECTED:
          statistics.rejected++;
          break;

        case SESSION_STATUS.CANCELLED:
          statistics.cancelled++;
          break;

        case SESSION_STATUS.EXPIRED:
          statistics.expired++;
          break;
      }
    }

    return statistics;
  }, [sessions]);

  // ==========================================================
  // ACTIVE FILTER COUNT
  // ==========================================================

  const activeFilterCount = [
    state.filters.status !== "all",

    state.filters.programmingLanguage !==
      "all",

    Boolean(state.filters.startDate),

    Boolean(state.filters.endDate),

    state.filters.upcomingOnly,
  ].filter(Boolean).length;

  // ==========================================================
  // UPDATE FILTERS
  // ==========================================================

  function setFilters(
    updates: Partial<SessionManagementFilters>,
  ): void {
    const nextFilters = {
      ...state.filters,
      ...updates,
    };

    validateFilters(nextFilters);

    setState((previous) => ({
      ...previous,

      filters: nextFilters,

      page: 1,
    }));
  }

  function clearFilters(): void {
    setState((previous) => ({
      ...previous,

      filters: {
        ...DEFAULT_SESSION_FILTERS,
      },

      page: 1,
    }));
  }

  function setStatus(
    status: SessionStatusFilter,
  ): void {
    setFilters({ status });
  }

  function setProgrammingLanguage(
    programmingLanguage:
      SessionLanguageFilter,
  ): void {
    setFilters({
      programmingLanguage,
    });
  }

  function setUpcomingOnly(
    upcomingOnly: boolean,
  ): void {
    setFilters({
      upcomingOnly,
    });
  }

  // ==========================================================
  // PAGINATION
  // ==========================================================

  function setPage(page: number): void {
    if (
      !Number.isFinite(page) ||
      !Number.isInteger(page)
    ) {
      return;
    }

    const nextPage = Math.max(
      1,

      totalPages === null
        ? page
        : Math.min(
            page,
            Math.max(1, totalPages),
          ),
    );

    setState((previous) => ({
      ...previous,

      page: nextPage,
    }));
  }

  function nextPage(): void {
    if (hasNextPage) {
      setPage(currentPage + 1);
    }
  }

  function previousPage(): void {
    if (hasPreviousPage) {
      setPage(currentPage - 1);
    }
  }

  function setPageSize(
    pageSize: number,
  ): void {
    const allowedSizes:
      readonly number[] =
        SESSION_MANAGEMENT_CONFIG
          .PAGE_SIZE_OPTIONS;

    if (!allowedSizes.includes(pageSize)) {
      return;
    }

    setState((previous) => ({
      ...previous,

      pageSize,

      page: 1,
    }));
  }

  // ==========================================================
  // OPEN AND CLOSE SESSION DETAILS
  // ==========================================================

  function openSessionDetails(
    sessionId: string,
  ): void {
    if (
      !isEnabled ||
      !isValidUuid(sessionId) ||
      actionLockRef.current
    ) {
      return;
    }

    setEventsPage(1);

    setSelectedSessionId(sessionId);
  }

  function closeSessionDetails(): void {
    if (actionLockRef.current) {
      return;
    }

    setSelectedSessionId(null);

    setEventsPage(1);
  }

  // ==========================================================
  // EVENT PAGINATION
  // ==========================================================

  const totalEventPages =
    sessionEventsQuery.data?.total_pages ??
    null;

  useEffect(() => {
    if (
      sessionEventsQuery.isSuccess &&
      totalEventPages !== null &&
      eventsPage >
        Math.max(1, totalEventPages)
    ) {
      setEventsPage(
        Math.max(1, totalEventPages),
      );
    }
  }, [
    sessionEventsQuery.isSuccess,
    totalEventPages,
    eventsPage,
  ]);

  function changeEventsPage(
    page: number,
  ): void {
    if (
      !Number.isInteger(page) ||
      page < 1
    ) {
      return;
    }

    if (
      totalEventPages !== null &&
      page > Math.max(1, totalEventPages)
    ) {
      return;
    }

    setEventsPage(page);
  }

  // ==========================================================
  // INVALIDATE RELATED BACKEND DATA
  // ==========================================================

  async function invalidateSessionData():
    Promise<void> {
    if (
      generation !== getAuthGeneration() ||
      isLogoutInProgress()
    ) {
      return;
    }

    await Promise.all([
      queryClient.invalidateQueries({
        queryKey:
          queryKeys.sessions.all(userId),
      }),

      queryClient.invalidateQueries({
        queryKey: ["availability"],
      }),

      queryClient.invalidateQueries({
        queryKey:
          queryKeys.dashboard.all(userId),
      }),
    ]);
  }

  // ==========================================================
  // SESSION ACTION MUTATION
  // ==========================================================

  const sessionActionMutation = useMutation<
    SessionActionResponse,
    Error,
    SessionActionInput
  >({
    mutationKey: [
      "session-management-action",
      userId,
    ],

    scope: {
      id: `session-management:${userId}`,
    },

    retry: false,

    mutationFn: async (input) => {
      assertSessionAuth(
        userId,
        generation,
      );

      if (!isValidUuid(input.sessionId)) {
        throw new Error(
          "Invalid session identifier.",
        );
      }

      if (
        input.action !== "accept" &&
        input.action !== "reject" &&
        input.action !== "cancel"
      ) {
        throw new Error(
          "Unsupported session action.",
        );
      }

      const reason =
        input.reason?.trim() || null;

      if (
        reason &&
        Array.from(reason).length >
          SESSION_MANAGEMENT_CONFIG
            .REASON_MAX_LENGTH
      ) {
        throw new Error(
          `Reason must not exceed ${
            SESSION_MANAGEMENT_CONFIG
              .REASON_MAX_LENGTH
          } characters.`,
        );
      }

      // Fetch fresh permissions before
      // performing any session action.

      const access =
        await sessionApi.getSessionAccess(
          input.sessionId,
        );

      assertSessionAuth(
        userId,
        generation,
      );

      if (
        access.session_id !==
          input.sessionId ||
        access.role !== user?.role
      ) {
        throw new Error(
          "Invalid session access.",
        );
      }

      let response: SessionActionResponse;

      switch (input.action) {
        case "accept": {
          if (
            !isMentor ||
            access.permissions.can_accept !==
              true
          ) {
            throw new Error(
              "You cannot accept this session.",
            );
          }

          response =
            await sessionApi.acceptSession(
              input.sessionId,
            );

          break;
        }

        case "reject": {
          if (
            !isMentor ||
            access.permissions.can_reject !==
              true
          ) {
            throw new Error(
              "You cannot reject this session.",
            );
          }

          response =
            await sessionApi.rejectSession(
              input.sessionId,

              { reason },
            );

          break;
        }

        case "cancel": {
          if (
            access.permissions.can_cancel !==
            true
          ) {
            throw new Error(
              "You cannot cancel this session.",
            );
          }

          response =
            await sessionApi.cancelSession(
              input.sessionId,

              { reason },
            );

          break;
        }

        default: {
          throw new Error(
            "Unsupported session action.",
          );
        }
      }

      assertSessionAuth(
        userId,
        generation,
      );

      return response;
    },

    onSuccess: async (response) => {
      if (
        generation !== getAuthGeneration() ||
        isLogoutInProgress()
      ) {
        return;
      }

      queryClient.setQueryData(
        queryKeys.sessions.detail(
          userId,
          response.session.id,
        ),

        response.session,
      );

      await invalidateSessionData();
    },

    onError: async () => {
      // Refresh server state after failures
      // such as permission or status conflicts.

      await invalidateSessionData();
    },
  });

  // ==========================================================
  // EXECUTE SESSION ACTION
  // ==========================================================

  async function performSessionAction(
    input: SessionActionInput,
  ): Promise<SessionActionResponse> {
    if (!isEnabled) {
      throw new Error(
        "Session management is unavailable.",
      );
    }

    if (actionLockRef.current) {
      throw new Error(
        "Another session action is in progress.",
      );
    }

    assertSessionAuth(
      userId,
      generation,
    );

    actionLockRef.current = true;

    setActiveAction(input);

    try {
      return await
        sessionActionMutation.mutateAsync(
          input,
        );
    } finally {
      actionLockRef.current = false;

      setActiveAction(null);
    }
  }

  // ==========================================================
  // ACCEPT SESSION
  // ==========================================================

  function acceptSession(
    sessionId: string,
  ): Promise<SessionActionResponse> {
    return performSessionAction({
      sessionId,

      action: "accept",
    });
  }

  // ==========================================================
  // REJECT SESSION
  // ==========================================================

  function rejectSession(
    sessionId: string,

    reason?: string | null,
  ): Promise<SessionActionResponse> {
    return performSessionAction({
      sessionId,

      action: "reject",

      reason,
    });
  }

  // ==========================================================
  // CANCEL SESSION
  // ==========================================================

  function cancelSession(
    sessionId: string,

    reason?: string | null,
  ): Promise<SessionActionResponse> {
    return performSessionAction({
      sessionId,

      action: "cancel",

      reason,
    });
  }

  // ==========================================================
  // REFRESH FUNCTIONS
  // ==========================================================

  async function refreshSessions():
    Promise<void> {
    if (!isEnabled) {
      return;
    }

    await sessionsQuery.refetch();
  }

  async function refreshSessionDetails():
    Promise<void> {
    if (!detailEnabled) {
      return;
    }

    await Promise.all([
      sessionDetailQuery.refetch(),

      sessionAccessQuery.refetch(),

      sessionEventsQuery.refetch(),
    ]);
  }

  async function refreshSessionEvents():
    Promise<void> {
    if (!detailEnabled) {
      return;
    }

    await sessionEventsQuery.refetch();
  }

  function resetMutationErrors(): void {
    if (!actionLockRef.current) {
      sessionActionMutation.reset();
    }
  }

  // ==========================================================
  // DERIVED SELECTED SESSION DATA
  // ==========================================================

  const selectedSession =
    detailEnabled
      ? sessionDetailQuery.data ?? null
      : null;

  const sessionAccess =
    detailEnabled &&
    !sessionAccessQuery.isError
      ? sessionAccessQuery.data ?? null
      : null;

  const permissions =
    sessionAccess?.permissions ?? null;

  const sessionEvents =
    detailEnabled
      ? sessionEventsQuery.data?.items ?? []
      : [];

  // ==========================================================
  // ACTION PERMISSIONS
  // ==========================================================

  const canAccept =
    isEnabled &&
    isMentor &&
    permissions?.can_accept === true;

  const canReject =
    isEnabled &&
    isMentor &&
    permissions?.can_reject === true;

  const canCancel =
    isEnabled &&
    permissions?.can_cancel === true;

  const canJoin =
    isEnabled &&
    permissions?.can_join === true;

  const canStart =
    isEnabled &&
    isMentor &&
    permissions?.can_start === true;

  const canEnd =
    isEnabled &&
    isMentor &&
    permissions?.can_end === true;

  // ==========================================================
  // RETURN COMPLETE HOOK INTERFACE
  // ==========================================================

  return {
    // Authentication

    user,

    userId,

    isEnabled,

    isMentor,

    isStudent,

    now,

    // Session list

    sessions,

    totalSessions,

    pageStatistics,

    queryParams,

    // Filters

    filters: state.filters,

    activeFilterCount,

    hasActiveFilters:
      activeFilterCount > 0,

    setFilters,

    clearFilters,

    setStatus,

    setProgrammingLanguage,

    setUpcomingOnly,

    // Pagination

    currentPage,

    requestedPage: state.page,

    pageSize: state.pageSize,

    totalPages,

    hasNextPage,

    hasPreviousPage,

    setPage,

    nextPage,

    previousPage,

    setPageSize,

    // List query states

    isLoading:
      sessionsQuery.isLoading,

    isFetching:
      sessionsQuery.isFetching,

    isRefreshing:
      sessionsQuery.isFetching &&
      !sessionsQuery.isLoading,

    isError:
      sessionsQuery.isError,

    isEmpty:
      sessionsQuery.isSuccess &&
      sessions.length === 0,

    hasData:
      sessionsQuery.data !== undefined,

    error: sessionsQuery.error
      ? normalizeApiError(
          sessionsQuery.error,
        )
      : null,

    // Session details

    selectedSessionId,

    selectedSession,

    isSessionDetailsOpen:
      selectedSessionId !== null,

    openSessionDetails,

    closeSessionDetails,

    isSessionDetailLoading:
      sessionDetailQuery.isLoading,

    isSessionDetailFetching:
      sessionDetailQuery.isFetching,

    isSessionDetailError:
      sessionDetailQuery.isError,

    sessionDetailError:
      sessionDetailQuery.error
        ? normalizeApiError(
            sessionDetailQuery.error,
          )
        : null,

    // Access permissions

    sessionAccess,

    permissions,

    canAccept,

    canReject,

    canCancel,

    canJoin,

    canStart,

    canEnd,

    isAccessLoading:
      sessionAccessQuery.isLoading,

    isAccessFetching:
      sessionAccessQuery.isFetching,

    isAccessError:
      sessionAccessQuery.isError,

    accessError:
      sessionAccessQuery.error
        ? normalizeApiError(
            sessionAccessQuery.error,
          )
        : null,

    // Session activity history

    sessionEvents,

    eventsPage:
      sessionEventsQuery.data?.page ??
      eventsPage,

    totalEvents:
      sessionEventsQuery.data?.total ??
      null,

    totalEventPages,

    hasNextEventPage:
      sessionEventsQuery.data?.has_next ??
      false,

    hasPreviousEventPage:
      sessionEventsQuery.data
        ?.has_previous ?? false,

    setEventsPage:
      changeEventsPage,

    isEventsLoading:
      sessionEventsQuery.isLoading,

    isEventsFetching:
      sessionEventsQuery.isFetching,

    isEventsError:
      sessionEventsQuery.isError,

    eventsError:
      sessionEventsQuery.error
        ? normalizeApiError(
            sessionEventsQuery.error,
          )
        : null,

    // Session actions

    performSessionAction,

    acceptSession,

    rejectSession,

    cancelSession,

    activeAction,

    isMutating:
      activeAction !== null ||
      sessionActionMutation.isPending,

    isAccepting:
      activeAction?.action === "accept",

    isRejecting:
      activeAction?.action === "reject",

    isCancelling:
      activeAction?.action === "cancel",

    mutatingSessionId:
      activeAction?.sessionId ?? null,

    mutationError:
      sessionActionMutation.error
        ? normalizeApiError(
            sessionActionMutation.error,
          )
        : null,

    resetMutationErrors,

    // Refresh functions

    refreshSessions,

    refreshSessionDetails,

    refreshSessionEvents,

    // Raw React Query objects

    sessionsQuery,

    sessionDetailQuery,

    sessionAccessQuery,

    sessionEventsQuery,

    sessionActionMutation,
  };
}

// ============================================================
// EXPORTED HOOK RETURN TYPE
// ============================================================

export type SessionManagementData =
  ReturnType<typeof useSessionManagement>;

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default useSessionManagement;