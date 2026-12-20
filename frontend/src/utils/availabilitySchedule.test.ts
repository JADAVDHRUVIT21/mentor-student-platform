import {
  describe,
  expect,
  it,
} from "vitest";

import type {
  MentorAvailabilityResponse,
} from "../types/availability";

import {
  getAvailabilityRequestErrorMessage,
  getNextAvailabilityRange,
  validateAvailabilitySchedule,
} from "./availabilitySchedule";

const NOW = Date.parse("2026-04-10T09:01:00Z");

function makeSlot(
  startTime: string,
  endTime: string,
  isActive = true,
): MentorAvailabilityResponse {
  return {
    id: `${startTime}-${endTime}`,
    mentor_id: "mentor-id",
    start_time: startTime,
    end_time: endTime,
    duration_minutes:
      (Date.parse(endTime) - Date.parse(startTime)) /
      60_000,
    is_active: isActive,
    created_at: startTime,
    updated_at: startTime,
  };
}

describe("availability schedule helpers", () => {
  it("suggests the next one-hour window after active overlaps", () => {
    const range = getNextAvailabilityRange(
      [
        makeSlot(
          "2026-04-10T09:30:00Z",
          "2026-04-10T10:30:00Z",
        ),
        makeSlot(
          "2026-04-10T10:30:00Z",
          "2026-04-10T11:30:00Z",
        ),
        makeSlot(
          "2026-04-10T09:30:00Z",
          "2026-04-10T10:30:00Z",
          false,
        ),
      ],
      NOW,
    );

    expect(range.start.toISOString()).toBe(
      "2026-04-10T11:30:00.000Z",
    );
    expect(range.end.toISOString()).toBe(
      "2026-04-10T12:30:00.000Z",
    );
  });

  it("accepts a valid future schedule", () => {
    expect(() =>
      validateAvailabilitySchedule(
        "2026-04-10T10:00:00Z",
        "2026-04-10T11:00:00Z",
        NOW,
      ),
    ).not.toThrow();
  });

  it.each([
    [
      "under minimum duration",
      "2026-04-10T10:00:00Z",
      "2026-04-10T10:10:00Z",
    ],
    [
      "over maximum duration",
      "2026-04-10T10:00:00Z",
      "2026-04-10T12:01:00Z",
    ],
    [
      "outside the advance window",
      "2026-05-11T10:00:00Z",
      "2026-05-11T11:00:00Z",
    ],
  ])("rejects a schedule %s", (_case, start, end) => {
    expect(() =>
      validateAvailabilitySchedule(
        start,
        end,
        NOW,
      ),
    ).toThrow();
  });

  it("shows a backend conflict reason when provided", () => {
    expect(
      getAvailabilityRequestErrorMessage(
        {
          response: {
            data: {
              detail: "This slot overlaps another slot.",
            },
          },
        },
        409,
        "Request failed.",
      ),
    ).toBe("This slot overlaps another slot.");
  });
});
