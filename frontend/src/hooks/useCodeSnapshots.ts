import { useCallback, useEffect, useState } from "react";

import { getCodeSnapshots } from "../api/collaboration";
import type {
  CodeSnapshotListResponse,
  DocumentSnapshotType,
} from "../types/collaboration";

export interface UseCodeSnapshotsOptions {
  sessionId: string;
  documentId: string;
  enabled: boolean;
  canViewSnapshots: boolean;
  pageSize?: number;
}

const EMPTY_SNAPSHOTS: CodeSnapshotListResponse["items"] = [];

interface SnapshotRequestState {
  key: string;
  data: CodeSnapshotListResponse | null;
  error: string | null;
  isLoading: boolean;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Unable to load document snapshots.";
}

export function useCodeSnapshots({
  sessionId,
  documentId,
  enabled,
  canViewSnapshots,
  pageSize = 20,
}: UseCodeSnapshotsOptions) {
  const normalizedPageSize = Number.isSafeInteger(pageSize)
    ? Math.min(100, Math.max(1, pageSize))
    : 20;

  const scope = JSON.stringify([sessionId, documentId, normalizedPageSize]);
  const [query, setQuery] = useState<{
    scope: string;
    page: number;
    snapshotType: DocumentSnapshotType | null;
  }>({ scope, page: 1, snapshotType: null });
  const page = query.scope === scope ? query.page : 1;
  const snapshotType = query.scope === scope ? query.snapshotType : null;
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [request, setRequest] = useState<SnapshotRequestState | null>(null);

  const canLoad = Boolean(enabled && canViewSnapshots && sessionId && documentId);
  const key = JSON.stringify([scope, page, snapshotType, refreshVersion, canLoad]);
  const current = canLoad && request?.key === key ? request : null;
  const data = current?.data ?? null;
  const totalPages = data?.total_pages ?? 0;

  useEffect(() => {
    if (!canLoad) {
      setRequest(null);
      return;
    }

    const controller = new AbortController();
    let active = true;

    setRequest({ key, data: null, error: null, isLoading: true });

    async function loadSnapshots(): Promise<void> {
      try {
        const response = await getCodeSnapshots(
          sessionId,
          { page, page_size: normalizedPageSize, snapshot_type: snapshotType },
          { signal: controller.signal },
        );

        if (!active || controller.signal.aborted) return;

        if (response.document_id !== documentId) {
          throw new Error("Snapshot history document mismatch.");
        }

        if (
          !Number.isSafeInteger(response.total) || response.total < 0 ||
          !Number.isSafeInteger(response.total_pages) || response.total_pages < 0 ||
          !Number.isSafeInteger(response.page) || response.page < 1 ||
          response.page_size !== normalizedPageSize ||
          response.items.length > normalizedPageSize
        ) {
          throw new Error("Invalid snapshot pagination response.");
        }

        const lastPage = Math.max(1, response.total_pages);
        if (page > lastPage) {
          setQuery({ scope, page: lastPage, snapshotType });
          return;
        }

        if (response.page !== page) {
          throw new Error("Unexpected snapshot page received.");
        }

        setRequest({ key, data: response, error: null, isLoading: false });
      } catch (error) {
        if (!active || controller.signal.aborted) return;
        setRequest({ key, data: null, error: getErrorMessage(error), isLoading: false });
      }
    }

    void loadSnapshots();

    return () => {
      active = false;
      controller.abort();
    };
  }, [canLoad, key, scope, sessionId, documentId, page, normalizedPageSize, snapshotType]);

  const setPage = useCallback((nextPage: number) => {
    if (!canLoad || !Number.isSafeInteger(nextPage) || nextPage < 1) return;
    if (nextPage > Math.max(1, totalPages)) return;
    setQuery({ scope, page: nextPage, snapshotType });
  }, [canLoad, scope, snapshotType, totalPages]);

  const setSnapshotType = useCallback((nextType: DocumentSnapshotType | null) => {
    setQuery({ scope, page: 1, snapshotType: nextType });
  }, [scope]);

  const refresh = useCallback(() => {
    if (canLoad) setRefreshVersion((value) => value + 1);
  }, [canLoad]);

  return {
    snapshots: data?.items ?? EMPTY_SNAPSHOTS,
    total: data?.total ?? 0,
    page,
    pageSize: normalizedPageSize,
    totalPages,
    snapshotType,
    isLoading: canLoad && (current === null || current.isLoading),
    error: current?.error ?? null,
    canLoad,
    hasPreviousPage: canLoad && data !== null && page > 1,
    hasNextPage: canLoad && data !== null && page < totalPages,
    setPage,
    setSnapshotType,
    refresh,
  };
}

export default useCodeSnapshots;