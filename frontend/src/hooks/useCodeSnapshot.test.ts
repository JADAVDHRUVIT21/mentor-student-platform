
import {
  act,
  renderHook,
  waitFor,
} from "@testing-library/react";

import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { getCodeSnapshot } from "../api/collaboration";

import {
  useCodeSnapshot,
} from "./useCodeSnapshot";

import type {
  UseCodeSnapshotOptions,
} from "./useCodeSnapshot";

import type {
  CodeSnapshotDetailResponse,
} from "../types/collaboration";

/* ==========================================
   API Mock
========================================== */

vi.mock("../api/collaboration", () => ({
  getCodeSnapshot: vi.fn(),
}));

const mockGetCodeSnapshot =
  vi.mocked(getCodeSnapshot);

/* ==========================================
   Test Constants
========================================== */

const SESSION_ID =
  "11111111-1111-4111-8111-111111111111";

const DOCUMENT_ID =
  "22222222-2222-4222-8222-222222222222";

const SNAPSHOT_ID =
  "33333333-3333-4333-8333-333333333333";

const SECOND_SNAPSHOT_ID =
  "44444444-4444-4444-8444-444444444444";

const SECOND_DOCUMENT_ID =
  "55555555-5555-4555-8555-555555555555";

/* ==========================================
   Test Fixtures
========================================== */

function createOptions(
  overrides: Partial<UseCodeSnapshotOptions> = {},
): UseCodeSnapshotOptions {
  return {
    sessionId: SESSION_ID,
    documentId: DOCUMENT_ID,
    snapshotId: SNAPSHOT_ID,
    enabled: true,
    canViewSnapshots: true,
    ...overrides,
  };
}

function createSnapshot(
  overrides: Partial<CodeSnapshotDetailResponse> = {},
): CodeSnapshotDetailResponse {
  const content = 'print("Hello, world!")';

  return {
    id: SNAPSHOT_ID,
    document_id: DOCUMENT_ID,
    snapshot_type: "manual",
    version: 1,
    revision: 10,
    sequence: 20,
    update_format: "yjs-v1",
    checksum: "a".repeat(64),
    created_by: null,
    created_at: "2026-12-19T10:00:00Z",
    character_count: content.length,
    line_count: 1,
    content_size_bytes: content.length,
    crdt_state_size_bytes: 128,
    state_vector_size_bytes: 16,
    content,
    ...overrides,
  };
}

/* ==========================================
   Deferred Promise Helper
========================================== */

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;

  const promise = new Promise<T>(
    (resolvePromise, rejectPromise) => {
      resolve = resolvePromise;
      reject = rejectPromise;
    },
  );

  return {
    promise,
    resolve,
    reject,
  };
}

/* ==========================================
   Snapshot Detail Hook Tests
========================================== */

