/**
 * Mentor Student Platform
 * Mentor Discovery Data Hook
 *
 * Features:
 * - Actual backend mentor discovery
 * - Debounced search
 * - Advanced filters
 * - Server-side pagination
 * - Mentor profile details
 * - React Query caching
 * - Authentication protection
 * - Request cancellation
 * - Loading and error management
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { useQuery } from "@tanstack/react-query";

// ============================================================
// API SERVICES
// ============================================================

import { mentorApi } from "../api/mentor";

// ============================================================
// AUTHENTICATION STORE
// ============================================================

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
  getAuthGeneration,
  isLogoutInProgress,
} from "../stores/authStore";

// ============================================================
// QUERY CONFIGURATION
// ============================================================

import { queryKeys } from "../lib/queryKeys";

import { QUERY_CONFIG } from "../lib/queryClient";

// ============================================================
// TYPES
// ============================================================

import {
  MENTOR_VALIDATION,
} from "../types/mentor";

import type {
  MentorListParams,
  MentorPublicProfileResponse,
} from "../types/mentor";

// ============================================================
// UTILITIES
// ============================================================

import { normalizeApiError } from "../utils/apiError";

// ============================================================
// DISCOVERY CONFIGURATION
// ============================================================

export const MENTOR_DISCOVERY_CONFIG = Object.freeze({
  SEARCH_DEBOUNCE_MS: 400,

  DEFAULT_PAGE: 1,

  DEFAULT_PAGE_SIZE: 12,

  PAGE_SIZE_OPTIONS: [12, 24, 48] as const,

  SEARCH_MAX_LENGTH:
    MENTOR_VALIDATION.SEARCH_MAX_LENGTH,

  SPECIALIZATION_MAX_LENGTH:
    MENTOR_VALIDATION.SPECIALIZATION_MAX_LENGTH,

  SKILL_MAX_LENGTH:
    MENTOR_VALIDATION.SKILL_MAX_LENGTH,

  MIN_EXPERIENCE:
    MENTOR_VALIDATION.EXPERIENCE_MIN,

  MAX_EXPERIENCE:
    MENTOR_VALIDATION.EXPERIENCE_MAX,
});

// ============================================================
// AVAILABILITY FILTER
// ============================================================

export const MENTOR_AVAILABILITY_FILTER = Object.freeze({
  ALL: "all",

  AVAILABLE: "available",

  UNAVAILABLE: "unavailable",
} as const);

export type MentorAvailabilityFilter =
  (typeof MENTOR_AVAILABILITY_FILTER)[
    keyof typeof MENTOR_AVAILABILITY_FILTER
  ];

// ============================================================
// DISCOVERY FILTER TYPES
// ============================================================

export interface MentorDiscoveryFilters {
  specialization: string;

  skill: string;

  minExperience: number | null;

  availability: MentorAvailabilityFilter;
}

// ============================================================
// DEFAULT FILTER VALUES
// ============================================================

export const DEFAULT_MENTOR_DISCOVERY_FILTERS:
  Readonly<MentorDiscoveryFilters> = Object.freeze({
    specialization: "",

    skill: "",

    minExperience: null,

    availability:
      MENTOR_AVAILABILITY_FILTER.ALL,
  });

// ============================================================
// DISCOVERY STATE
// ============================================================

interface MentorDiscoveryState {
  search: string;

  filters: MentorDiscoveryFilters;

  page: number;

  pageSize: number;
}

// ============================================================
// AUTHENTICATION CONTEXT
// ============================================================

interface MentorDiscoveryAuthContext {
  userId: string;

  authGeneration: number;
}

// ============================================================
// UUID VALIDATION
// ============================================================

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ============================================================
// DEFAULT STATE FACTORY
// ============================================================

function createDefaultDiscoveryState():
  MentorDiscoveryState {
  return {
    search: "",

    filters: {
      ...DEFAULT_MENTOR_DISCOVERY_FILTERS,
    },

    page:
      MENTOR_DISCOVERY_CONFIG.DEFAULT_PAGE,

    pageSize:
      MENTOR_DISCOVERY_CONFIG.DEFAULT_PAGE_SIZE,
  };
}

// ============================================================
// NORMALIZE TEXT
// ============================================================

function normalizeText(
  value: string,
  maxLength: number,
): string {
  return Array.from(value.trim())
    .slice(0, maxLength)
    .join("");
}

// ============================================================
// NORMALIZE EXPERIENCE
// ============================================================

function normalizeExperience(
  value: number | null,
): number | null {
  if (
    value === null ||
    !Number.isFinite(value)
  ) {
    return null;
  }

  return Math.min(
    MENTOR_DISCOVERY_CONFIG.MAX_EXPERIENCE,

    Math.max(
      MENTOR_DISCOVERY_CONFIG.MIN_EXPERIENCE,

      Math.trunc(value),
    ),
  );
}

// ============================================================
// NORMALIZE AVAILABILITY FILTER
// ============================================================

function normalizeAvailability(
  value: MentorAvailabilityFilter,
): MentorAvailabilityFilter {
  if (
    value ===
      MENTOR_AVAILABILITY_FILTER.AVAILABLE ||
    value ===
      MENTOR_AVAILABILITY_FILTER.UNAVAILABLE
  ) {
    return value;
  }

  return MENTOR_AVAILABILITY_FILTER.ALL;
}

// ============================================================
// NORMALIZE FILTERS
// ============================================================

function normalizeFilters(
  filters: MentorDiscoveryFilters,
): MentorDiscoveryFilters {
  return {
    specialization: normalizeText(
      filters.specialization,

      MENTOR_DISCOVERY_CONFIG
        .SPECIALIZATION_MAX_LENGTH,
    ),

    skill: normalizeText(
      filters.skill,

      MENTOR_DISCOVERY_CONFIG
        .SKILL_MAX_LENGTH,
    ),

    minExperience: normalizeExperience(
      filters.minExperience,
    ),

    availability: normalizeAvailability(
      filters.availability,
    ),
  };
}

// ============================================================
// FILTER COMPARISON
// ============================================================

function areFiltersEqual(
  first: MentorDiscoveryFilters,

  second: MentorDiscoveryFilters,
): boolean {
  return (
    first.specialization ===
      second.specialization &&

    first.skill ===
      second.skill &&

    first.minExperience ===
      second.minExperience &&

    first.availability ===
      second.availability
  );
}

// ============================================================
// AUTHENTICATION CONTEXT VALIDATION
// ============================================================

function assertDiscoveryAuthContext(
  context: MentorDiscoveryAuthContext,
): void {
  const authState = useAuthStore.getState();

  const currentUser = authState.user;

  if (
    isLogoutInProgress() ||

    authState.status !== "authenticated" ||

    !currentUser ||

    !currentUser.is_active ||

    currentUser.role !== "student" ||

    currentUser.id !== context.userId ||

    getAuthGeneration() !==
      context.authGeneration
  ) {
    throw new Error(
      "Your authentication session has changed.",
    );
  }
}

// ============================================================
// BUILD BACKEND QUERY PARAMETERS
// ============================================================

function buildMentorListParams(
  state: MentorDiscoveryState,
): MentorListParams {
  const params: MentorListParams = {
    page: state.page,

    page_size: state.pageSize,
  };

  if (state.search) {
    params.search = state.search;
  }

  if (state.filters.specialization) {
    params.specialization =
      state.filters.specialization;
  }

  if (state.filters.skill) {
    params.skill =
      state.filters.skill;
  }

  if (
    state.filters.minExperience !== null
  ) {
    params.min_experience =
      state.filters.minExperience;
  }

  if (
    state.filters.availability ===
    MENTOR_AVAILABILITY_FILTER.AVAILABLE
  ) {
    params.is_available = true;
  }

  if (
    state.filters.availability ===
    MENTOR_AVAILABILITY_FILTER.UNAVAILABLE
  ) {
    params.is_available = false;
  }

  return params;
}

// ============================================================
// COUNT ACTIVE FILTERS
// ============================================================

function countActiveFilters(
  filters: MentorDiscoveryFilters,
): number {
  let count = 0;

  if (filters.specialization) {
    count += 1;
  }

  if (filters.skill) {
    count += 1;
  }

  if (filters.minExperience !== null) {
    count += 1;
  }

  if (
    filters.availability !==
    MENTOR_AVAILABILITY_FILTER.ALL
  ) {
    count += 1;
  }

  return count;
}

// ============================================================
// COMPLETE MENTOR DISCOVERY HOOK
// ============================================================

export function useMentorDiscovery() {
  // ----------------------------------------------------------
  // Authentication state
  // ----------------------------------------------------------

  const user = useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const userId = user?.id ?? "";

  const authGeneration =
    getAuthGeneration();

  const isEnabled =
    authStatus === "authenticated" &&

    Boolean(userId) &&

    user?.is_active === true &&

    user?.role === "student" &&

    !isLogoutInProgress();

  const authContext =
    useMemo<MentorDiscoveryAuthContext>(
      () => ({
        userId,

        authGeneration,
      }),

      [userId, authGeneration],
    );

  // ----------------------------------------------------------
  // Search input
  // ----------------------------------------------------------

  const [searchInput, setSearchInput] =
    useState("");

  // ----------------------------------------------------------
  // Discovery state
  // ----------------------------------------------------------

  const [discoveryState, setDiscoveryState] =
    useState<MentorDiscoveryState>(
      createDefaultDiscoveryState,
    );

  // ----------------------------------------------------------
  // Selected mentor profile
  // ----------------------------------------------------------

  const [
    selectedMentorId,
    setSelectedMentorId,
  ] = useState<string | null>(null);

  // ==========================================================
  // RESET LOCAL STATE WHEN AUTHENTICATION CHANGES
  // ==========================================================

  useEffect(() => {
    setSearchInput("");

    setDiscoveryState(
      createDefaultDiscoveryState(),
    );

    setSelectedMentorId(null);
  }, [userId, authGeneration]);

  // ==========================================================
  // NORMALIZED SEARCH INPUT
  // ==========================================================

  const normalizedSearchInput = useMemo(
    () =>
      normalizeText(
        searchInput,

        MENTOR_DISCOVERY_CONFIG
          .SEARCH_MAX_LENGTH,
      ),

    [searchInput],
  );

  const isSearchDebouncing =
    normalizedSearchInput !==
    discoveryState.search;

  // ==========================================================
  // DEBOUNCED SEARCH
  // ==========================================================

  useEffect(() => {
    if (
      normalizedSearchInput ===
      discoveryState.search
    ) {
      return;
    }

    const timeoutId = window.setTimeout(
      () => {
        setDiscoveryState((previous) => {
          if (
            previous.search ===
            normalizedSearchInput
          ) {
            return previous;
          }

          return {
            ...previous,

            search: normalizedSearchInput,

            page:
              MENTOR_DISCOVERY_CONFIG
                .DEFAULT_PAGE,
          };
        });
      },

      MENTOR_DISCOVERY_CONFIG
        .SEARCH_DEBOUNCE_MS,
    );

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [
    normalizedSearchInput,

    discoveryState.search,
  ]);

  // ==========================================================
  // BACKEND QUERY PARAMETERS
  // ==========================================================

  const queryParams = useMemo(
    () =>
      buildMentorListParams(
        discoveryState,
      ),

    [discoveryState],
  );

  // ==========================================================
  // FETCH ACTUAL MENTORS
  // ==========================================================

  const mentorsQuery = useQuery({
    queryKey: queryKeys.mentors.list(
      userId,

      queryParams,
    ),

    enabled: isEnabled,

    staleTime:
      QUERY_CONFIG.DASHBOARD_STALE_TIME,

    retry: false,

    queryFn: async ({ signal }) => {
      assertDiscoveryAuthContext(
        authContext,
      );

      const response =
        await mentorApi.listMentors(
          queryParams,

          { signal },
        );

      assertDiscoveryAuthContext(
        authContext,
      );

      return response;
    },
  });

  // ==========================================================
  // MENTOR LIST DATA
  // ==========================================================

  const mentors = useMemo<
    MentorPublicProfileResponse[]
  >(
    () =>
      isEnabled
        ? mentorsQuery.data?.items ?? []
        : [],

    [
      isEnabled,

      mentorsQuery.data,
    ],
  );

  const totalMentors =
    isEnabled
      ? mentorsQuery.data?.total ?? null
      : null;

  const totalPages =
    isEnabled
      ? mentorsQuery.data?.total_pages ?? null
      : null;

  const currentPage =
    mentorsQuery.data?.page ??
    discoveryState.page;

  const pageSize =
    discoveryState.pageSize;

  const hasNextPage =
    isEnabled &&
    mentorsQuery.data?.has_next === true;

  const hasPreviousPage =
    isEnabled &&
    mentorsQuery.data?.has_previous === true;

  // ==========================================================
  // HANDLE OUT-OF-RANGE PAGES
  // ==========================================================

  useEffect(() => {
    if (
      !isEnabled ||

      !mentorsQuery.isSuccess ||

      mentorsQuery.isFetching ||

      !mentorsQuery.data
    ) {
      return;
    }

    const lastPage = Math.max(
      1,

      mentorsQuery.data.total_pages,
    );

    if (discoveryState.page > lastPage) {
      setDiscoveryState((previous) => ({
        ...previous,

        page: lastPage,
      }));
    }
  }, [
    isEnabled,

    mentorsQuery.isSuccess,

    mentorsQuery.isFetching,

    mentorsQuery.data,

    discoveryState.page,
  ]);

  // ==========================================================
  // FETCH SELECTED MENTOR PROFILE
  // ==========================================================

  const mentorDetailQuery = useQuery({
    queryKey: queryKeys.mentors.detail(
      userId,

      selectedMentorId ?? "",
    ),

    enabled:
      isEnabled &&
      selectedMentorId !== null,

    staleTime:
      QUERY_CONFIG.PROFILE_STALE_TIME,

    retry: false,

    queryFn: async ({ signal }) => {
      assertDiscoveryAuthContext(
        authContext,
      );

      if (
        !selectedMentorId ||

        !UUID_PATTERN.test(
          selectedMentorId,
        )
      ) {
        throw new Error(
          "Invalid mentor profile ID.",
        );
      }

      const response =
        await mentorApi.getMentorById(
          selectedMentorId,

          { signal },
        );

      assertDiscoveryAuthContext(
        authContext,
      );

      return response;
    },
  });

  const selectedMentor =
    isEnabled && selectedMentorId
      ? mentorDetailQuery.data ?? null
      : null;

  // ==========================================================
  // SEARCH ACTIONS
  // ==========================================================

  const setSearch = useCallback(
    (value: string): void => {
      setSearchInput(
        Array.from(value)
          .slice(
            0,

            MENTOR_DISCOVERY_CONFIG
              .SEARCH_MAX_LENGTH,
          )
          .join(""),
      );
    },

    [],
  );

  const submitSearch = useCallback(
    (): void => {
      setDiscoveryState((previous) => ({
        ...previous,

        search: normalizedSearchInput,

        page:
          MENTOR_DISCOVERY_CONFIG
            .DEFAULT_PAGE,
      }));
    },

    [normalizedSearchInput],
  );

  const clearSearch = useCallback(
    (): void => {
      setSearchInput("");

      setDiscoveryState((previous) => ({
        ...previous,

        search: "",

        page:
          MENTOR_DISCOVERY_CONFIG
            .DEFAULT_PAGE,
      }));
    },

    [],
  );

  // ==========================================================
  // UPDATE FILTERS
  // ==========================================================

  const setFilters = useCallback(
    (
      updates:
        Partial<MentorDiscoveryFilters>,
    ): void => {
      setDiscoveryState((previous) => {
        const nextFilters =
          normalizeFilters({
            ...previous.filters,

            ...updates,
          });

        if (
          areFiltersEqual(
            previous.filters,

            nextFilters,
          )
        ) {
          return previous;
        }

        return {
          ...previous,

          filters: nextFilters,

          page:
            MENTOR_DISCOVERY_CONFIG
              .DEFAULT_PAGE,
        };
      });
    },

    [],
  );

  // ==========================================================
  // INDIVIDUAL FILTER ACTIONS
  // ==========================================================

  const setSpecialization = useCallback(
    (value: string): void => {
      setFilters({
        specialization: value,
      });
    },

    [setFilters],
  );

  const setSkill = useCallback(
    (value: string): void => {
      setFilters({
        skill: value,
      });
    },

    [setFilters],
  );

  const setMinExperience = useCallback(
    (value: number | null): void => {
      setFilters({
        minExperience: value,
      });
    },

    [setFilters],
  );

  const setAvailability = useCallback(
    (
      value: MentorAvailabilityFilter,
    ): void => {
      setFilters({
        availability: value,
      });
    },

    [setFilters],
  );

  // ==========================================================
  // CLEAR FILTERS
  // ==========================================================

  const clearFilters = useCallback(
    (): void => {
      setDiscoveryState((previous) => ({
        ...previous,

        filters: {
          ...DEFAULT_MENTOR_DISCOVERY_FILTERS,
        },

        page:
          MENTOR_DISCOVERY_CONFIG
            .DEFAULT_PAGE,
      }));
    },

    [],
  );

  // ==========================================================
  // RESET DISCOVERY
  // ==========================================================

  const resetDiscovery = useCallback(
    (): void => {
      setSearchInput("");

      setDiscoveryState(
        createDefaultDiscoveryState(),
      );

      setSelectedMentorId(null);
    },

    [],
  );

  // ==========================================================
  // PAGINATION ACTIONS
  // ==========================================================

  const setPage = useCallback(
    (value: number): void => {
      if (
        !Number.isFinite(value) ||

        isSearchDebouncing
      ) {
        return;
      }

      const requestedPage = Math.max(
        1,

        Math.trunc(value),
      );

      const nextPage =
        totalPages === null
          ? requestedPage
          : Math.min(
              requestedPage,

              Math.max(1, totalPages),
            );

      setDiscoveryState((previous) => {
        if (previous.page === nextPage) {
          return previous;
        }

        return {
          ...previous,

          page: nextPage,
        };
      });
    },

    [
      totalPages,

      isSearchDebouncing,
    ],
  );

  const nextPage = useCallback(
    (): void => {
      if (hasNextPage) {
        setPage(currentPage + 1);
      }
    },

    [
      hasNextPage,

      currentPage,

      setPage,
    ],
  );

  const previousPage = useCallback(
    (): void => {
      if (hasPreviousPage) {
        setPage(currentPage - 1);
      }
    },

    [
      hasPreviousPage,

      currentPage,

      setPage,
    ],
  );

  const setPageSize = useCallback(
    (value: number): void => {
      const allowedPageSizes:
        readonly number[] =
          MENTOR_DISCOVERY_CONFIG
            .PAGE_SIZE_OPTIONS;

      if (
        !allowedPageSizes.includes(value)
      ) {
        return;
      }

      setDiscoveryState((previous) => {
        if (
          previous.pageSize === value
        ) {
          return previous;
        }

        return {
          ...previous,

          pageSize: value,

          page:
            MENTOR_DISCOVERY_CONFIG
              .DEFAULT_PAGE,
        };
      });
    },

    [],
  );

  // ==========================================================
  // MENTOR PROFILE ACTIONS
  // ==========================================================

  const openMentorProfile = useCallback(
    (mentorId: string): void => {
      if (
        !isEnabled ||

        !UUID_PATTERN.test(mentorId)
      ) {
        return;
      }

      setSelectedMentorId(mentorId);
    },

    [isEnabled],
  );

  const closeMentorProfile = useCallback(
    (): void => {
      setSelectedMentorId(null);
    },

    [],
  );

  // ==========================================================
  // REFRESH MENTOR LIST
  // ==========================================================

  const refreshMentors = useCallback(
    async (): Promise<void> => {
      if (!isEnabled) {
        return;
      }

      assertDiscoveryAuthContext(
        authContext,
      );

      await mentorsQuery.refetch();
    },

    [
      isEnabled,

      authContext,

      mentorsQuery.refetch,
    ],
  );

  // ==========================================================
  // REFRESH MENTOR PROFILE
  // ==========================================================

  const refreshMentorProfile =
    useCallback(
      async (): Promise<void> => {
        if (
          !isEnabled ||

          !selectedMentorId
        ) {
          return;
        }

        assertDiscoveryAuthContext(
          authContext,
        );

        await mentorDetailQuery.refetch();
      },

      [
        isEnabled,

        selectedMentorId,

        authContext,

        mentorDetailQuery.refetch,
      ],
    );

  // ==========================================================
  // NORMALIZED ERRORS
  // ==========================================================

  const error = useMemo(
    () =>
      mentorsQuery.error
        ? normalizeApiError(
            mentorsQuery.error,
          )
        : null,

    [mentorsQuery.error],
  );

  const mentorDetailError = useMemo(
    () =>
      mentorDetailQuery.error
        ? normalizeApiError(
            mentorDetailQuery.error,
          )
        : null,

    [mentorDetailQuery.error],
  );

  // ==========================================================
  // DERIVED FILTER STATE
  // ==========================================================

  const activeFilterCount = useMemo(
    () =>
      countActiveFilters(
        discoveryState.filters,
      ),

    [discoveryState.filters],
  );

  const hasActiveFilters =
    activeFilterCount > 0;

  const hasSearch =
    normalizedSearchInput.length > 0;

  const hasActiveCriteria =
    hasSearch || hasActiveFilters;

  // ==========================================================
  // DERIVED QUERY STATE
  // ==========================================================

  const hasData =
    isEnabled &&
    mentorsQuery.data !== undefined;

  const isLoading =
    isEnabled &&
    mentorsQuery.isPending;

  const isFetching =
    isEnabled &&
    mentorsQuery.isFetching;

  const isError =
    isEnabled &&
    mentorsQuery.isError;

  const isRefreshing =
    isFetching && hasData;

  const isEmpty =
    isEnabled &&

    mentorsQuery.isSuccess &&

    !isFetching &&

    !isSearchDebouncing &&

    mentors.length === 0;

  const isMentorProfileOpen =
    isEnabled &&
    selectedMentorId !== null;

  // ==========================================================
  // RETURN COMPLETE DISCOVERY STATE
  // ==========================================================

  return {
    // Authentication

    user,

    userId,

    isEnabled,

    // Search

    searchInput,

    debouncedSearch:
      discoveryState.search,

    isSearchDebouncing,

    hasSearch,

    setSearch,

    submitSearch,

    clearSearch,

    // Filters

    filters:
      discoveryState.filters,

    activeFilterCount,

    hasActiveFilters,

    hasActiveCriteria,

    setFilters,

    setSpecialization,

    setSkill,

    setMinExperience,

    setAvailability,

    clearFilters,

    resetDiscovery,

    // Mentor data

    mentors,

    totalMentors,

    queryParams,

    // Pagination

    currentPage,

    requestedPage:
      discoveryState.page,

    pageSize,

    totalPages,

    hasNextPage,

    hasPreviousPage,

    setPage,

    nextPage,

    previousPage,

    setPageSize,

    // Mentor profile details

    selectedMentorId,

    selectedMentor,

    isMentorProfileOpen,

    isMentorDetailLoading:
      isMentorProfileOpen &&
      mentorDetailQuery.isPending,

    isMentorDetailFetching:
      isMentorProfileOpen &&
      mentorDetailQuery.isFetching,

    isMentorDetailError:
      isMentorProfileOpen &&
      mentorDetailQuery.isError,

    mentorDetailError,

    openMentorProfile,

    closeMentorProfile,

    refreshMentorProfile,

    // Query states

    isLoading,

    isFetching,

    isRefreshing,

    isError,

    isEmpty,

    hasData,

    error,

    // Query actions

    refreshMentors,

    // Original React Query results

    mentorsQuery,

    mentorDetailQuery,
  };
}

// ============================================================
// HOOK RETURN TYPE
// ============================================================

export type MentorDiscoveryData =
  ReturnType<typeof useMentorDiscovery>;

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default useMentorDiscovery;