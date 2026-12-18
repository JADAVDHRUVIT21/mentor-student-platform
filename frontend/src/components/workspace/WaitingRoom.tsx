
import {
  Clock3,
  Loader2,
  LogIn,
  Play,
  CheckCircle2,
  CalendarDays,
} from "lucide-react";

import { toast } from "sonner";

import type {
  SessionWorkspaceData,
} from "../../hooks/useSessionWorkspace";

import SessionTimer from "./SessionTimer";

interface WaitingRoomProps {
  workspace: SessionWorkspaceData;
}

export function WaitingRoom({
  workspace,
}: WaitingRoomProps) {
  const {
    session,
    access,
    isMentor,
    isJoined,
    isConnected,
    canJoin,
    canStart,
    isBusy,
    isJoining,
    isStarting,
    isLive,
    joinWorkspace,
    startWorkspace,
  } = workspace;

  const handleJoin = async () => {
    try {
      await joinWorkspace();
    } catch {
      // The workspace hook exposes the error.
    }
  };

  const handleStart = async () => {
    try {
      const response = await startWorkspace();

      toast.success(response.message);
    } catch {
      // The workspace hook exposes the error.
    }
  };

  return (
    <section className="flex min-h-[420px] items-center justify-center rounded-3xl border border-border bg-surface p-6 sm:p-10">
      <div className="w-full max-w-md space-y-6 text-center">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-primary-soft text-primary">
          {isJoined && isConnected ? (
            <CheckCircle2 className="h-10 w-10" />
          ) : (
            <Clock3 className="h-10 w-10" />
          )}
        </div>

        <div>
          <h2 className="text-2xl font-semibold">
            {isLive
              ? "Your session is live"
              : "Session waiting room"}
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            {isJoined && isConnected
              ? "You have joined successfully. Collaboration becomes available when the mentor starts the session."
              : access?.message ??
                "Join the session when the waiting room becomes available."}
          </p>
        </div>

        {session && (
          <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <CalendarDays className="h-4 w-4" />

            {new Date(
              session.scheduled_start,
            ).toLocaleString()}
          </div>
        )}

        <div className="flex justify-center">
          <SessionTimer workspace={workspace} />
        </div>

        <div className="space-y-3">
          {!isJoined && (
            <button
              type="button"
              disabled={!canJoin || isBusy}
              onClick={() => void handleJoin()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-medium text-primary-foreground transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isJoining ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <LogIn className="h-5 w-5" />
              )}

              {isJoining ? "Joining..." : "Join session"}
            </button>
          )}

          {isMentor && isJoined && !isLive && (
            <button
              type="button"
              disabled={!canStart || !isConnected || isBusy}
              onClick={() => void handleStart()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-success px-5 py-3 font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isStarting ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Play className="h-5 w-5" />
              )}

              {isStarting
                ? "Starting..."
                : "Start session"}
            </button>
          )}

          {!isMentor && isJoined && !isLive && (
            <p className="rounded-xl bg-surface-secondary p-3 text-sm text-muted-foreground">
              Waiting for your mentor to start the session.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export default WaitingRoom;
