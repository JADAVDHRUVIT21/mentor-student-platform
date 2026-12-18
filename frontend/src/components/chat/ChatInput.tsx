import {
  useEffect,
  useRef,
  useState,
} from "react";

import type {
  FormEvent,
  KeyboardEvent,
} from "react";

import {
  Code2,
  Send,
  MessageSquare,
  LockKeyhole,
} from "lucide-react";

import { cn } from "../../utils/cn";

import {
  CHAT_VALIDATION,
  isChatProgrammingLanguage,
} from "../../types/chat";

import type {
  ChatClientMessageType,
  ChatProgrammingLanguage,
} from "../../types/chat";

import type {
  SessionChatData,
} from "../../hooks/useSessionChat";

interface ChatInputProps {
  chat: SessionChatData;
}

export function ChatInput({
  chat,
}: ChatInputProps) {
  const [content, setContent] = useState("");

  const [messageType, setMessageType] =
    useState<ChatClientMessageType>("text");

  const [language, setLanguage] =
    useState<ChatProgrammingLanguage>("python");

  const textareaRef =
    useRef<HTMLTextAreaElement | null>(null);

  const characterCount =
    Array.from(content).length;

  const isTooLong =
    characterCount >
    CHAT_VALIDATION.CONTENT_MAX_LENGTH;

  const canSubmit =
    chat.canSend &&
    Boolean(content.trim()) &&
    !isTooLong &&
    (
      messageType === "text" ||
      chat.canSendCode
    );

  useEffect(() => {
    const textarea = textareaRef.current;

    if (!textarea) return;

    textarea.style.height = "auto";

    textarea.style.height =
      `${Math.min(textarea.scrollHeight, 144)}px`;
  }, [content, messageType]);

  function submitMessage() {
    if (!canSubmit) return;

    const sent = chat.sendMessage({
      content,
      messageType,
      programmingLanguage:
        messageType === "code"
          ? language
          : null,
    });

    if (sent) {
      setContent("");
      chat.stopTyping();
      textareaRef.current?.focus();
    }
  }

  function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    submitMessage();
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLTextAreaElement>,
  ) {
    if (event.nativeEvent.isComposing) {
      return;
    }

    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      (
        messageType === "text" ||
        event.ctrlKey ||
        event.metaKey
      )
    ) {
      event.preventDefault();

      submitMessage();
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="shrink-0 border-t border-border bg-surface p-3"
    >
      {!chat.canSend && (
        <div className="mb-3 flex items-center gap-2 rounded-xl bg-surface-secondary px-3 py-2 text-xs text-muted-foreground">
          <LockKeyhole className="size-3.5 shrink-0" />

          <span>
            {chat.isTerminal
              ? "This session has ended."
              : !chat.isConnected
                ? "Connect to the session to send messages."
                : "Chat becomes available when the session is active."}
          </span>
        </div>
      )}

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg bg-surface-secondary p-1">
          <button
            type="button"
            aria-pressed={messageType === "text"}
            onClick={() => setMessageType("text")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition",
              messageType === "text"
                ? "bg-surface text-primary shadow-sm"
                : "text-muted-foreground",
            )}
          >
            <MessageSquare className="size-3.5" />
            Text
          </button>

          <button
            type="button"
            disabled={!chat.canSendCode}
            aria-pressed={messageType === "code"}
            onClick={() => setMessageType("code")}
            className={cn(
              "flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-40",
              messageType === "code"
                ? "bg-surface text-primary shadow-sm"
                : "text-muted-foreground",
            )}
          >
            <Code2 className="size-3.5" />
            Code
          </button>
        </div>

        {messageType === "code" && (
          <select
            value={language}
            aria-label="Code language"
            disabled={!chat.canSendCode}
            onChange={(event) => {
              if (
                isChatProgrammingLanguage(
                  event.target.value,
                )
              ) {
                setLanguage(event.target.value);
              }
            }}
            className="rounded-lg border border-border bg-surface px-2 py-1.5 text-xs text-foreground outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="python">
              Python
            </option>

            <option value="javascript">
              JavaScript
            </option>
          </select>
        )}
      </div>

      <div
        className={cn(
          "flex items-end gap-2 rounded-2xl border bg-surface-secondary p-2 transition",
          isTooLong
            ? "border-danger"
            : "border-border focus-within:border-primary",
        )}
      >
        <textarea
          ref={textareaRef}
          value={content}
          rows={1}
          disabled={!chat.canSend}
          aria-label="Chat message"
          placeholder={
            messageType === "code"
              ? "Share your code..."
              : "Type a message..."
          }
          onChange={(event) => {
            const value = event.target.value;

            setContent(value);

            chat.notifyTyping(value);
          }}
          onBlur={chat.stopTyping}
          onKeyDown={handleKeyDown}
          className={cn(
            "min-h-9 min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm text-foreground outline-none",
            "placeholder:text-muted-foreground disabled:opacity-50",
            messageType === "code" && "font-mono",
          )}
        />

        <button
          type="submit"
          disabled={!canSubmit}
          aria-label="Send message"
          title="Send message"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition hover:bg-primary-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Send className="size-4" />
        </button>
      </div>

      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="text-[10px] text-muted-foreground">
          {messageType === "code"
            ? "Ctrl / Cmd + Enter to send"
            : "Enter to send · Shift + Enter for new line"}
        </span>

        <span
          className={cn(
            "shrink-0 text-[10px] tabular-nums",
            isTooLong
              ? "text-danger"
              : "text-muted-foreground",
          )}
        >
          {characterCount.toLocaleString()}/
          {CHAT_VALIDATION.CONTENT_MAX_LENGTH.toLocaleString()}
        </span>
      </div>
    </form>
  );
}

export default ChatInput;