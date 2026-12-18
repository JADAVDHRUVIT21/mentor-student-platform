/**
 * Mentor Student Platform
 * Root Application Component
 */

import { Toaster } from "sonner";

import AppRouter from "./routes/AppRouter";

import AppQueryProvider from "./providers/AppQueryProvider";

import "./App.css";

function App() {
  return (
    <AppQueryProvider>
      {/* Application Router */}

      <AppRouter />

      {/* Global Toast Notifications */}

      <Toaster
        position="top-right"
        richColors
        closeButton
        theme="system"
        duration={4000}
      />
    </AppQueryProvider>
  );
}

export default App;