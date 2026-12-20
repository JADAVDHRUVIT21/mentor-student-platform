import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getCodeSnapshots } from "../api/collaboration";
import type {
  CodeSnapshotListResponse,
  CodeSnapshotResponse,
  DocumentSnapshotType,
} from "../types/collaboration";
import { useCodeSnapshots } from "./useCodeSnapshots";
import type { UseCodeSnapshotsOptions } from "./useCodeSnapshots";

vi.mock("../api/collaboration", () => ({
  getCodeSnapshots: vi.fn(),
}));

const api = vi.mocked(getCodeSnapshots);
const SESSION = "11111111-1111-4111-8111-111111111111";
const DOCUMENT = "22222222-2222-4222-8222-222222222222";
const OTHER_DOCUMENT = "33333333-3333-4333-8333-333333333333";

function options(overrides: Partial<UseCodeSnapshotsOptions> = {}): UseCodeSnapshotsOptions {
  return {
    sessionId: SESSION,
    documentId: DOCUMENT,
    enabled: true,
    canViewSnapshots: true,
    ...overrides,
  };
}

function snapshot(overrides: Partial<CodeSnapshotResponse> = {}): CodeSnapshotResponse {
  return {
    id: "44444444-4444-4444-8444-444444444444",
    document_id: DOCUMENT,
    snapshot_type: "manual",
    version: 1,
    revision: 12,
    sequence: 12,
    update_format: "yjs-v1",
    checksum: "a".repeat(64),
    created_at: "2026-12-19T10:00:00Z",
    character_count: 20,
    line_count: 2,
    content_size_bytes: 20,
    crdt_state_size_bytes: 40,
    state_vector_size_bytes: 8,
    ...overrides,
  };
}

