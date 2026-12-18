
import { Clock3, Timer } from "lucide-react";

import {
  formatWorkspaceDuration,
  type SessionWorkspaceData,
} from "../../hooks/useSessionWorkspace";

interface SessionTimerProps {
  workspace: SessionWorkspaceData;
}

export function SessionTimer({
  workspace,
}: SessionTimerProps) {
  const {
    isLive,
    isTerminal,
    canJoin,
    remainingSeconds,
    secondsUntilJoin,
    secondsUntilStart,
    elapsedSeconds,
  } = workspace;

  const seconds = isTerminal
    ? elapsedSeconds
    : isLive
      ? remainingSeconds
      : canJoin
        ? secondsUntilStart
        : secondsUntilJoin;

  const label = isTerminal
    ? "Session duration"
    : isLive
      ? "Time remaining"
      : canJoin
        ? "Scheduled start"
        : "Waiting room opens in";

  const isUrgent =
    isLive && remainingSeconds <= 300;

  return (
    <div
      className={`flex items-center gap-3 rounded-2xl border px-4 py-3 ${
        isUrgent
          ? "border-danger/30 bg-danger-soft text-danger"
          : "border-border bg-surface-secondary"
      }`}
    >
      <div className="rounded-xl bg-surface p-2.5">
        {isLive ? (
          <Timer className="h-5 w-5" />
        ) : (
          <Clock3 className="h-5 w-5" />
        )}
      </div>

      <div>
        <p className="text-xs text-muted-foreground">
          {label}
        </p>

        <p className="font-mono text-xl font-semibold tabular-nums">
          {formatWorkspaceDuration(seconds)}
        </p>
      </div>
    </div>
  );
}

export default SessionTimer;
