
import {
  ArrowLeft,
  Code2,
  RefreshCw,
  Wifi,
  WifiOff,
} from "lucide-react";

import type {
  SessionWorkspaceData,
} from "../../hooks/useSessionWorkspace";

import SessionTimer from "./SessionTimer";

interface WorkspaceHeaderProps {
  workspace: SessionWorkspaceData;
  onBack: () => void;
}

export function WorkspaceHeader({
  workspace,
  onBack,
}: WorkspaceHeaderProps) {
  const {
    session,
    connectionStatus,
    isConnected,
    isFetching,
    isBusy,
    refreshWorkspace,
  } = workspace;

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur-xl">
      <div className="flex flex-wrap items-center justify-between gap-4 px-4 py-4 lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            disabled={isBusy}
            aria-label="Back to sessions"
            className="rounded-xl border border-border bg-surface-secondary p-2.5 transition hover:bg-surface-hover disabled:opacity-50"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="mb-1 flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FF5F57]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#FEBC2E]" />
              <span className="h-2.5 w-2.5 rounded-full bg-[#28C840]" />

              <span className="ml-1 text-xs text-muted-foreground">
                Session workspace
              </span>
            </div>

            <h1 className="truncate text-lg font-semibold sm:text-xl">
              {session?.title ?? "Session workspace"}
            </h1>

            {session && (
              <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                <Code2 className="h-3.5 w-3.5" />

                <span>
                  {session.programming_language === "python"
                    ? "Python"
                    : "JavaScript"}
                </span>

                <span>·</span>

                <span className="capitalize">
                  {session.status.replace(/_/g, " ")}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${
              isConnected
                ? "bg-success-soft text-success"
                : "bg-surface-secondary text-muted-foreground"
            }`}
          >
            {isConnected ? (
              <Wifi className="h-4 w-4" />
            ) : (
              <WifiOff className="h-4 w-4" />
            )}

            <span className="capitalize">
              {connectionStatus}
            </span>
          </div>

          {session && (
            <SessionTimer workspace={workspace} />
          )}

          <button
            type="button"
            aria-label="Refresh session"
            disabled={isFetching || isBusy}
            onClick={() => {
              void refreshWorkspace();
            }}
            className="rounded-xl border border-border bg-surface-secondary p-2.5 hover:bg-surface-hover disabled:opacity-50"
          >
            <RefreshCw
              className={`h-5 w-5 ${
                isFetching ? "animate-spin" : ""
              }`}
            />
          </button>
        </div>
      </div>
    </header>
  );
}

export default WorkspaceHeader;
