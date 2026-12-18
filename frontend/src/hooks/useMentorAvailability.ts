/**
 * Mentor Student Platform
 * Mentor Availability Management Hook
 */

import {
  useEffect,
  useState,
} from "react";

import {
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";

import { availabilityApi } from "../api/availability";

import {
  AVAILABILITY_CONFIG,
  getAvailabilityStatus,
} from "../types/availability";

import type {
  MentorAvailabilityCreate,
  MentorAvailabilityUpdate,
  MentorAvailabilityResponse,
  MentorAvailabilityListParams,
  MentorAvailabilityDeleteResponse,
} from "../types/availability";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
  getAuthGeneration,
  isLogoutInProgress,
} from "../stores/authStore";

import { queryKeys } from "../lib/queryKeys";

import { QUERY_CONFIG } from "../lib/queryClient";

import { normalizeApiError } from "../utils/apiError";

// ============================================================
// CONFIGURATION
// ============================================================

export const AVAILABILITY_MANAGEMENT_CONFIG = Object.freeze({
  DEFAULT_PAGE: AVAILABILITY_CONFIG.DEFAULT_PAGE,

  DEFAULT_PAGE_SIZE: AVAILABILITY_CONFIG.DEFAULT_PAGE_SIZE,

  PAGE_SIZE_OPTIONS: [10, 20, 50] as const,

  CLOCK_REFRESH_INTERVAL: 30_000,
});

// ============================================================
// FILTER TYPES
// ============================================================

export type AvailabilityActiveFilter =
  | "all"
  | "active"
  | "inactive";

export interface AvailabilityFilters {
  startDate: string;
  endDate: string;
  activeStatus: AvailabilityActiveFilter;
}

export const DEFAULT_AVAILABILITY_FILTERS: Readonly<
  AvailabilityFilters
> = Object.freeze({
  startDate: "",
  endDate: "",
  activeStatus: "all",
});

// ============================================================
// MUTATION TYPES
// ============================================================

interface UpdateAvailabilityVariables {
  availabilityId: string;
  payload: MentorAvailabilityUpdate;
}

type AvailabilityMutation =
  | {
      action: "create";
      payload: MentorAvailabilityCreate;
    }
  | {
      action: "update";
      availabilityId: string;
      payload: MentorAvailabilityUpdate;
    }
  | {
      action: "delete";
      availabilityId: string;
    };

type AvailabilityMutationResult =
  | {
      action: "create" | "update";
      data: MentorAvailabilityResponse;
    }
  | {
      action: "delete";
      data: MentorAvailabilityDeleteResponse;
    };

// ============================================================
// AUTHENTICATION PROTECTION
// ============================================================

function assertMentorAuthentication(
  userId: string,
  authGeneration: number,
): void {
  const state = useAuthStore.getState();

  if (
    !userId ||
    isLogoutInProgress() ||
    getAuthGeneration() !== authGeneration ||
    state.status !== "authenticated" ||
    state.user?.id !== userId ||
    state.user?.role !== "mentor" ||
    !state.user?.is_active
  ) {
    throw new Error(
      "Your authentication session has changed. Please sign in again.",
    );
  }
}

// ============================================================
// DATE VALIDATION
// ============================================================

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// ============================================================
// SCHEDULE VALIDATION
// ============================================================

function validateSchedule(
  startTime: string,
  endTime?: string | null,
): void {
  const start = Date.parse(startTime);

  if (!Number.isFinite(start)) {
    throw new Error("Please select a valid start time.");
  }

  if (start <= Date.now()) {
    throw new Error("The start time must be in the future.");
  }

  if (endTime !== undefined && endTime !== null) {
    const end = Date.parse(endTime);

    if (!Number.isFinite(end)) {
      throw new Error("Please select a valid end time.");
    }

    if (end <= start) {
      throw new Error(
        "The end time must be after the start time.",
      );
    }
  }
}

// ============================================================
// MAIN AVAILABILITY HOOK
// ============================================================

