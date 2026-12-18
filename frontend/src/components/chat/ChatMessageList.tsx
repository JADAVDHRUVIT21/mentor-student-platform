import {
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import {
  ArrowDown,
  ChevronUp,
  Loader2,
  MessageCircle,
} from "lucide-react";

import type {
  SessionChatData,
} from "../../hooks/useSessionChat";

import ChatMessage from "./ChatMessage";

interface ChatMessageListProps {
  chat: SessionChatData;
}

export function ChatMessageList({
  chat,
}: ChatMessageListProps) {
  const containerRef =
    useRef<HTMLDivElement | null>(null);

  const nearBottomRef = useRef(true);

  const previousHeightRef = useRef(0);

  const previousFirstIdRef =
    useRef<string | undefined>(undefined);

  const [showScrollButton, setShowScrollButton] =
    useState(false);

  const firstMessageId = chat.messages[0]?.id;

  function scrollToBottom(
    behavior: ScrollBehavior = "smooth",
  ) {
    const container = containerRef.current;

    if (!container) return;

    container.scrollTo({
      top: container.scrollHeight,
      behavior,
    });
  }

  function handleScroll() {
    const container = containerRef.current;

    if (!container) return;

    const distance =
      container.scrollHeight -
      container.scrollTop -
      container.clientHeight;

    const nearBottom = distance < 100;

    nearBottomRef.current = nearBottom;

    setShowScrollButton(!nearBottom);
  }

  useLayoutEffect(() => {
    const container = containerRef.current;

    if (!container) return;

    const previousFirstId =
      previousFirstIdRef.current;

    const olderMessagesAdded =
      previousFirstId !== undefined &&
      firstMessageId !== undefined &&
      previousFirstId !== firstMessageId &&
      chat.messages.some(
        (message) => message.id === previousFirstId,
      );

    if (olderMessagesAdded) {
      container.scrollTop +=
        container.scrollHeight -
        previousHeightRef.current;
    } else if (nearBottomRef.current) {
      container.scrollTop = container.scrollHeight;
    }

    previousHeightRef.current =
      container.scrollHeight;

    previousFirstIdRef.current = firstMessageId;
  }, [
    chat.messages,
    chat.pendingMessages,
    firstMessageId,
    chat.isLoadingOlder,
    chat.isLoading,
  ]);

  if (chat.isLoading && chat.isEmpty) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="size-6 animate-spin text-primary" />

          <p className="text-sm text-muted-foreground">
            Loading conversation...
          </p>
        </div>
      </div>
    );
  }

  if (!chat.canViewHistory && chat.isEmpty) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center p-6 text-center">
        <p className="text-sm text-muted-foreground">
          Chat history is currently unavailable.
        </p>
      </div>
    );
  }

  if (chat.isEmpty) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center p-6 text-center">
        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary-soft">
          <MessageCircle className="size-7 text-primary" />
        </div>

        <h3 className="text-sm font-semibold">
          Start a conversation
        </h3>

        <p className="mt-2 max-w-52 text-xs leading-relaxed text-muted-foreground">
          Send a message or share a code snippet
          during your mentorship session.
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        role="log"
        aria-label="Session messages"
        aria-live="polite"
        className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 py-4"
      >
        {chat.hasMore && (
          <div className="flex justify-center pb-2">
            <button
              type="button"
              disabled={chat.isLoadingOlder}
              onClick={() =>
                void chat.loadOlderMessages()
              }
              className="flex items-center gap-2 rounded-full bg-surface-secondary px-3 py-2 text-xs font-medium text-muted-foreground transition hover:bg-surface-hover disabled:opacity-50"
            >
              {chat.isLoadingOlder ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <ChevronUp className="size-3.5" />
              )}

              {chat.isLoadingOlder
                ? "Loading..."
                : "Load older messages"}
            </button>
          </div>
        )}

        {chat.messages.map((message) => (
          <ChatMessage
            key={message.id}
            message={message}
            currentUserId={chat.userId}
          />
        ))}

        {chat.pendingMessages.map((pending) => (
          <ChatMessage
            key={pending.clientMessageId}
            pending={pending}
            currentUserId={chat.userId}
            canRetry={chat.canSend}
            onRetry={chat.retryMessage}
            onDismiss={chat.dismissMessage}
          />
        ))}
      </div>

      {showScrollButton && (
        <button
          type="button"
          onClick={() => scrollToBottom()}
          aria-label="Scroll to latest messages"
          title="Latest messages"
          className="absolute bottom-3 right-4 flex size-9 items-center justify-center rounded-full border border-border bg-surface text-primary shadow-lg transition hover:bg-primary-soft"
        >
          <ArrowDown className="size-4" />
        </button>
      )}
    </div>
  );
}

export default ChatMessageList;