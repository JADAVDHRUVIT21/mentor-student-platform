
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";

import App from "./App.tsx";

import {
  initializeAuthentication,
} from "./lib/authSession";

import {
  initializeTheme,
} from "./lib/themeManager";

import useAuthStore, {
  getAuthGeneration,
  isLogoutInProgress,
} from "./stores/authStore";

/* ==========================================
   Initialize Application Theme
========================================== */

try {
  initializeTheme();
} catch {
  console.error(
    "Application theme initialization failed.",
  );
}

/* ==========================================
   Application Root
========================================== */

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error(
    "Application root element was not found.",
  );
}

const root = createRoot(rootElement);

/* ==========================================
   Initialize Authentication
========================================== */

const generation = getAuthGeneration();

void initializeAuthentication().catch(
  (error: unknown) => {
    console.error(
      "Authentication initialization failed.",
    );

    const store = useAuthStore.getState();

    if (
      !isLogoutInProgress() &&
      generation === getAuthGeneration() &&
      store.status === "initializing"
    ) {
      store.clearAuth();

      useAuthStore.getState().setError(
        "Unable to initialize authentication. " +
        "Please sign in again.",
      );
    }

    if (import.meta.env.DEV) {
      console.debug(
        "Authentication initialization error type:",
        error instanceof Error
          ? error.name
          : typeof error,
      );
    }
  },
);

/* ==========================================
   Render React Application
========================================== */

root.render(
  <StrictMode>
    <App />
  </StrictMode>,
);