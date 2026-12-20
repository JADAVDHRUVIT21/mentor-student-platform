import type {
  MentorAvailabilityResponse,
} from "../types/availability";

export const AVAILABILITY_SCHEDULE_RULES = Object.freeze({
  MIN_DURATION_MINUTES: 15,
  MAX_DURATION_MINUTES: 120,
  MAX_ADVANCE_DAYS: 30,
  DEFAULT_API_DURATION_MINUTES: 30,
  DEFAULT_FORM_DURATION_MINUTES: 60,
  START_TIME_STEP_MINUTES: 30,
});

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export interface AvailabilityTimeRange {
  start: Date;
  end: Date;
}

export function getNextAvailabilityRange(
  slots: readonly MentorAvailabilityResponse[],
  now: number = Date.now(),
): AvailabilityTimeRange {
  const stepMs =
    AVAILABILITY_SCHEDULE_RULES.START_TIME_STEP_MINUTES *
    MINUTE_MS;
  const durationMs =
    AVAILABILITY_SCHEDULE_RULES.DEFAULT_FORM_DURATION_MINUTES *
    MINUTE_MS;

  let startTime =
    (Math.floor(now / stepMs) + 1) * stepMs;

  const activeRanges = slots
    .filter((slot) => slot.is_active)
    .map((slot) => ({
      start: Date.parse(slot.start_time),
      end: Date.parse(slot.end_time),
    }))
    .filter(
      (range) =>
        Number.isFinite(range.start) &&
        Number.isFinite(range.end) &&
        range.end > range.start,
    );

  for (
    let attempt = 0;
    attempt <= activeRanges.length;
    attempt += 1
  ) {
    const conflictingRange = activeRanges.find(
      (range) =>
        range.start < startTime + durationMs &&
        range.end > startTime,
    );

    if (!conflictingRange) {
      break;
    }

    startTime = Math.max(
      startTime + stepMs,
      Math.ceil(conflictingRange.end / stepMs) *
        stepMs,
    );
  }

  return {
    start: new Date(startTime),
    end: new Date(startTime + durationMs),
  };
}

export function validateAvailabilitySchedule(
  startValue: string,
  endValue?: string | null,
  now: number = Date.now(),
): void {
  const start = validateAvailabilityStartTime(
    startValue,
    now,
  );

  const end =
    endValue === undefined || endValue === null
      ? start +
        AVAILABILITY_SCHEDULE_RULES
          .DEFAULT_API_DURATION_MINUTES *
          MINUTE_MS
      : Date.parse(endValue);

  if (!Number.isFinite(end)) {
    throw new Error("Please select a valid end time.");
  }

  if (end <= start) {
    throw new Error(
      "The end time must be after the start time.",
    );
  }

  const durationMinutes =
    (end - start) / MINUTE_MS;

  if (
    durationMinutes <
    AVAILABILITY_SCHEDULE_RULES.MIN_DURATION_MINUTES
  ) {
    throw new Error(
      `Availability must last at least ${AVAILABILITY_SCHEDULE_RULES.MIN_DURATION_MINUTES} minutes.`,
    );
  }

  if (
    durationMinutes >
    AVAILABILITY_SCHEDULE_RULES.MAX_DURATION_MINUTES
  ) {
    throw new Error(
      `Availability cannot exceed ${AVAILABILITY_SCHEDULE_RULES.MAX_DURATION_MINUTES} minutes.`,
    );
  }

  if (
    end >
    now +
      AVAILABILITY_SCHEDULE_RULES.MAX_ADVANCE_DAYS *
        DAY_MS
  ) {
    throw new Error(
      `Availability cannot be scheduled more than ${AVAILABILITY_SCHEDULE_RULES.MAX_ADVANCE_DAYS} days ahead.`,
    );
  }
}

export function validateAvailabilityStartTime(
  startValue: string,
  now: number = Date.now(),
): number {
  const start = Date.parse(startValue);

  if (!Number.isFinite(start)) {
    throw new Error("Please select a valid start time.");
  }

  if (start <= now) {
    throw new Error(
      "The start time must be in the future.",
    );
  }

  if (
    start +
      AVAILABILITY_SCHEDULE_RULES.MIN_DURATION_MINUTES *
        MINUTE_MS >
    now +
      AVAILABILITY_SCHEDULE_RULES.MAX_ADVANCE_DAYS *
        DAY_MS
  ) {
    throw new Error(
      `Availability cannot be scheduled more than ${AVAILABILITY_SCHEDULE_RULES.MAX_ADVANCE_DAYS} days ahead.`,
    );
  }

  return start;
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

export function getAvailabilityRequestErrorMessage(
  error: unknown,
  status: number | null,
  fallbackMessage: string,
): string {
  if (isRecord(error) && isRecord(error.response)) {
    const data = error.response.data;

    if (isRecord(data)) {
      const detail = data.detail;
      const message =
        typeof detail === "string"
          ? detail
          : isRecord(detail) &&
              typeof detail.message === "string"
            ? detail.message
            : null;

      if (message?.trim() && message.length <= 300) {
        return message.trim();
      }
    }
  }

  if (status === 409) {
    return (
      "This time conflicts with another availability " +
      "slot or scheduled session. Choose a different time."
    );
  }

  if (status === 422) {
    return (
      "Choose a future time lasting 15-120 minutes " +
      "within the next 30 days."
    );
  }

  return fallbackMessage;
}
