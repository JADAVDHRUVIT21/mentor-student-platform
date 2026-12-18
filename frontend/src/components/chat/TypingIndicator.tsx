import type {
  ChatTypingParticipant,
} from "../../types/chat";

interface TypingIndicatorProps {
  participants: ChatTypingParticipant[];
}

export function TypingIndicator({
  participants,
}: TypingIndicatorProps) {
  if (participants.length === 0) {
    return null;
  }

  const names = participants
    .map((participant) => participant.fullName)
    .join(", ");

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-w-0 items-center gap-2 px-3 py-2"
    >
      <div className="flex shrink-0 items-center gap-1 rounded-full bg-surface-secondary px-3 py-2.5">
        {[0, 1, 2].map((index) => (
          <span
            key={index}
            className="size-1.5 animate-bounce rounded-full bg-muted-foreground motion-reduce:animate-none"
            style={{
              animationDelay: `${index * 150}ms`,
            }}
          />
        ))}
      </div>

      <span className="truncate text-xs text-muted-foreground">
        {names}{" "}
        {participants.length === 1
          ? "is typing..."
          : "are typing..."}
      </span>
    </div>
  );
}

export default TypingIndicator;