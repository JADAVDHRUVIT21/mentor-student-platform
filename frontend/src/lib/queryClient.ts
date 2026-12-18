/**
 * Mentor Student Platform
 * Centralized React Query configuration
 */

import { QueryClient } from "@tanstack/react-query";

// ============================================================
// QUERY CONFIGURATION
// ============================================================

export const QUERY_CONFIG = Object.freeze({
  STALE_TIME: 30 * 1000,

  GC_TIME: 5 * 60 * 1000,

  DASHBOARD_STALE_TIME: 15 * 1000,

  PROFILE_STALE_TIME: 60 * 1000,

  AVAILABILITY_STALE_TIME: 15 * 1000,

  SESSION_STALE_TIME: 15 * 1000,
} as const);

// ============================================================
// QUERY CLIENT FACTORY
// ============================================================

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: QUERY_CONFIG.STALE_TIME,

        gcTime: QUERY_CONFIG.GC_TIME,

        retry: false,

        refetchOnWindowFocus: true,

        refetchOnReconnect: true,

        refetchOnMount: true,

        networkMode: "online",
      },

      mutations: {
        retry: false,

        networkMode: "online",
      },
    },
  });
}