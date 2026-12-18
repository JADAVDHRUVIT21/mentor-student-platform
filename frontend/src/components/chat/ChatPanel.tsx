import {
  MessageSquare,
  RefreshCw,
  AlertCircle,
  X,
} from "lucide-react";

import { cn } from "../../utils/cn";

import {
  useSessionChat,
} from "../../hooks/useSessionChat";

import type {
  SessionWorkspaceData,
} from "../../hooks/useSessionWorkspace";

import ChatMessageList from "./ChatMessageList";

import ChatInput from "./ChatInput";

import TypingIndicator from "./TypingIndicator";

interface ChatPanelProps {
  workspace: SessionWorkspaceData;
  className?: string;
}

export function ChatPanel({
  workspace,
  className,
}: ChatPanelProps) {
  const chat = useSessionChat(workspace);

  const isRefreshing =
    chat.isLoading ||
    chat.isSynchronizing;

  const connectionLabel =
    chat.isTerminal
      ? "Session ended"
      : chat.isConnected
        ? chat.canSend
          ? "Connected"
          : "Waiting"
        : "Disconnected";

  return (
    <section
      aria-label="Session chat"
      className={cn(
        "flex h-[520px] min-h-0 min-w-0 flex-col",
        "overflow-hidden rounded-panel",
        "border border-border bg-surface",
        "shadow-soft",
        className,
      )}
    >
      {/* Chat Header */}

      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft">
            <MessageSquare className="size-5 text-primary" />
          </div>

          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-foreground">
              Session Chat
            </h2>

            <div className="mt-1 flex items-center gap-1.5">
              <span
                className={cn(
                  "size-1.5 shrink-0 rounded-full",
                  chat.canSend
                    ? "bg-success"
                    : chat.isConnected &&
                        !chat.isTerminal
                      ? "bg-warning"
                      : "bg-muted-foreground",
                )}
              />

              <span className="truncate text-xs text-muted-foreground">
                {connectionLabel}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={
            isRefreshing ||
            !chat.isEnabled
          }
          onClick={() => void chat.refreshChat()}
          aria-label="Refresh chat"
          title="Refresh chat"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-surface-hover hover:text-foreground disabled:opacity-40"
        >
          <RefreshCw
            className={cn(
              "size-4",
              isRefreshing && "animate-spin",
            )}
          />
        </button>
      </header>

      {/* Error Banner */}

      {chat.error && (
        <div
          role="alert"
          className="mx-3 mt-3 flex shrink-0 items-start gap-2 rounded-xl bg-danger-soft p-3"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" />

          <p className="min-w-0 flex-1 break-words text-xs leading-relaxed text-danger">
            {chat.error}
          </p>

          <button
            type="button"
            onClick={chat.clearError}
            aria-label="Dismiss chat error"
            className="shrink-0 rounded-md p-1 text-danger hover:bg-danger/10"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {/* Synchronization Status */}

      {chat.isSynchronizing && (
        <div className="flex shrink-0 items-center justify-center gap-2 border-b border-border bg-surface-secondary px-3 py-2">
          <RefreshCw className="size-3 animate-spin text-primary" />

          <span className="text-[11px] text-muted-foreground">
            Synchronizing messages...
          </span>
        </div>
      )}

      {/* Persistent and Pending Messages */}

      <ChatMessageList chat={chat} />

      {/* Live Typing Indicator */}

      <TypingIndicator
        participants={chat.typingParticipants}
      />

      {/* Message Composer */}

      <ChatInput chat={chat} />
    </section>
  );
}

export default ChatPanel;