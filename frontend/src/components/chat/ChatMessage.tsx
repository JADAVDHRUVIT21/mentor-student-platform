import {
  Check,
  Clock3,
  Copy,
  AlertCircle,
  RotateCcw,
  X,
} from "lucide-react";

import { toast } from "sonner";

import { cn } from "../../utils/cn";

import {
  getChatDeliveryLabel,
} from "../../types/chat";

import type {
  ChatMessageResponse,
  PendingChatMessage,
} from "../../types/chat";

interface ChatMessageProps {
  message?: ChatMessageResponse;
  pending?: PendingChatMessage;
  currentUserId?: string | null;
  canRetry?: boolean;
  onRetry?: (id: string) => void;
  onDismiss?: (id: string) => void;
}

export function ChatMessage({
  message,
  pending,
  currentUserId,
  canRetry = false,
  onRetry,
  onDismiss,
}: ChatMessageProps) {
  if (!message && !pending) return null;

  const content =
    message?.content ?? pending?.content ?? "";

  const senderId =
    message?.sender_id ?? pending?.senderId;

  const isOwn = senderId === currentUserId;

  const isSystem =
    message?.message_type === "system";

  const isCode =
    (message?.message_type ??
      pending?.messageType) === "code";

  const language =
    message?.programming_language ??
    pending?.programmingLanguage;

  const deliveryStatus =
    pending?.deliveryStatus ?? "sent";

  const isFailed =
    deliveryStatus === "failed" ||
    deliveryStatus === "unconfirmed";

  const createdAt =
    message?.created_at ?? pending?.createdAt;

  const time = createdAt
    ? new Date(createdAt).toLocaleTimeString(
        [],
        {
          hour: "2-digit",
          minute: "2-digit",
        },
      )
    : "";

  const senderName = isOwn
    ? "You"
    : message?.sender_name ?? "Participant";

  async function copyContent() {
    try {
      await navigator.clipboard.writeText(content);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Unable to copy content");
    }
  }

  if (isSystem) {
    return (
      <div className="flex justify-center py-2">
        <div className="max-w-[90%] rounded-xl bg-surface-secondary px-3 py-2 text-center">
          <p className="break-words text-xs text-muted-foreground">
            {content}
          </p>

          <span className="mt-1 block text-[10px] text-muted-foreground">
            {time}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex min-w-0 items-end gap-2",
        isOwn ? "justify-end" : "justify-start",
      )}
    >
      {!isOwn && (
        <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-primary">
          {senderName.charAt(0).toUpperCase()}
        </div>
      )}

      <div
        className={cn(
          "flex min-w-0 max-w-[85%] flex-col gap-1",
          isOwn ? "items-end" : "items-start",
        )}
      >
        <span className="px-1 text-[11px] font-medium text-muted-foreground">
          {senderName}
        </span>

        <div
          className={cn(
            "min-w-0 max-w-full overflow-hidden",
            "rounded-2xl px-3 py-2.5",
            isOwn
              ? "rounded-br-md bg-primary text-primary-foreground"
              : "rounded-bl-md bg-surface-secondary text-foreground",
            isFailed && "opacity-75",
          )}
        >
          {isCode ? (
            <div className="min-w-0 overflow-hidden rounded-lg bg-black/20">
              <div className="flex items-center justify-between gap-3 border-b border-current/10 px-3 py-2">
                <span className="text-xs font-medium">
                  {language === "python"
                    ? "Python"
                    : "JavaScript"}
                </span>

                <button
                  type="button"
                  onClick={() => void copyContent()}
                  className="rounded-md p-1.5 transition hover:bg-black/10"
                  aria-label="Copy code"
                  title="Copy code"
                >
                  <Copy className="size-3.5" />
                </button>
              </div>

              <pre className="max-w-full overflow-x-auto p-3 text-xs leading-relaxed">
                <code>{content}</code>
              </pre>
            </div>
          ) : (
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed [overflow-wrap:anywhere]">
              {content}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 px-1 text-[10px] text-muted-foreground">
          <span>{time}</span>

          {isOwn && (
            <>
              {deliveryStatus === "sending" && (
                <Clock3
                  className="size-3"
                  aria-label="Sending"
                />
              )}

              {deliveryStatus === "sent" && (
                <Check
                  className="size-3.5 text-primary"
                  aria-label="Saved by server"
                />
              )}

              {isFailed && (
                <AlertCircle className="size-3 text-danger" />
              )}
            </>
          )}

          {pending && (
            <span>
              {getChatDeliveryLabel(deliveryStatus)}
            </span>
          )}
        </div>

        {pending && isFailed && (
          <div className="flex flex-col items-end gap-1">
            {pending.error && (
              <p className="text-right text-xs text-danger">
                {pending.error}
              </p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canRetry}
                onClick={() =>
                  onRetry?.(pending.clientMessageId)
                }
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-primary hover:bg-primary-soft disabled:opacity-40"
              >
                <RotateCcw className="size-3" />
                Retry
              </button>

              <button
                type="button"
                onClick={() =>
                  onDismiss?.(pending.clientMessageId)
                }
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted-foreground hover:bg-surface-hover"
              >
                <X className="size-3" />
                Dismiss
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default ChatMessage;