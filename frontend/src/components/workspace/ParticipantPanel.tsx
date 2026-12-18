
import {
  Users,
  GraduationCap,
  ShieldCheck,
} from "lucide-react";

import type {
  SessionWorkspaceData,
} from "../../hooks/useSessionWorkspace";

interface ParticipantPanelProps {
  workspace: SessionWorkspaceData;
}

export function ParticipantPanel({
  workspace,
}: ParticipantPanelProps) {
  const { participants } = workspace;

  const onlineCount = participants.filter(
    (participant) => participant.isOnline,
  ).length;

  return (
    <section className="rounded-2xl border border-border bg-surface p-4">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" />

          <h2 className="font-semibold">
            Participants
          </h2>
        </div>

        <span className="rounded-full bg-success-soft px-2.5 py-1 text-xs font-medium text-success">
          {onlineCount}/{participants.length} online
        </span>
      </div>

      <div className="space-y-3">
        {participants.map((participant) => {
          const initials = participant.fullName
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((part) => part[0])
            .join("")
            .toUpperCase();

          return (
            <div
              key={participant.userId}
              className="flex items-center gap-3 rounded-xl border border-border bg-surface-secondary p-3"
            >
              <div className="relative shrink-0">
                {participant.avatarUrl ? (
                  <img
                    src={participant.avatarUrl}
                    alt={participant.fullName}
                    className="h-11 w-11 rounded-full object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary">
                    {initials}
                  </div>
                )}

                <span
                  className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-surface ${
                    participant.isOnline
                      ? "bg-success"
                      : "bg-muted-foreground"
                  }`}
                />
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {participant.fullName}

                  {participant.isCurrentUser && (
                    <span className="ml-1 text-xs font-normal text-muted-foreground">
                      (You)
                    </span>
                  )}
                </p>

                <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  {participant.role === "mentor" ? (
                    <ShieldCheck className="h-3.5 w-3.5" />
                  ) : (
                    <GraduationCap className="h-3.5 w-3.5" />
                  )}

                  <span className="capitalize">
                    {participant.role}
                  </span>

                  <span>·</span>

                  <span
                    className={
                      participant.isOnline
                        ? "text-success"
                        : ""
                    }
                  >
                    {participant.isOnline
                      ? "Online"
                      : "Offline"}
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {participants.length === 0 && (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Participant information is unavailable.
          </p>
        )}
      </div>
    </section>
  );
}

export default ParticipantPanel;
