
import {
  LogOut,
  PhoneOff,
  RefreshCw,
  Loader2,
  Mic,
  Video,
  Monitor,
  MessageSquare,
} from "lucide-react";

import { toast } from "sonner";

import type {
  SessionWorkspaceData,
} from "../../hooks/useSessionWorkspace";

interface WorkspaceToolbarProps {
  workspace: SessionWorkspaceData;
  onLeave: () => void;
}

export function WorkspaceToolbar({
  workspace,
  onLeave,
}: WorkspaceToolbarProps) {
  const {
    isMentor,
    isBusy,
    isEnding,
    isJoined,
    isConnected,
    isTerminal,
    canEnd,
    connectionStatus,
    reconnectWorkspace,
    endWorkspace,
  } = workspace;

  const handleEnd = async () => {
    const confirmed = window.confirm(
      "End this session for both participants? This action cannot be undone.",
    );

    if (!confirmed) return;

    try {
      const response = await endWorkspace();

      toast.success(response.message);
    } catch {
      // Error is displayed by the workspace page.
    }
  };

  const pendingControls = [
    {
      icon: Mic,
      label: "Microphone",
    },
    {
      icon: Video,
      label: "Camera",
    },
    {
      icon: Monitor,
      label: "Screen share",
    },
    {
      icon: MessageSquare,
      label: "Chat",
    },
  ];

  return (
    <footer className="sticky bottom-0 z-30 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-3 sm:justify-between">
        <div className="flex items-center gap-2">
          {pendingControls.map(
            ({ icon: Icon, label }) => (
              <button
                key={label}
                type="button"
                disabled
                aria-label={label}
                title={`${label} — integration pending`}
                className="flex h-11 w-11 cursor-not-allowed items-center justify-center rounded-xl border border-border bg-surface-secondary text-muted-foreground opacity-50"
              >
                <Icon className="h-5 w-5" />
              </button>
            ),
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {isJoined &&
            !isConnected &&
            !isTerminal && (
              <button
                type="button"
                disabled={
                  isBusy ||
                  connectionStatus === "connecting" ||
                  connectionStatus === "authenticating" ||
                  connectionStatus === "reconnecting"
                }
                onClick={() => {
                  void reconnectWorkspace();
                }}
                className="flex items-center gap-2 rounded-xl border border-border bg-surface-secondary px-4 py-2.5 text-sm font-medium hover:bg-surface-hover disabled:opacity-50"
              >
                <RefreshCw className="h-4 w-4" />
                Reconnect
              </button>
            )}

          <button
            type="button"
            disabled={isBusy}
            onClick={onLeave}
            className="flex items-center gap-2 rounded-xl border border-border bg-surface-secondary px-4 py-2.5 text-sm font-medium hover:bg-surface-hover disabled:opacity-50"
          >
            <LogOut className="h-4 w-4" />

            {isTerminal ? "Back to sessions" : "Leave"}
          </button>

          {isMentor && canEnd && !isTerminal && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleEnd()}
              className="flex items-center gap-2 rounded-xl bg-danger px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {isEnding ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PhoneOff className="h-4 w-4" />
              )}

              {isEnding ? "Ending..." : "End session"}
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}

export default WorkspaceToolbar;