function response(overrides: Partial<CodeSnapshotListResponse> = {}): CodeSnapshotListResponse {
  return {
    document_id: DOCUMENT,
    items: [snapshot()],
    total: 1,
    page: 1,
    page_size: 20,
    total_pages: 1,
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function mount(overrides: Partial<UseCodeSnapshotsOptions> = {}) {
  return renderHook((props: UseCodeSnapshotsOptions) => useCodeSnapshots(props), {
    initialProps: options(overrides),
  });
}

beforeEach(() => {
  api.mockReset();
  api.mockResolvedValue(response());
});

describe("useCodeSnapshots", () => {
  it("loads the first page with the default query and abort signal", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(api).toHaveBeenCalledWith(SESSION, {
      page: 1, page_size: 20, snapshot_type: null,
    }, { signal: expect.any(AbortSignal) });
    expect(result.current.snapshots).toEqual([snapshot()]);
    expect(result.current.total).toBe(1);
    expect(result.current.error).toBeNull();
  });

  it.each([
    { enabled: false },
    { canViewSnapshots: false },
    { sessionId: "" },
    { documentId: "" },
  ])("does not fetch when unavailable: %j", (overrides) => {
    const { result } = mount(overrides);
    expect(api).not.toHaveBeenCalled();
    expect(result.current.canLoad).toBe(false);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.snapshots).toEqual([]);
    act(() => result.current.refresh());
    expect(api).not.toHaveBeenCalled();
  });

  it.each([[0, 1], [101, 100], [5, 5], [NaN, 20], [2.5, 20]])(
    "normalizes page size %s to %s", async (input, expected) => {
      api.mockResolvedValue(response({ page_size: expected }));
      const { result } = mount({ pageSize: input });
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(result.current.pageSize).toBe(expected);
      expect(result.current.error).toBeNull();
    },
  );

  it("reports loading until the request resolves", async () => {
    const pending = deferred<CodeSnapshotListResponse>();
    api.mockReturnValueOnce(pending.promise);
    const { result } = mount();
    expect(result.current.isLoading).toBe(true);
    expect(result.current.snapshots).toEqual([]);
    await act(async () => pending.resolve(response()));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.snapshots).toHaveLength(1);
  });

  it("handles an empty history", async () => {
    api.mockResolvedValue(response({ items: [], total: 0, total_pages: 0 }));
    const { result } = mount();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.snapshots).toEqual([]);
    expect(result.current.total).toBe(0);
    expect(result.current.hasNextPage).toBe(false);
    expect(result.current.hasPreviousPage).toBe(false);
  });

  it.each<DocumentSnapshotType>(["initial", "automatic", "manual", "recovery", "final"])(
    "filters by %s", async (type) => {
      const { result } = mount();
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      api.mockResolvedValue(response({ items: [snapshot({ snapshot_type: type })] }));
      act(() => result.current.setSnapshotType(type));
      await waitFor(() => expect(result.current.isLoading).toBe(false));
      expect(api).toHaveBeenLastCalledWith(SESSION, {
        page: 1, page_size: 20, snapshot_type: type,
      }, { signal: expect.any(AbortSignal) });
      expect(result.current.snapshotType).toBe(type);
      expect(result.current.snapshots[0]?.snapshot_type).toBe(type);
    },
  );

  it("navigates pages and resets to page one when filtering", async () => {
    api.mockResolvedValue(response({ total: 41, total_pages: 3 }));
    const { result } = mount();
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    api.mockResolvedValue(response({ page: 2, total: 41, total_pages: 3 }));
    act(() => result.current.setPage(2));
    await waitFor(() => expect(result.current.hasPreviousPage).toBe(true));
    expect(result.current.page).toBe(2);
    api.mockResolvedValue(response());
    act(() => result.current.setSnapshotType("manual"));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.page).toBe(1);
    expect(result.current.hasPreviousPage).toBe(false);
    act(() => result.current.setSnapshotType(null));
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.snapshotType).toBeNull();
  });

  it("ignores invalid page numbers", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    act(() => {
      for (const page of [0, -1, 2, NaN, 1.5, Infinity]) result.current.setPage(page);
    });
    expect(result.current.page).toBe(1);
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("refreshes the current query", async () => {
    const { result } = mount();
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    api.mockResolvedValue(response({ items: [snapshot({ revision: 13 })] }));
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.snapshots[0]?.revision).toBe(13));
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("reports a request error and recovers on retry", async () => {
    api.mockRejectedValueOnce(new Error("Network unavailable"));
    const { result } = mount();
    await waitFor(() => expect(result.current.error).toBe("Network unavailable"));
    expect(result.current.isLoading).toBe(false);
    act(() => result.current.refresh());
    await waitFor(() => expect(result.current.snapshots).toHaveLength(1));
    expect(result.current.error).toBeNull();
  });

  it("uses a fallback for non-Error rejections", async () => {
    api.mockRejectedValueOnce("failure");
    const { result } = mount();
    await waitFor(() => expect(result.current.error).toBe("Unable to load document snapshots."));
  });

  it.each([
    [{ document_id: OTHER_DOCUMENT }, "Snapshot history document mismatch."],
    [{ total: -1 }, "Invalid snapshot pagination response."],
    [{ total_pages: -1 }, "Invalid snapshot pagination response."],
    [{ page: 0 }, "Invalid snapshot pagination response."],
    [{ page_size: 10 }, "Invalid snapshot pagination response."],
    [{ items: Array.from({ length: 21 }, () => snapshot()) }, "Invalid snapshot pagination response."],
    [{ page: 2 }, "Unexpected snapshot page received."],
  ] as const)("rejects invalid response metadata: %j", async (overrides, message) => {
    api.mockResolvedValue(response(overrides));
    const { result } = mount();
    await waitFor(() => expect(result.current.error).toBe(message));
    expect(result.current.snapshots).toEqual([]);
  });

  it("aborts on unmount", () => {
    api.mockReturnValueOnce(deferred<CodeSnapshotListResponse>().promise);
    const { unmount } = mount();
    const signal = api.mock.calls[0]?.[2]?.signal;
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
  });

  it("hides history immediately when permission is revoked", async () => {
    const { result, rerender } = mount();
    await waitFor(() => expect(result.current.snapshots).toHaveLength(1));
    rerender(options({ canViewSnapshots: false }));
    expect(result.current.snapshots).toEqual([]);
    expect(result.current.canLoad).toBe(false);
    expect(result.current.isLoading).toBe(false);
  });

  it("ignores a stale response after switching documents", async () => {
    const pending = deferred<CodeSnapshotListResponse>();
    api.mockReturnValueOnce(pending.promise);
    api.mockResolvedValue(response({ document_id: OTHER_DOCUMENT, items: [snapshot({ document_id: OTHER_DOCUMENT })] }));
    const { result, rerender } = mount();
    const signal = api.mock.calls[0]?.[2]?.signal;
    rerender(options({ documentId: OTHER_DOCUMENT }));
    await waitFor(() => expect(result.current.snapshots[0]?.document_id).toBe(OTHER_DOCUMENT));
    expect(signal?.aborted).toBe(true);
    await act(async () => pending.resolve(response()));
    expect(result.current.snapshots[0]?.document_id).toBe(OTHER_DOCUMENT);
    expect(result.current.error).toBeNull();
  });

  it("ignores stale errors after closing", async () => {
    const pending = deferred<CodeSnapshotListResponse>();
    api.mockReturnValueOnce(pending.promise);
    const { result, rerender } = mount();
    rerender(options({ enabled: false }));
    await act(async () => pending.reject(new Error("Old request")));
    expect(result.current.error).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });
});