describe("useCodeSnapshot", () => {
  beforeEach(() => {
    mockGetCodeSnapshot.mockReset();

    mockGetCodeSnapshot.mockResolvedValue(
      createSnapshot(),
    );
  });

  /* ========================================
     Initial Request
  ======================================== */

  it("fetches the selected snapshot", async () => {
    const { result } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(mockGetCodeSnapshot).toHaveBeenCalledWith(
      SESSION_ID,
      SNAPSHOT_ID,
      {
        signal: expect.any(AbortSignal),
      },
    );

    expect(result.current.snapshot).toEqual(
      createSnapshot(),
    );

    expect(result.current.content).toBe(
      'print("Hello, world!")',
    );

    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.canLoad).toBe(true);
  });

  /* ========================================
     Permissions and Availability
  ======================================== */

  const unavailableCases: Array<{
    name: string;
    overrides: Partial<UseCodeSnapshotOptions>;
  }> = [
    {
      name: "disabled hook",
      overrides: { enabled: false },
    },
    {
      name: "missing viewing permission",
      overrides: { canViewSnapshots: false },
    },
    {
      name: "missing session ID",
      overrides: { sessionId: "" },
    },
    {
      name: "missing document ID",
      overrides: { documentId: "" },
    },
    {
      name: "null snapshot ID",
      overrides: { snapshotId: null },
    },
    {
      name: "empty snapshot ID",
      overrides: { snapshotId: "" },
    },
  ];

  it.each(unavailableCases)(
    "does not fetch with $name",
    ({ overrides }) => {
      const { result } = renderHook(() =>
        useCodeSnapshot(createOptions(overrides)),
      );

      expect(mockGetCodeSnapshot).not.toHaveBeenCalled();

      expect(result.current.canLoad).toBe(false);
      expect(result.current.isLoading).toBe(false);
      expect(result.current.isReady).toBe(false);
      expect(result.current.snapshot).toBeNull();
      expect(result.current.content).toBe("");
      expect(result.current.error).toBeNull();
    },
  );

  /* ========================================
     Loading State
  ======================================== */

  it("exposes loading state while fetching", async () => {
    const request =
      deferred<CodeSnapshotDetailResponse>();

    mockGetCodeSnapshot.mockReturnValueOnce(
      request.promise,
    );

    const { result } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    expect(result.current.isLoading).toBe(true);
    expect(result.current.isReady).toBe(false);
    expect(result.current.snapshot).toBeNull();
    expect(result.current.content).toBe("");

    await act(async () => {
      request.resolve(createSnapshot());
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.isReady).toBe(true);
  });

  /* ========================================
     Empty Source Code
  ======================================== */

  it("supports snapshots with empty source code", async () => {
    mockGetCodeSnapshot.mockResolvedValueOnce(
      createSnapshot({
        content: "",
        character_count: 0,
        content_size_bytes: 0,
      }),
    );

    const { result } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.content).toBe("");
    expect(result.current.snapshot).not.toBeNull();
  });

  /* ========================================
     Snapshot Selection
  ======================================== */

  it("fetches a newly selected snapshot", async () => {
    const { result, rerender } = renderHook(
      (options: UseCodeSnapshotOptions) =>
        useCodeSnapshot(options),
      {
        initialProps: createOptions(),
      },
    );

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    mockGetCodeSnapshot.mockResolvedValueOnce(
      createSnapshot({
        id: SECOND_SNAPSHOT_ID,
        revision: 20,
        content: "print(20)",
      }),
    );

    rerender(
      createOptions({
        snapshotId: SECOND_SNAPSHOT_ID,
      }),
    );

    await waitFor(() => {
      expect(result.current.snapshot?.id).toBe(
        SECOND_SNAPSHOT_ID,
      );
    });

    expect(result.current.content).toBe("print(20)");
    expect(mockGetCodeSnapshot).toHaveBeenCalledTimes(2);
  });

  /* ========================================
     Response Validation
  ======================================== */

  it("rejects a mismatched snapshot ID", async () => {
    mockGetCodeSnapshot.mockResolvedValueOnce(
      createSnapshot({
        id: SECOND_SNAPSHOT_ID,
      }),
    );

    const { result } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    await waitFor(() => {
      expect(result.current.error).toBe(
        "Snapshot ID mismatch.",
      );
    });

    expect(result.current.snapshot).toBeNull();
    expect(result.current.isReady).toBe(false);
  });

  it("rejects a cross-document snapshot", async () => {
    mockGetCodeSnapshot.mockResolvedValueOnce(
      createSnapshot({
        document_id: SECOND_DOCUMENT_ID,
      }),
    );

    const { result } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    await waitFor(() => {
      expect(result.current.error).toBe(
        "Snapshot document mismatch.",
      );
    });

    expect(result.current.snapshot).toBeNull();
    expect(result.current.content).toBe("");
    expect(result.current.isReady).toBe(false);
  });

  it("rejects invalid source code", async () => {
    mockGetCodeSnapshot.mockResolvedValueOnce({
      ...createSnapshot(),
      content: null,
    } as unknown as CodeSnapshotDetailResponse);

    const { result } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    await waitFor(() => {
      expect(result.current.error).toBe(
        "Invalid snapshot source code.",
      );
    });

    expect(result.current.isReady).toBe(false);
    expect(result.current.snapshot).toBeNull();
  });

  it("rejects an empty API response", async () => {
    mockGetCodeSnapshot.mockResolvedValueOnce(
      null as unknown as CodeSnapshotDetailResponse,
    );

    const { result } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    await waitFor(() => {
      expect(result.current.error).toBe(
        "Snapshot ID mismatch.",
      );
    });
  });

  /* ========================================
     Error Handling
  ======================================== */

  it("exposes API errors", async () => {
    mockGetCodeSnapshot.mockRejectedValueOnce(
      new Error("Snapshot not found."),
    );

    const { result } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    await waitFor(() => {
      expect(result.current.error).toBe(
        "Snapshot not found.",
      );
    });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.isReady).toBe(false);
    expect(result.current.snapshot).toBeNull();
  });

  it("provides a fallback for unknown errors", async () => {
    mockGetCodeSnapshot.mockRejectedValueOnce(
      "Unknown failure",
    );

    const { result } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    await waitFor(() => {
      expect(result.current.error).toBe(
        "Unable to load snapshot source code.",
      );
    });
  });

  /* ========================================
     Refresh and Retry
  ======================================== */

  it("refreshes the current snapshot", async () => {
    const { result } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    act(() => {
      result.current.refresh();
    });

    await waitFor(() => {
      expect(mockGetCodeSnapshot).toHaveBeenCalledTimes(2);
      expect(result.current.isReady).toBe(true);
    });
  });

  it("recovers after a failed request", async () => {
    mockGetCodeSnapshot.mockRejectedValueOnce(
      new Error("Network error."),
    );

    const { result } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    await waitFor(() => {
      expect(result.current.error).toBe(
        "Network error.",
      );
    });

    act(() => {
      result.current.refresh();
    });

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(result.current.error).toBeNull();
    expect(result.current.snapshot).not.toBeNull();
  });

  it("does not refresh without permission", () => {
    const { result } = renderHook(() =>
      useCodeSnapshot(
        createOptions({
          canViewSnapshots: false,
        }),
      ),
    );

    act(() => {
      result.current.refresh();
    });

    expect(mockGetCodeSnapshot).not.toHaveBeenCalled();
  });

  /* ========================================
     Request Cancellation
  ======================================== */

  it("aborts the request on unmount", () => {
    const request =
      deferred<CodeSnapshotDetailResponse>();

    mockGetCodeSnapshot.mockReturnValueOnce(
      request.promise,
    );

    const { unmount } = renderHook(() =>
      useCodeSnapshot(createOptions()),
    );

    const signal =
      mockGetCodeSnapshot.mock.calls[0][2]?.signal;

    expect(signal?.aborted).toBe(false);

    unmount();

    expect(signal?.aborted).toBe(true);
  });

  it("aborts the previous snapshot request", async () => {
    const request =
      deferred<CodeSnapshotDetailResponse>();

    mockGetCodeSnapshot.mockReturnValueOnce(
      request.promise,
    );

    const { result, rerender } = renderHook(
      (options: UseCodeSnapshotOptions) =>
        useCodeSnapshot(options),
      {
        initialProps: createOptions(),
      },
    );

    const previousSignal =
      mockGetCodeSnapshot.mock.calls[0][2]?.signal;

    mockGetCodeSnapshot.mockResolvedValueOnce(
      createSnapshot({
        id: SECOND_SNAPSHOT_ID,
      }),
    );

    rerender(
      createOptions({
        snapshotId: SECOND_SNAPSHOT_ID,
      }),
    );

    expect(previousSignal?.aborted).toBe(true);

    await waitFor(() => {
      expect(result.current.snapshot?.id).toBe(
        SECOND_SNAPSHOT_ID,
      );
    });
  });

  /* ========================================
     Stale Response Protection
  ======================================== */

  it("ignores a late response from an old snapshot", async () => {
    const oldRequest =
      deferred<CodeSnapshotDetailResponse>();

    mockGetCodeSnapshot.mockReturnValueOnce(
      oldRequest.promise,
    );

    const { result, rerender } = renderHook(
      (options: UseCodeSnapshotOptions) =>
        useCodeSnapshot(options),
      {
        initialProps: createOptions(),
      },
    );

    mockGetCodeSnapshot.mockResolvedValueOnce(
      createSnapshot({
        id: SECOND_SNAPSHOT_ID,
        content: "new snapshot",
      }),
    );

    rerender(
      createOptions({
        snapshotId: SECOND_SNAPSHOT_ID,
      }),
    );

    await waitFor(() => {
      expect(result.current.content).toBe(
        "new snapshot",
      );
    });

    await act(async () => {
      oldRequest.resolve(
        createSnapshot({
          content: "old snapshot",
        }),
      );
    });

    expect(result.current.content).toBe(
      "new snapshot",
    );

    expect(result.current.snapshot?.id).toBe(
      SECOND_SNAPSHOT_ID,
    );
  });

  it("ignores errors from cancelled requests", async () => {
    const oldRequest =
      deferred<CodeSnapshotDetailResponse>();

    mockGetCodeSnapshot.mockReturnValueOnce(
      oldRequest.promise,
    );

    const { result, rerender } = renderHook(
      (options: UseCodeSnapshotOptions) =>
        useCodeSnapshot(options),
      {
        initialProps: createOptions(),
      },
    );

    mockGetCodeSnapshot.mockResolvedValueOnce(
      createSnapshot({
        id: SECOND_SNAPSHOT_ID,
      }),
    );

    rerender(
      createOptions({
        snapshotId: SECOND_SNAPSHOT_ID,
      }),
    );

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    await act(async () => {
      oldRequest.reject(
        new Error("Cancelled request failed."),
      );
    });

    expect(result.current.error).toBeNull();
    expect(result.current.isReady).toBe(true);
  });

  /* ========================================
     Permission Revocation
  ======================================== */

  it("clears loaded content when permission is revoked", async () => {
    const { result, rerender } = renderHook(
      (options: UseCodeSnapshotOptions) =>
        useCodeSnapshot(options),
      {
        initialProps: createOptions(),
      },
    );

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    rerender(
      createOptions({
        canViewSnapshots: false,
      }),
    );

    expect(result.current.snapshot).toBeNull();
    expect(result.current.content).toBe("");
    expect(result.current.canLoad).toBe(false);
    expect(result.current.isReady).toBe(false);
  });

  it("cancels pending requests when permission is revoked", async () => {
    const request =
      deferred<CodeSnapshotDetailResponse>();

    mockGetCodeSnapshot.mockReturnValueOnce(
      request.promise,
    );

    const { result, rerender } = renderHook(
      (options: UseCodeSnapshotOptions) =>
        useCodeSnapshot(options),
      {
        initialProps: createOptions(),
      },
    );

    const signal =
      mockGetCodeSnapshot.mock.calls[0][2]?.signal;

    rerender(
      createOptions({
        canViewSnapshots: false,
      }),
    );

    expect(signal?.aborted).toBe(true);

    await act(async () => {
      request.resolve(createSnapshot());
    });

    expect(result.current.snapshot).toBeNull();
    expect(result.current.content).toBe("");
    expect(result.current.isReady).toBe(false);
  });

  /* ========================================
     Dialog Lifecycle
  ======================================== */

  it("clears snapshot content when disabled", async () => {
    const { result, rerender } = renderHook(
      (options: UseCodeSnapshotOptions) =>
        useCodeSnapshot(options),
      {
        initialProps: createOptions(),
      },
    );

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    rerender(
      createOptions({
        enabled: false,
      }),
    );

    expect(result.current.snapshot).toBeNull();
    expect(result.current.content).toBe("");
    expect(result.current.isLoading).toBe(false);
  });

  it("fetches again when re-enabled", async () => {
    const { result, rerender } = renderHook(
      (options: UseCodeSnapshotOptions) =>
        useCodeSnapshot(options),
      {
        initialProps: createOptions({
          enabled: false,
        }),
      },
    );

    expect(mockGetCodeSnapshot).not.toHaveBeenCalled();

    rerender(createOptions());

    await waitFor(() => {
      expect(result.current.isReady).toBe(true);
    });

    expect(mockGetCodeSnapshot).toHaveBeenCalledTimes(1);
  });
});
