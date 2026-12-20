
import {
  useCallback,
  useEffect,
  useState,
} from "react";

import { getCodeSnapshot } from "../api/collaboration";

import type {
  CodeSnapshotDetailResponse,
} from "../types/collaboration";

/* ==========================================
   Hook Options
========================================== */

export interface UseCodeSnapshotOptions {
  sessionId: string;

  documentId: string;

  snapshotId: string | null;

  enabled: boolean;

  canViewSnapshots: boolean;
}

/* ==========================================
   Request State
========================================== */

interface SnapshotRequestState {
  key: string;

  data: CodeSnapshotDetailResponse | null;

  error: string | null;

  isLoading: boolean;
}

/* ==========================================
   Error Handling
========================================== */

function getErrorMessage(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : "Unable to load snapshot source code.";
}

/* ==========================================
   Snapshot Detail Hook
========================================== */

export function useCodeSnapshot({
  sessionId,
  documentId,
  snapshotId,
  enabled,
  canViewSnapshots,
}: UseCodeSnapshotOptions) {
  /* ========================================
     Request State
  ======================================== */

  const [request, setRequest] =
    useState<SnapshotRequestState | null>(null);

  const [refreshVersion, setRefreshVersion] =
    useState(0);

  /* ========================================
     Permission and Availability
  ======================================== */

  const canLoad = Boolean(
    enabled &&
      canViewSnapshots &&
      sessionId &&
      documentId &&
      snapshotId,
  );

  /* ========================================
     Request Identity
  ======================================== */

  const key = JSON.stringify([
    sessionId,
    documentId,
    snapshotId,
    refreshVersion,
    canLoad,
  ]);

  const current =
    canLoad && request?.key === key
      ? request
      : null;

  const snapshot = current?.data ?? null;

  /* ========================================
     Fetch Snapshot Details
  ======================================== */

  useEffect(() => {
    if (!canLoad || !snapshotId) {
      setRequest(null);

      return;
    }

    const controller = new AbortController();

    let active = true;

    setRequest({
      key,
      data: null,
      error: null,
      isLoading: true,
    });

    async function loadSnapshot(
      selectedSnapshotId: string,
    ): Promise<void> {
      try {
        const response = await getCodeSnapshot(
          sessionId,
          selectedSnapshotId,
          {
            signal: controller.signal,
          },
        );

        /* Ignore cancelled or outdated requests. */

        if (!active || controller.signal.aborted) {
          return;
        }

        /* Validate snapshot identity. */

        if (
          !response ||
          response.id !== selectedSnapshotId
        ) {
          throw new Error(
            "Snapshot ID mismatch.",
          );
        }

        /* Prevent cross-document previews. */

        if (response.document_id !== documentId) {
          throw new Error(
            "Snapshot document mismatch.",
          );
        }

        /* Validate source code availability. */

        if (typeof response.content !== "string") {
          throw new Error(
            "Invalid snapshot source code.",
          );
        }

        /* Store validated snapshot. */

        setRequest({
          key,
          data: response,
          error: null,
          isLoading: false,
        });
      } catch (error) {
        if (!active || controller.signal.aborted) {
          return;
        }

        setRequest({
          key,
          data: null,
          error: getErrorMessage(error),
          isLoading: false,
        });
      }
    }

    void loadSnapshot(snapshotId);

    /* ======================================
       Request Cleanup
    ====================================== */

    return () => {
      active = false;

      controller.abort();
    };
  }, [
    canLoad,
    key,
    sessionId,
    documentId,
    snapshotId,
  ]);

  /* ========================================
     Refresh Snapshot
  ======================================== */

  const refresh = useCallback(() => {
    if (!canLoad) {
      return;
    }

    setRefreshVersion(
      (previous) => previous + 1,
    );
  }, [canLoad]);

  /* ========================================
     Derived State
  ======================================== */

  const isLoading =
    canLoad &&
    (current === null || current.isLoading);

  const error = current?.error ?? null;

  const isReady =
    canLoad &&
    snapshot !== null &&
    !isLoading &&
    error === null;

  /* ========================================
     Public Hook Interface
  ======================================== */

  return {
    snapshot,

    content: snapshot?.content ?? "",

    isLoading,

    isReady,

    error,

    canLoad,

    refresh,
  };
}

/* ==========================================
   Default Export
========================================== */

export default useCodeSnapshot;
