/**
 * Mentor Student Platform
 * Student Session Booking Hook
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

import { availabilityApi } from "../api/availability";
import { sessionApi } from "../api/session";

import {
  PROGRAMMING_LANGUAGE,
  SESSION_VALIDATION,
  isProgrammingLanguage,
} from "../types/session";

import type {
  ProgrammingLanguage,
  SessionCreate,
  SessionDetailResponse,
} from "../types/session";

import type {
  MentorPublicProfileResponse,
} from "../types/mentor";

import type {
  MentorPublicAvailabilityResponse,
  MentorPublicAvailabilityListParams,
} from "../types/availability";

import {
  getAuthGeneration,
  isLogoutInProgress,
  useAuthStore,
  selectUser,
  selectAuthStatus,
} from "../stores/authStore";

import { queryKeys } from "../lib/queryKeys";

import { QUERY_CONFIG } from "../lib/queryClient";

import { normalizeApiError } from "../utils/apiError";

// ============================================================
// CONFIGURATION
// ============================================================

export const SESSION_BOOKING_CONFIG = Object.freeze({
  DEFAULT_PAGE: 1,

  DEFAULT_PAGE_SIZE: 12,

  PAGE_SIZE_OPTIONS: [12, 24, 48] as const,

  TITLE_MIN_LENGTH:
    SESSION_VALIDATION.TITLE_MIN_LENGTH,

  TITLE_MAX_LENGTH:
    SESSION_VALIDATION.TITLE_MAX_LENGTH,

  DESCRIPTION_MAX_LENGTH:
    SESSION_VALIDATION.DESCRIPTION_MAX_LENGTH,

  CLOCK_REFRESH_INTERVAL: 15_000,
});

// ============================================================
// TYPES
// ============================================================

export interface SessionBookingFormValues {
  title: string;

  description: string;

  programmingLanguage: ProgrammingLanguage;
}

export interface SessionBookingFormErrors {
  availability?: string;

  title?: string;

  description?: string;

  programmingLanguage?: string;
}

export interface UseSessionBookingOptions {
  mentor: MentorPublicProfileResponse | null;

  isOpen: boolean;
}

interface BookingMutationVariables {
  payload: SessionCreate;

  generation: number;

  studentId: string;

  mentorUserId: string;
}

// ============================================================
// DEFAULT FORM VALUES
// ============================================================

export const DEFAULT_SESSION_BOOKING_FORM_VALUES:
  Readonly<SessionBookingFormValues> =
  Object.freeze({
    title: "",

    description: "",

    programmingLanguage:
      PROGRAMMING_LANGUAGE.PYTHON,
  });

function createDefaultFormValues():
  SessionBookingFormValues {
  return {
    ...DEFAULT_SESSION_BOOKING_FORM_VALUES,
  };
}

// ============================================================
// UUID VALIDATION
// ============================================================

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(
  value: unknown,
): value is string {
  return (
    typeof value === "string" &&
    UUID_PATTERN.test(value)
  );
}

// ============================================================
// AUTHENTICATION VALIDATION
// ============================================================

function assertBookingAuthentication(
  generation: number,
  studentId: string,
): void {
  const state = useAuthStore.getState();

  if (
    isLogoutInProgress() ||
    generation !== getAuthGeneration() ||
    state.status !== "authenticated" ||
    !state.user ||
    state.user.id !== studentId ||
    state.user.role !== "student" ||
    !state.user.is_active
  ) {
    throw new Error(
      "Your authentication session has changed. Please sign in again.",
    );
  }
}

// ============================================================
// AVAILABILITY VALIDATION
// ============================================================

export function isBookableAvailability(
  slot: MentorPublicAvailabilityResponse,
  mentorUserId: string,
  now = Date.now(),
): boolean {
  const start = Date.parse(slot.start_time);

  const end = Date.parse(slot.end_time);

  return (
    isValidUuid(slot.id) &&
    slot.mentor_id === mentorUserId &&
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    Number.isFinite(slot.duration_minutes) &&
    slot.duration_minutes > 0 &&
    start > now &&
    end > start
  );
}

// ============================================================
// FORM VALIDATION
// ============================================================

function getTextLength(value: string): number {
  return Array.from(value).length;
}

export function validateSessionBookingForm(
  values: SessionBookingFormValues,

  selectedSlot:
    MentorPublicAvailabilityResponse | null,

  mentorUserId: string,

  now = Date.now(),
): SessionBookingFormErrors {
  const errors: SessionBookingFormErrors = {};

  const title = values.title.trim();

  const description =
    values.description.trim();

  const titleLength =
    getTextLength(title);

  const descriptionLength =
    getTextLength(description);

  // Availability validation

  if (!selectedSlot) {
    errors.availability =
      "Please select an available time slot.";
  } else if (
    !isBookableAvailability(
      selectedSlot,
      mentorUserId,
      now,
    )
  ) {
    errors.availability =
      "This time slot is no longer eligible for booking.";
  }

  // Title validation

  if (
    titleLength <
    SESSION_BOOKING_CONFIG.TITLE_MIN_LENGTH
  ) {
    errors.title =
      `Session title must contain at least ` +
      `${SESSION_BOOKING_CONFIG.TITLE_MIN_LENGTH} characters.`;
  } else if (
    titleLength >
    SESSION_BOOKING_CONFIG.TITLE_MAX_LENGTH
  ) {
    errors.title =
      `Session title cannot exceed ` +
      `${SESSION_BOOKING_CONFIG.TITLE_MAX_LENGTH} characters.`;
  }

  // Description validation

  if (
    descriptionLength >
    SESSION_BOOKING_CONFIG.DESCRIPTION_MAX_LENGTH
  ) {
    errors.description =
      `Description cannot exceed ` +
      `${SESSION_BOOKING_CONFIG.DESCRIPTION_MAX_LENGTH} characters.`;
  }

  // Programming language validation

  if (
    !isProgrammingLanguage(
      values.programmingLanguage,
    )
  ) {
    errors.programmingLanguage =
      "Please select a supported programming language.";
  }

  return errors;
}

// ============================================================
// MAIN BOOKING HOOK
// ============================================================

export function useSessionBooking({
  mentor,
  isOpen,
}: UseSessionBookingOptions) {
  const queryClient = useQueryClient();

  const user = useAuthStore(selectUser);

  const authStatus =
    useAuthStore(selectAuthStatus);

  const userId = user?.id ?? "";

  // IMPORTANT:
  // Availability API requires the mentor user UUID,
  // not the mentor professional profile UUID.

  const mentorUserId =
    mentor?.user_id ?? "";

  const authGeneration =
    getAuthGeneration();

  const isEnabled =
    isOpen &&
    authStatus === "authenticated" &&
    user?.role === "student" &&
    user.is_active === true &&
    isValidUuid(userId) &&
    isValidUuid(mentorUserId) &&
    userId !== mentorUserId &&
    !isLogoutInProgress();

  // ==========================================================
  // LOCAL STATE
  // ==========================================================

  const [page, setPageState] =
    useState<number>(
      SESSION_BOOKING_CONFIG.DEFAULT_PAGE,
    );

  const [pageSize, setPageSizeState] =
    useState<number>(
      SESSION_BOOKING_CONFIG.DEFAULT_PAGE_SIZE,
    );

  const [
    selectedAvailabilityId,
    setSelectedAvailabilityId,
  ] = useState<string | null>(null);

  const [formValues, setFormValues] =
    useState<SessionBookingFormValues>(
      createDefaultFormValues,
    );

  const [formErrors, setFormErrors] =
    useState<SessionBookingFormErrors>({});

  const [createdSession, setCreatedSession] =
    useState<SessionDetailResponse | null>(
      null,
    );

  const [submissionError, setSubmissionError] =
    useState<string | null>(null);

  const [now, setNow] =
    useState(() => Date.now());

  const submittingRef = useRef(false);

  const completedRef = useRef(false);

  const mountedRef = useRef(false);

  const bookingContextRef = useRef("");

  const bookingContext =
    `${userId}:${mentorUserId}:${authGeneration}:${isOpen}`;

  // ==========================================================
  // COMPONENT LIFECYCLE
  // ==========================================================

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  // ==========================================================
  // RESET WHEN BOOKING CONTEXT CHANGES
  // ==========================================================

  useEffect(() => {
    bookingContextRef.current =
      bookingContext;

    setPageState(
      SESSION_BOOKING_CONFIG.DEFAULT_PAGE,
    );

    setPageSizeState(
      SESSION_BOOKING_CONFIG.DEFAULT_PAGE_SIZE,
    );

    setSelectedAvailabilityId(null);

    setFormValues(
      createDefaultFormValues(),
    );

    setFormErrors({});

    setCreatedSession(null);

    setSubmissionError(null);

    completedRef.current = false;

    setNow(Date.now());
  }, [bookingContext]);

  // ==========================================================
  // LIVE CLOCK
  // ==========================================================

  useEffect(() => {
    if (!isEnabled) {
      return;
    }

    const interval = window.setInterval(
      () => {
        setNow(Date.now());
      },
      SESSION_BOOKING_CONFIG
        .CLOCK_REFRESH_INTERVAL,
    );

    return () => {
      window.clearInterval(interval);
    };
  }, [isEnabled]);

  // ==========================================================
  // AVAILABILITY QUERY PARAMETERS
  // ==========================================================

  const queryParams =
    useMemo<MentorPublicAvailabilityListParams>(
      () => ({
        page,
        page_size: pageSize,
      }),
      [page, pageSize],
    );

  // ==========================================================
  // FETCH MENTOR AVAILABILITY
  // ==========================================================

  const availabilityQuery = useQuery({
    queryKey:
      queryKeys.availability.mentorList(
        userId,
        mentorUserId,
        queryParams,
      ),

    enabled: isEnabled,

    staleTime:
      QUERY_CONFIG.AVAILABILITY_STALE_TIME,

    retry: false,

    refetchOnMount: "always",

    refetchOnWindowFocus: true,

    queryFn: async ({ signal }) => {
      assertBookingAuthentication(
        authGeneration,
        userId,
      );

      const response =
        await availabilityApi.getMentorAvailability(
          mentorUserId,
          queryParams,
          { signal },
        );

      assertBookingAuthentication(
        authGeneration,
        userId,
      );

      return response;
    },
  });

  // ==========================================================
  // ELIGIBLE AVAILABILITY SLOTS
  // ==========================================================

  const availabilitySlots = useMemo(() => {
    if (!isEnabled) {
      return [];
    }

    const items =
      availabilityQuery.data?.items ?? [];

    const uniqueSlots = new Map<
      string,
      MentorPublicAvailabilityResponse
    >();

    for (const slot of items) {
      if (
        isBookableAvailability(
          slot,
          mentorUserId,
          now,
        )
      ) {
        uniqueSlots.set(slot.id, slot);
      }
    }

    return Array.from(
      uniqueSlots.values(),
    ).sort(
      (first, second) =>
        Date.parse(first.start_time) -
        Date.parse(second.start_time),
    );
  }, [
    availabilityQuery.data,
    isEnabled,
    mentorUserId,
    now,
  ]);

  // ==========================================================
  // SELECTED AVAILABILITY
  // ==========================================================

  const selectedSlot = useMemo(
    () =>
      availabilitySlots.find(
        (slot) =>
          slot.id === selectedAvailabilityId,
      ) ?? null,

    [
      availabilitySlots,
      selectedAvailabilityId,
    ],
  );

  // Clear selections that expire or disappear.

  useEffect(() => {
    if (
      selectedAvailabilityId &&
      !selectedSlot &&
      availabilityQuery.isSuccess &&
      !availabilityQuery.isFetching
    ) {
      setSelectedAvailabilityId(null);

      setFormErrors((previous) => ({
        ...previous,

        availability:
          "The selected slot is no longer available. Please choose another time.",
      }));
    }
  }, [
    selectedAvailabilityId,
    selectedSlot,
    availabilityQuery.isSuccess,
    availabilityQuery.isFetching,
  ]);

  // ==========================================================
  // SERVER-SIDE PAGINATION
  // ==========================================================

  const totalSlots =
    availabilityQuery.data?.total ?? null;

  const totalPages =
    availabilityQuery.data?.total_pages ??
    null;

  const currentPage =
    availabilityQuery.data?.page ?? page;

  const hasNextPage =
    availabilityQuery.data?.has_next ??
    false;

  const hasPreviousPage =
    availabilityQuery.data?.has_previous ??
    false;

  // Correct an out-of-range page after availability changes.

  useEffect(() => {
    if (
      !availabilityQuery.isSuccess ||
      availabilityQuery.isFetching ||
      totalPages === null
    ) {
      return;
    }

    const maximumPage =
      Math.max(1, totalPages);

    if (page > maximumPage) {
      setPageState(maximumPage);

      setSelectedAvailabilityId(null);
    }
  }, [
    page,
    totalPages,
    availabilityQuery.isSuccess,
    availabilityQuery.isFetching,
  ]);

  // ==========================================================
  // CACHE INVALIDATION
  // ==========================================================

  async function invalidateBookingQueries(
    studentId: string,

    selectedMentorUserId: string,
  ): Promise<void> {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey:
          queryKeys.sessions.lists(
            studentId,
          ),
      }),

      queryClient.invalidateQueries({
        queryKey:
          queryKeys.availability.mentorLists(
            studentId,
            selectedMentorUserId,
          ),
      }),

      queryClient.invalidateQueries({
        queryKey:
          queryKeys.dashboard.student(
            studentId,
          ),
      }),

      queryClient.invalidateQueries({
        queryKey:
          queryKeys.mentors.lists(
            studentId,
          ),
      }),
    ]);
  }

  // ==========================================================
  // CREATE SESSION MUTATION
  // ==========================================================

  const bookingMutation = useMutation({
    mutationKey: [
      "session-booking",
      userId,
    ],

    scope: {
      id: `session-booking:${userId}`,
    },

    retry: false,

    mutationFn: async ({
      payload,
      generation,
      studentId,
    }: BookingMutationVariables) => {
      assertBookingAuthentication(
        generation,
        studentId,
      );

      const response =
        await sessionApi.createSession(
          payload,
        );

      return response;
    },

    onSuccess: async (
      response,
      variables,
    ) => {
      if (
        variables.generation !==
          getAuthGeneration() ||
        isLogoutInProgress()
      ) {
        return;
      }

      queryClient.setQueryData(
        queryKeys.sessions.detail(
          variables.studentId,
          response.id,
        ),

        response,
      );

      await invalidateBookingQueries(
        variables.studentId,
        variables.mentorUserId,
      );
    },

    onError: async (
      _error,
      variables,
    ) => {
      if (
        variables.generation !==
          getAuthGeneration() ||
        isLogoutInProgress()
      ) {
        return;
      }

      // Refresh availability and sessions because
      // a slot may have been booked concurrently,
      // or the server may have processed a request
      // whose response was interrupted.

      await invalidateBookingQueries(
        variables.studentId,
        variables.mentorUserId,
      );
    },
  });

  // ==========================================================
  // DERIVED STATE
  // ==========================================================

  const isSubmitting =
    bookingMutation.isPending;

  const isSuccess =
    createdSession !== null;

  const isLoading =
    isEnabled &&
    availabilityQuery.isPending &&
    availabilityQuery.isFetching;

  const isFetching =
    isEnabled &&
    availabilityQuery.isFetching;

  const isError =
    isEnabled &&
    availabilityQuery.isError;

  const availabilityError =
    availabilityQuery.error
      ? normalizeApiError(
          availabilityQuery.error,
        )
      : null;

  const mutationError =
    bookingMutation.error
      ? normalizeApiError(
          bookingMutation.error,
        )
      : null;

  const hasData =
    availabilityQuery.data !== undefined;

  const isEmpty =
    isEnabled &&
    availabilityQuery.isSuccess &&
    !isFetching &&
    availabilitySlots.length === 0;

  const validationErrors =
    validateSessionBookingForm(
      formValues,
      selectedSlot,
      mentorUserId,
      now,
    );

  const isFormValid =
    Object.keys(validationErrors).length === 0;

  const canSubmit =
    isEnabled &&
    isFormValid &&
    !isSubmitting &&
    !isFetching &&
    !isError &&
    !isSuccess;

  // ==========================================================
  // SELECT AVAILABILITY
  // ==========================================================

  function selectAvailability(
    availabilityId: string,
  ): void {
    if (
      !isEnabled ||
      isSubmitting ||
      submittingRef.current ||
      completedRef.current ||
      isFetching ||
      isError
    ) {
      return;
    }

    const slot =
      availabilitySlots.find(
        (item) =>
          item.id === availabilityId,
      );

    if (
      !slot ||
      !isBookableAvailability(
        slot,
        mentorUserId,
        Date.now(),
      )
    ) {
      setFormErrors((previous) => ({
        ...previous,

        availability:
          "Please select a valid future time slot.",
      }));

      return;
    }

    setSelectedAvailabilityId(slot.id);

    setSubmissionError(null);

    setFormErrors((previous) => {
      const next = { ...previous };

      delete next.availability;

      return next;
    });
  }

  // ==========================================================
  // CLEAR AVAILABILITY
  // ==========================================================

  function clearAvailability(): void {
    if (
      isSubmitting ||
      submittingRef.current ||
      completedRef.current
    ) {
      return;
    }

    setSelectedAvailabilityId(null);

    setFormErrors((previous) => {
      const next = { ...previous };

      delete next.availability;

      return next;
    });
  }

  // ==========================================================
  // UPDATE FORM VALUES
  // ==========================================================

  function setFormField<
    Field extends keyof SessionBookingFormValues,
  >(
    field: Field,

    value: SessionBookingFormValues[Field],
  ): void {
    if (
      !isEnabled ||
      isSubmitting ||
      submittingRef.current ||
      completedRef.current
    ) {
      return;
    }

    setFormValues((previous) => ({
      ...previous,

      [field]: value,
    }));

    setFormErrors((previous) => {
      const next = { ...previous };

      delete next[field];

      return next;
    });

    setSubmissionError(null);
  }

  function setTitle(value: string): void {
    setFormField("title", value);
  }

  function setDescription(
    value: string,
  ): void {
    setFormField("description", value);
  }

  function setProgrammingLanguage(
    value: ProgrammingLanguage,
  ): void {
    if (!isProgrammingLanguage(value)) {
      return;
    }

    setFormField(
      "programmingLanguage",
      value,
    );
  }

  // ==========================================================
  // VALIDATE FORM
  // ==========================================================

  function validateForm(): boolean {
    const errors =
      validateSessionBookingForm(
        formValues,
        selectedSlot,
        mentorUserId,
        Date.now(),
      );

    setFormErrors(errors);

    return Object.keys(errors).length === 0;
  }

  // ==========================================================
  // PAGINATION HANDLERS
  // ==========================================================

  function setPage(nextPage: number): void {
    if (
      !isEnabled ||
      isSubmitting ||
      submittingRef.current ||
      completedRef.current ||
      isFetching ||
      isError ||
      !Number.isFinite(nextPage)
    ) {
      return;
    }

    const maximumPage =
      totalPages === null
        ? Number.MAX_SAFE_INTEGER
        : Math.max(1, totalPages);

    const normalizedPage = Math.min(
      maximumPage,
      Math.max(1, Math.trunc(nextPage)),
    );

    if (normalizedPage === page) {
      return;
    }

    setPageState(normalizedPage);

    setSelectedAvailabilityId(null);

    setSubmissionError(null);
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
    nextPageSize: number,
  ): void {
    if (
      !isEnabled ||
      isSubmitting ||
      submittingRef.current ||
      completedRef.current ||
      isFetching ||
      !SESSION_BOOKING_CONFIG
        .PAGE_SIZE_OPTIONS
        .some(
          (size) => size === nextPageSize,
        )
    ) {
      return;
    }

    if (nextPageSize === pageSize) {
      return;
    }

    setPageSizeState(nextPageSize);

    setPageState(
      SESSION_BOOKING_CONFIG.DEFAULT_PAGE,
    );

    setSelectedAvailabilityId(null);

    setSubmissionError(null);
  }

  // ==========================================================
  // REFRESH AVAILABILITY
  // ==========================================================

  async function refreshAvailability():
    Promise<void> {
    if (
      !isEnabled ||
      submittingRef.current ||
      completedRef.current
    ) {
      return;
    }

    setNow(Date.now());

    await availabilityQuery.refetch();
  }

  // ==========================================================
  // RESET BOOKING
  // ==========================================================

  function resetBooking(): void {
    if (
      isSubmitting ||
      submittingRef.current
    ) {
      return;
    }

    setPageState(
      SESSION_BOOKING_CONFIG.DEFAULT_PAGE,
    );

    setSelectedAvailabilityId(null);

    setFormValues(
      createDefaultFormValues(),
    );

    setFormErrors({});

    setCreatedSession(null);

    setSubmissionError(null);

    completedRef.current = false;

    bookingMutation.reset();
  }

  // ==========================================================
  // RESET ERRORS
  // ==========================================================

  function resetErrors(): void {
    if (
      isSubmitting ||
      submittingRef.current
    ) {
      return;
    }

    setFormErrors({});

    setSubmissionError(null);

    bookingMutation.reset();
  }

  // ==========================================================
  // SUBMIT BOOKING
  // ==========================================================

  async function submitBooking():
    Promise<SessionDetailResponse> {
    if (!isEnabled) {
      throw new Error(
        "Session booking is not available.",
      );
    }

    if (
      isSubmitting ||
      submittingRef.current
    ) {
      throw new Error(
        "A booking request is already being submitted.",
      );
    }

    if (
      completedRef.current ||
      createdSession
    ) {
      throw new Error(
        "This booking has already been submitted.",
      );
    }

    if (isFetching || isError) {
      throw new Error(
        "Please refresh availability before booking.",
      );
    }

    const generation =
      getAuthGeneration();

    const requestContext =
      bookingContext;

    assertBookingAuthentication(
      generation,
      userId,
    );

    const errors =
      validateSessionBookingForm(
        formValues,
        selectedSlot,
        mentorUserId,
        Date.now(),
      );

    setFormErrors(errors);

    if (
      Object.keys(errors).length > 0 ||
      !selectedSlot
    ) {
      throw new Error(
        "Please correct the booking form errors.",
      );
    }

    const payload: SessionCreate = {
      availability_id: selectedSlot.id,

      title: formValues.title.trim(),

      description:
        formValues.description.trim() ||
        null,

      programming_language:
        formValues.programmingLanguage,
    };

    submittingRef.current = true;

    setSubmissionError(null);

    try {
      // Revalidate the selected slot against
      // the latest backend availability data.

      const refreshed =
        await availabilityQuery.refetch();

      assertBookingAuthentication(
        generation,
        userId,
      );

      if (
        !mountedRef.current ||
        bookingContextRef.current !==
          requestContext
      ) {
        throw new Error(
          "The booking context has changed.",
        );
      }

      if (
        refreshed.isError ||
        !refreshed.data
      ) {
        throw new Error(
          "Unable to verify the latest availability. Please try again.",
        );
      }

      const verifiedSlot =
        refreshed.data.items.find(
          (slot) =>
            slot.id === payload.availability_id,
        );

      if (
        !verifiedSlot ||
        !isBookableAvailability(
          verifiedSlot,
          mentorUserId,
          Date.now(),
        )
      ) {
        setSelectedAvailabilityId(null);

        setFormErrors((previous) => ({
          ...previous,

          availability:
            "This time slot is no longer available.",
        }));

        throw new Error(
          "The selected time slot is no longer available. Please choose another slot.",
        );
      }

      // Ensure that the schedule has not changed
      // since the student selected the slot.

      if (
        Date.parse(verifiedSlot.start_time) !==
          Date.parse(selectedSlot.start_time) ||
        Date.parse(verifiedSlot.end_time) !==
          Date.parse(selectedSlot.end_time)
      ) {
        setSelectedAvailabilityId(null);

        setFormErrors((previous) => ({
          ...previous,

          availability:
            "The schedule has changed. Please select the updated time slot.",
        }));

        throw new Error(
          "The mentor has updated this time slot.",
        );
      }

      // Actual backend session creation.

      const response =
        await bookingMutation.mutateAsync({
          payload,

          generation,

          studentId: userId,

          mentorUserId,
        });

      if (
        mountedRef.current &&
        bookingContextRef.current ===
          requestContext &&
        generation === getAuthGeneration() &&
        !isLogoutInProgress()
      ) {
        completedRef.current = true;

        setCreatedSession(response);

        setFormErrors({});

        setSubmissionError(null);
      }

      return response;
    } catch (requestError) {
      const normalized =
        normalizeApiError(requestError);

      if (
        mountedRef.current &&
        bookingContextRef.current ===
          requestContext &&
        generation === getAuthGeneration() &&
        !isLogoutInProgress()
      ) {
        setSubmissionError(
          normalized.message ||
            "Unable to submit your booking request.",
        );

        if (
          normalized.status === 404 ||
          normalized.status === 409 ||
          normalized.status === 410
        ) {
          setSelectedAvailabilityId(null);

          setFormErrors((previous) => ({
            ...previous,

            availability:
              "The selected time slot may no longer be available. Please choose another slot.",
          }));
        }
      }

      throw requestError;
    } finally {
      submittingRef.current = false;
    }
  }

  // ==========================================================
  // PUBLIC HOOK API
  // ==========================================================

  return {
    // Authentication

    user,

    userId,

    mentor,

    mentorUserId,

    isEnabled,

    // Clock

    now,

    // Availability

    availabilitySlots,

    totalSlots,

    selectedAvailabilityId,

    selectedSlot,

    hasSelectedSlot:
      selectedSlot !== null,

    selectAvailability,

    clearAvailability,

    refreshAvailability,

    // Pagination

    queryParams,

    currentPage,

    pageSize,

    totalPages,

    hasNextPage,

    hasPreviousPage,

    setPage,

    nextPage,

    previousPage,

    setPageSize,

    // Form

    formValues,

    formErrors,

    validationErrors,

    setFormField,

    setTitle,

    setDescription,

    setProgrammingLanguage,

    validateForm,

    isFormValid,

    canSubmit,

    // Booking

    submitBooking,

    createdSession,

    isSubmitting,

    isSuccess,

    submissionError,

    mutationError,

    resetBooking,

    resetErrors,

    // Query states

    isLoading,

    isFetching,

    isError,

    isEmpty,

    hasData,

    availabilityError,

    availabilityQuery,
  };
}

// ============================================================
// PUBLIC RETURN TYPE
// ============================================================

export type SessionBookingData =
  ReturnType<typeof useSessionBooking>;

// ============================================================
// DEFAULT EXPORT
// ============================================================

export default useSessionBooking;