export function useMentorAvailability() {
  const queryClient = useQueryClient();

  // ----------------------------------------------------------
  // Authentication
  // ----------------------------------------------------------

  const user = useAuthStore(selectUser);

  const authStatus = useAuthStore(selectAuthStatus);

  const userId = user?.id ?? "";

  const authGeneration = getAuthGeneration();

  const isEnabled =
    authStatus === "authenticated" &&
    user?.role === "mentor" &&
    user.is_active === true &&
    !isLogoutInProgress();

  // ----------------------------------------------------------
  // Local state
  // ----------------------------------------------------------

  const [filters, setFiltersState] =
    useState<AvailabilityFilters>({
      ...DEFAULT_AVAILABILITY_FILTERS,
    });

  const [page, setPageState] = useState<number>(
    AVAILABILITY_MANAGEMENT_CONFIG.DEFAULT_PAGE,
  );

  const [pageSize, setPageSizeState] = useState<number>(
    AVAILABILITY_MANAGEMENT_CONFIG.DEFAULT_PAGE_SIZE,
  );

  const [now, setNow] = useState(() => Date.now());

  // ----------------------------------------------------------
  // Refresh display-only time slot status
  // ----------------------------------------------------------

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, AVAILABILITY_MANAGEMENT_CONFIG.CLOCK_REFRESH_INTERVAL);

    return () => window.clearInterval(timer);
  }, []);

  // ----------------------------------------------------------
  // Reset state when authentication changes
  // ----------------------------------------------------------

  useEffect(() => {
    setFiltersState({
      ...DEFAULT_AVAILABILITY_FILTERS,
    });

    setPageState(
      AVAILABILITY_MANAGEMENT_CONFIG.DEFAULT_PAGE,
    );

    setPageSizeState(
      AVAILABILITY_MANAGEMENT_CONFIG.DEFAULT_PAGE_SIZE,
    );
  }, [userId, authGeneration]);

  // ==========================================================
  // BACKEND QUERY PARAMETERS
  // ==========================================================

  const queryParams: MentorAvailabilityListParams = {
    page,
    page_size: pageSize,
  };

  if (filters.startDate) {
    queryParams.start_date = filters.startDate;
  }

  if (filters.endDate) {
    queryParams.end_date = filters.endDate;
  }

  if (filters.activeStatus === "active") {
    queryParams.is_active = true;
  }

  if (filters.activeStatus === "inactive") {
    queryParams.is_active = false;
  }

  // ==========================================================
  // GET MENTOR AVAILABILITY
  // ==========================================================

  const availabilityQuery = useQuery({
    queryKey: queryKeys.availability.myList(
      userId,
      queryParams,
    ),

    queryFn: async ({ signal }) => {
      assertMentorAuthentication(
        userId,
        authGeneration,
      );

      const response =
        await availabilityApi.getMyAvailability(
          queryParams,
          { signal },
        );

      assertMentorAuthentication(
        userId,
        authGeneration,
      );

      return response;
    },

    enabled: isEnabled,

    staleTime:
      QUERY_CONFIG.AVAILABILITY_STALE_TIME,

    retry: false,

    refetchOnWindowFocus: true,

    refetchOnReconnect: true,
  });

  // ==========================================================
  // DERIVED BACKEND DATA
  // ==========================================================

  const availabilitySlots =
    availabilityQuery.data?.items ?? [];

  const totalSlots =
    availabilityQuery.data?.total ?? null;

  const totalPages =
    availabilityQuery.data?.total_pages ?? null;

  const currentPage =
    availabilityQuery.data?.page ?? page;

  const hasNextPage =
    availabilityQuery.data?.has_next ?? false;

  const hasPreviousPage =
    availabilityQuery.data?.has_previous ?? false;

  const hasData =
    availabilityQuery.data !== undefined;

  // ----------------------------------------------------------
  // Correct page after a slot is removed or filtered
  // ----------------------------------------------------------

  useEffect(() => {
    if (
      availabilityQuery.isSuccess &&
      totalPages !== null &&
      page > Math.max(1, totalPages)
    ) {
      setPageState(Math.max(1, totalPages));
    }
  }, [
    availabilityQuery.isSuccess,
    totalPages,
    page,
  ]);

  // ==========================================================
  // DISPLAY STATISTICS
  // ==========================================================

  // These counts describe the currently loaded page only.
  // totalSlots represents the actual backend result count.

  const pageStatistics = {
    displayed: availabilitySlots.length,

    active: availabilitySlots.filter(
      (slot) => slot.is_active,
    ).length,

    inactive: availabilitySlots.filter(
      (slot) => !slot.is_active,
    ).length,

    upcoming: availabilitySlots.filter(
      (slot) =>
        getAvailabilityStatus(slot, now) === "upcoming",
    ).length,

    past: availabilitySlots.filter(
      (slot) =>
        getAvailabilityStatus(slot, now) === "past",
    ).length,

    inProgress: availabilitySlots.filter(
      (slot) =>
        getAvailabilityStatus(slot, now) === "in_progress",
    ).length,
  };

  // ==========================================================
  // CACHE INVALIDATION
  // ==========================================================

  async function invalidateAvailability(): Promise<void> {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["availability"],
      }),

      queryClient.invalidateQueries({
        queryKey: queryKeys.dashboard.mentor(userId),
      }),
    ]);
  }

  // ==========================================================
  // AVAILABILITY MUTATION
  // ==========================================================

  const availabilityMutation = useMutation<
    AvailabilityMutationResult,
    Error,
    AvailabilityMutation
  >({
    mutationKey: [
      "mentor-availability-management",
      userId,
    ],

    scope: {
      id: `mentor-availability-management:${userId}`,
    },

    retry: false,

    mutationFn: async (variables) => {
      assertMentorAuthentication(
        userId,
        authGeneration,
      );

      let result: AvailabilityMutationResult;

      switch (variables.action) {
        case "create": {
          validateSchedule(
            variables.payload.start_time,
            variables.payload.end_time,
          );

          const data =
            await availabilityApi.createAvailability(
              variables.payload,
            );

          result = {
            action: "create",
            data,
          };

          break;
        }

        case "update": {
          const payload = variables.payload;

          const existingSlot =
            availabilitySlots.find(
              (slot) =>
                slot.id === variables.availabilityId,
            );

          const changesSchedule =
            payload.start_time !== undefined ||
            payload.end_time !== undefined;

          if (changesSchedule) {
            const startTime =
              payload.start_time ??
              existingSlot?.start_time;

            const endTime =
              payload.end_time ??
              existingSlot?.end_time;

            if (startTime) {
              validateSchedule(startTime, endTime);
            }
          }

          const data =
            await availabilityApi.updateAvailability(
              variables.availabilityId,
              payload,
            );

          result = {
            action: "update",
            data,
          };

          break;
        }

        case "delete": {
          const data =
            await availabilityApi.deleteAvailability(
              variables.availabilityId,
            );

          result = {
            action: "delete",
            data,
          };

          break;
        }
      }

      assertMentorAuthentication(
        userId,
        authGeneration,
      );

      return result;
    },

    onSuccess: async () => {
      if (
        getAuthGeneration() !== authGeneration ||
        isLogoutInProgress()
      ) {
        return;
      }

      await invalidateAvailability();
    },

    onError: async () => {
      if (
        getAuthGeneration() !== authGeneration ||
        isLogoutInProgress()
      ) {
        return;
      }

      // A request may have failed because a slot
      // was booked or changed after it was loaded.

      await invalidateAvailability();
    },
  });

  // ==========================================================
  // CREATE AVAILABILITY
  // ==========================================================

  async function createAvailability(
    payload: MentorAvailabilityCreate,
  ): Promise<MentorAvailabilityResponse> {
    const result =
      await availabilityMutation.mutateAsync({
        action: "create",
        payload,
      });

    if (result.action !== "create") {
      throw new Error(
        "Unexpected availability creation response.",
      );
    }

    return result.data;
  }

  // ==========================================================
  // UPDATE AVAILABILITY
  // ==========================================================

  async function updateAvailability(
    availabilityId: string,
    payload: MentorAvailabilityUpdate,
  ): Promise<MentorAvailabilityResponse> {
    const variables: UpdateAvailabilityVariables = {
      availabilityId,
      payload,
    };

    const result =
      await availabilityMutation.mutateAsync({
        action: "update",
        ...variables,
      });

    if (result.action !== "update") {
      throw new Error(
        "Unexpected availability update response.",
      );
    }

    return result.data;
  }

  // ==========================================================
  // DEACTIVATE AVAILABILITY
  // ==========================================================

  async function deleteAvailability(
    availabilityId: string,
  ): Promise<MentorAvailabilityDeleteResponse> {
    const result =
      await availabilityMutation.mutateAsync({
        action: "delete",
        availabilityId,
      });

    if (result.action !== "delete") {
      throw new Error(
        "Unexpected availability deletion response.",
      );
    }

    return result.data;
  }

  // ==========================================================
  // AVAILABILITY ACTIVE STATUS
  // ==========================================================

  async function setAvailabilityActive(
    availabilityId: string,
    isActive: boolean,
  ): Promise<MentorAvailabilityResponse> {
    return updateAvailability(
      availabilityId,
      {
        is_active: isActive,
      },
    );
  }

  // ==========================================================
  // FILTER MANAGEMENT
  // ==========================================================

  function setFilters(
    changes: Partial<AvailabilityFilters>,
  ): void {
    const nextFilters: AvailabilityFilters = {
      ...filters,
      ...changes,
    };

    nextFilters.startDate =
      nextFilters.startDate.trim();

    nextFilters.endDate =
      nextFilters.endDate.trim();

    if (
      nextFilters.startDate &&
      !isValidDate(nextFilters.startDate)
    ) {
      throw new Error("Invalid start date.");
    }

    if (
      nextFilters.endDate &&
      !isValidDate(nextFilters.endDate)
    ) {
      throw new Error("Invalid end date.");
    }

    if (
      nextFilters.startDate &&
      nextFilters.endDate &&
      nextFilters.startDate > nextFilters.endDate
    ) {
      throw new Error(
        "The end date cannot be before the start date.",
      );
    }

    setFiltersState(nextFilters);

    setPageState(
      AVAILABILITY_MANAGEMENT_CONFIG.DEFAULT_PAGE,
    );
  }

  function clearFilters(): void {
    setFiltersState({
      ...DEFAULT_AVAILABILITY_FILTERS,
    });

    setPageState(
      AVAILABILITY_MANAGEMENT_CONFIG.DEFAULT_PAGE,
    );
  }

  const activeFilterCount =
    Number(Boolean(filters.startDate)) +
    Number(Boolean(filters.endDate)) +
    Number(filters.activeStatus !== "all");

  const hasActiveFilters =
    activeFilterCount > 0;

  // ==========================================================
  // PAGINATION MANAGEMENT
  // ==========================================================

  function setPage(nextPage: number): void {
    if (!Number.isFinite(nextPage)) {
      return;
    }

    const normalizedPage = Math.max(
      1,
      Math.trunc(nextPage),
    );

    const maximumPage =
      totalPages !== null
        ? Math.max(1, totalPages)
        : normalizedPage;

    setPageState(
      Math.min(normalizedPage, maximumPage),
    );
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

  function setPageSize(nextPageSize: number): void {
    const options: readonly number[] =
      AVAILABILITY_MANAGEMENT_CONFIG.PAGE_SIZE_OPTIONS;

    if (!options.includes(nextPageSize)) {
      return;
    }

    setPageSizeState(nextPageSize);

    setPageState(
      AVAILABILITY_MANAGEMENT_CONFIG.DEFAULT_PAGE,
    );
  }

  // ==========================================================
  // MANUAL REFRESH
  // ==========================================================

  async function refreshAvailability(): Promise<void> {
    if (!isEnabled) {
      return;
    }

    await availabilityQuery.refetch();
  }

  function resetMutationErrors(): void {
    if (!availabilityMutation.isPending) {
      availabilityMutation.reset();
    }
  }

  // ==========================================================
  // ERROR STATE
  // ==========================================================

  const error = availabilityQuery.error
    ? normalizeApiError(availabilityQuery.error)
    : null;

  const mutationError = availabilityMutation.error
    ? normalizeApiError(availabilityMutation.error)
    : null;

  // ==========================================================
  // MUTATION STATE
  // ==========================================================

  const mutationVariables =
    availabilityMutation.variables;

  const isMutating =
    availabilityMutation.isPending;

  const isCreating =
    isMutating &&
    mutationVariables?.action === "create";

  const isUpdating =
    isMutating &&
    mutationVariables?.action === "update";

  const isDeleting =
    isMutating &&
    mutationVariables?.action === "delete";

  const updatingAvailabilityId =
    isUpdating &&
    mutationVariables?.action === "update"
      ? mutationVariables.availabilityId
      : null;

  const deletingAvailabilityId =
    isDeleting &&
    mutationVariables?.action === "delete"
      ? mutationVariables.availabilityId
      : null;

  // ==========================================================
  // PUBLIC HOOK INTERFACE
  // ==========================================================

  return {
    // Authentication

    user,
    userId,
    isEnabled,

    // Availability data

    availabilitySlots,
    totalSlots,
    pageStatistics,
    now,

    // Filtering

    filters,
    setFilters,
    clearFilters,
    activeFilterCount,
    hasActiveFilters,

    // Pagination

    queryParams,
    currentPage,
    requestedPage: page,
    pageSize,
    totalPages,
    hasNextPage,
    hasPreviousPage,

    setPage,
    nextPage,
    previousPage,
    setPageSize,

    // CRUD operations

    createAvailability,
    updateAvailability,
    deleteAvailability,
    setAvailabilityActive,

    // Query states

    isLoading: availabilityQuery.isLoading,

    isFetching: availabilityQuery.isFetching,

    isRefreshing:
      availabilityQuery.isFetching && hasData,

    isError: availabilityQuery.isError,

    isEmpty:
      availabilityQuery.isSuccess &&
      availabilitySlots.length === 0,

    hasData,
    error,

    // Mutation states

    isMutating,
    isCreating,
    isUpdating,
    isDeleting,

    updatingAvailabilityId,
    deletingAvailabilityId,

    mutationError,

    // Refresh and reset

    refreshAvailability,
    resetMutationErrors,

    // Original query and mutation

    availabilityQuery,
    availabilityMutation,
  };
}

// ============================================================
// HOOK RETURN TYPE
// ============================================================

export type MentorAvailabilityData =
  ReturnType<typeof useMentorAvailability>;

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default useMentorAvailability;