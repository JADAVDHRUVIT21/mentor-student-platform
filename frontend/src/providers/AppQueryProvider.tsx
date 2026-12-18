/**
 * Mentor Student Platform
 * Authentication-scoped React Query provider
 */

import {
  useEffect,
  useState,
} from "react";

import type {
  ReactNode,
} from "react";

import {
  QueryClientProvider,
} from "@tanstack/react-query";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
} from "../stores/authStore";

import {
  createAppQueryClient,
} from "../lib/queryClient";

// ============================================================
// PROVIDER PROPS
// ============================================================

interface AppQueryProviderProps {
  children: ReactNode;
}

// ============================================================
// SCOPED QUERY PROVIDER
// ============================================================

function ScopedQueryProvider({
  children,
}: AppQueryProviderProps) {
  const [queryClient] = useState(
    createAppQueryClient,
  );

  useEffect(() => {
    return () => {
      // Cancel outstanding query requests.
      void queryClient.cancelQueries(
        {},
        {
          silent: true,
        },
      );

      // Remove query and mutation cache entries.
      queryClient.clear();
    };
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );
}

// ============================================================
// AUTHENTICATION-SCOPED PROVIDER
// ============================================================

export function AppQueryProvider({
  children,
}: AppQueryProviderProps) {
  const user = useAuthStore(selectUser);

  const authStatus = useAuthStore(
    selectAuthStatus,
  );

  const cacheScope =
    authStatus === "authenticated" &&
    user &&
    user.is_active
      ? `authenticated:${user.id}:${user.role}`
      : "public";

  return (
    <ScopedQueryProvider key={cacheScope}>
      {children}
    </ScopedQueryProvider>
  );
}

export default AppQueryProvider;