import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  getChatHistory,
  getChatStatus,
  synchronizeChatMessages,
} from "../api/chat";

import {
  CHAT_VALIDATION,
  isChatMessageType,
  isChatParticipantRole,
  isChatProgrammingLanguage,
  isValidChatSequence,
  mergeChatMessages,
} from "../types/chat";

import type {
  ChatDraft,
  ChatMessageResponse,
  ChatStatusResponse,
  ChatTypingParticipant,
  PendingChatMessage,
} from "../types/chat";

import type {
  SessionWorkspaceData,
} from "./useSessionWorkspace";

import {
  getAuthGeneration,
  isLogoutInProgress,
} from "../stores/authStore";

import {
  normalizeApiError,
} from "../utils/apiError";

/* ==========================================
   Chat Configuration
========================================== */

export const SESSION_CHAT_CONFIG = Object.freeze({
  HISTORY_LIMIT: 50,
  SYNC_LIMIT: 100,
  SYNC_INTERVAL_MS: 10_000,
  ACK_TIMEOUT_MS: 25_000,
  TYPING_IDLE_MS: 2_000,
  TYPING_REFRESH_MS: 2_000,
  TYPING_CLEANUP_MS: 1_000,
});

/* ==========================================
   Message Validation
========================================== */

function parseMessage(
  payload: Record<string, unknown>,
  sessionId: string,
): ChatMessageResponse | null {
  if (
    payload.session_id !== sessionId ||
    typeof payload.id !== "string" ||
    typeof payload.content !== "string" ||
    typeof payload.created_at !== "string" ||
    !Number.isFinite(Date.parse(payload.created_at)) ||
    !isValidChatSequence(payload.sequence) ||
    !isChatMessageType(payload.message_type) ||
    (
      payload.source !== "client" &&
      payload.source !== "server"
    )
  ) {
    return null;
  }

  return payload as unknown as ChatMessageResponse;
}

/* ==========================================
   Draft Validation
========================================== */

export function validateChatDraft(
  draft: ChatDraft,
): string | null {
  if (!draft.content.trim()) {
    return "Please enter a message.";
  }

  if (
    Array.from(draft.content).length >
    CHAT_VALIDATION.CONTENT_MAX_LENGTH
  ) {
    return "Message is too long.";
  }

  if (draft.content.includes("\0")) {
    return "Message contains invalid characters.";
  }

  if (
    draft.messageType !== "text" &&
    draft.messageType !== "code"
  ) {
    return "Invalid message type.";
  }

  if (
    draft.messageType === "code" &&
    !isChatProgrammingLanguage(
      draft.programmingLanguage,
    )
  ) {
    return "Please select a programming language.";
  }

  return null;
}

/* ==========================================
   Session Chat Hook
========================================== */

export function useSessionChat(
  workspace: SessionWorkspaceData,
) {
  const {
    sessionId,
    userId,
    socket,
    isConnected,
    isJoined,
    isTerminal,
    canChat,
  } = workspace;

  const isEnabled = Boolean(
    sessionId &&
    userId &&
    workspace.isEnabled,
  );

  /* ========================================
     Local State
  ======================================== */

  const [messages, setMessages] = useState<
    ChatMessageResponse[]
  >([]);

  const [pendingMessages, setPendingMessages] =
    useState<PendingChatMessage[]>([]);

  const [typingParticipants, setTypingParticipants] =
    useState<ChatTypingParticipant[]>([]);

  const [status, setStatus] =
    useState<ChatStatusResponse | null>(null);

  const [isLoading, setIsLoading] =
    useState(true);

  const [isLoadingOlder, setIsLoadingOlder] =
    useState(false);

  const [isSynchronizing, setIsSynchronizing] =
    useState(false);

  const [hasMore, setHasMore] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  /* ========================================
     References
  ======================================== */

  const messagesRef =
    useRef<ChatMessageResponse[]>([]);

  const pendingRef =
    useRef<PendingChatMessage[]>([]);

  const cursorRef = useRef(0);

  const initializedRef = useRef(false);

  const lifecycleRef = useRef(0);

  const syncLockRef = useRef(false);

  const historyLockRef = useRef(false);

  const typingActiveRef = useRef(false);

  const lastTypingRef = useRef(0);

  const typingTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(
      null,
    );

  const ackTimersRef = useRef(
    new Map<
      string,
      ReturnType<typeof setTimeout>
    >(),
  );

  /* ========================================
     Permissions
  ======================================== */

  const canSend = Boolean(
    isEnabled &&
    isJoined &&
    isConnected &&
    !isTerminal &&
    canChat &&
    status?.enabled &&
    status.can_send_messages,
  );

  const canSendCode = Boolean(
    canSend && status?.can_send_code,
  );

  const canViewHistory = Boolean(
    status?.can_view_history,
  );

  const typingEnabled = Boolean(
    canSend && status?.typing_enabled,
  );

  /* ========================================
     Lifecycle Guard
  ======================================== */

  const isCurrent = useCallback(
    (
      lifecycle: number,
      generation: number,
    ): boolean => {
      return (
        lifecycleRef.current === lifecycle &&
        getAuthGeneration() === generation &&
        !isLogoutInProgress()
      );
    },
    [],
  );

  /* ========================================
     Pending Message Updates
  ======================================== */

  const updatePending = useCallback(
    (
      updater: (
        previous: PendingChatMessage[],
      ) => PendingChatMessage[],
    ) => {
      const next = updater(pendingRef.current);

      pendingRef.current = next;

      setPendingMessages(next);
    },
    [],
  );

  const clearAckTimer = useCallback(
    (clientMessageId: string) => {
      const timer =
        ackTimersRef.current.get(clientMessageId);

      if (timer !== undefined) {
        clearTimeout(timer);
      }

      ackTimersRef.current.delete(
        clientMessageId,
      );
    },
    [],
  );

  /* ========================================
     Merge Persistent Messages
  ======================================== */

  const mergeMessages = useCallback(
    (incoming: ChatMessageResponse[]) => {
      if (!sessionId) return;

      const valid = incoming.filter(
        (message) =>
          message.session_id === sessionId &&
          isValidChatSequence(message.sequence),
      );

      const merged = mergeChatMessages(
        messagesRef.current,
        valid,
      );

      messagesRef.current = merged;

      setMessages(merged);

      const confirmedIds = new Set(
        valid
          .filter(
            (message) =>
              message.sender_id === userId &&
              message.client_message_id,
          )
          .map(
            (message) =>
              message.client_message_id,
          ),
      );

      for (const id of confirmedIds) {
        if (id) clearAckTimer(id);
      }

      updatePending((previous) =>
        previous.filter(
          (message) =>
            !confirmedIds.has(
              message.clientMessageId,
            ),
        ),
      );

      // Advance only through contiguous sequences.
      if (initializedRef.current) {
        for (const message of merged) {
          if (
            message.sequence ===
            cursorRef.current + 1
          ) {
            cursorRef.current =
              message.sequence;
          }
        }
      }
    },
    [
      sessionId,
      userId,
      clearAckTimer,
      updatePending,
    ],
  );

  /* ========================================
     Reset Session State
  ======================================== */

  useEffect(() => {
    lifecycleRef.current += 1;

    initializedRef.current = false;

    cursorRef.current = 0;

    syncLockRef.current = false;

    historyLockRef.current = false;

    messagesRef.current = [];

    pendingRef.current = [];

    setMessages([]);
    setPendingMessages([]);
    setTypingParticipants([]);
    setStatus(null);
    setError(null);
    setHasMore(false);
    setIsLoading(isEnabled);
    setIsLoadingOlder(false);
    setIsSynchronizing(false);

    return () => {
      lifecycleRef.current += 1;

      for (
        const timer of
        ackTimersRef.current.values()
      ) {
        clearTimeout(timer);
      }

      ackTimersRef.current.clear();

      if (typingTimerRef.current !== null) {
        clearTimeout(typingTimerRef.current);
      }

      typingTimerRef.current = null;

      typingActiveRef.current = false;

      lastTypingRef.current = 0;
    };
  }, [sessionId, userId, isEnabled]);

  /* ========================================
     Initial Chat History
  ======================================== */

  const refreshChat = useCallback(async () => {
    if (!isEnabled || !sessionId) return;

    if (historyLockRef.current) return;

    historyLockRef.current = true;

    const lifecycle = lifecycleRef.current;

    const generation = getAuthGeneration();

    setIsLoading(true);
    setError(null);

    try {
      const chatStatus =
        await getChatStatus(sessionId);

      if (!isCurrent(lifecycle, generation)) {
        return;
      }

      if (chatStatus.session_id !== sessionId) {
        throw new Error(
          "Invalid chat status response.",
        );
      }

      setStatus(chatStatus);

      if (!chatStatus.can_view_history) {
        return;
      }

      const history = await getChatHistory(
        sessionId,
        {
          limit: SESSION_CHAT_CONFIG.HISTORY_LIMIT,
        },
      );

      if (!isCurrent(lifecycle, generation)) {
        return;
      }

      if (history.session_id !== sessionId) {
        throw new Error(
          "Invalid chat history response.",
        );
      }

      if (!initializedRef.current) {
        const firstSequence = Math.min(
          ...history.messages.map(
            (message) => message.sequence,
          ),
        );

        cursorRef.current =
          Number.isFinite(firstSequence)
            ? firstSequence - 1
            : 0;

        initializedRef.current = true;
      }

      mergeMessages(history.messages);

      setHasMore(history.has_more);
    } catch (err) {
      if (isCurrent(lifecycle, generation)) {
        setError(normalizeApiError(err).message);
      }
    } finally {
      if (isCurrent(lifecycle, generation)) {
        historyLockRef.current = false;

        setIsLoading(false);
      }
    }
  }, [
    isEnabled,
    sessionId,
    isCurrent,
    mergeMessages,
  ]);

  useEffect(() => {
    void refreshChat();
  }, [
    refreshChat,
    isConnected,
    canChat,
    isTerminal,
  ]);

  /* ========================================
     Synchronize Missed Messages
  ======================================== */

  const synchronizeMessages =
    useCallback(async () => {
      if (
        !sessionId ||
        !isEnabled ||
        !canViewHistory ||
        !initializedRef.current ||
        syncLockRef.current
      ) {
        return;
      }

      syncLockRef.current = true;

      const lifecycle = lifecycleRef.current;

      const generation = getAuthGeneration();

      setIsSynchronizing(true);

      try {
        let hasNext = true;

        while (hasNext) {
          const previousCursor =
            cursorRef.current;

          const response =
            await synchronizeChatMessages(
              sessionId,
              {
                last_received_sequence:
                  previousCursor,

                limit:
                  SESSION_CHAT_CONFIG.SYNC_LIMIT,
              },
            );

          if (
            !isCurrent(lifecycle, generation)
          ) {
            return;
          }

          if (
            response.session_id !== sessionId
          ) {
            throw new Error(
              "Invalid chat sync response.",
            );
          }

          mergeMessages(response.messages);

          hasNext = response.has_more;

          if (
            cursorRef.current <= previousCursor
          ) {
            break;
          }
        }
      } catch (err) {
        if (
          isCurrent(lifecycle, generation)
        ) {
          setError(
            normalizeApiError(err).message,
          );
        }
      } finally {
        if (
          isCurrent(lifecycle, generation)
        ) {
          syncLockRef.current = false;

          setIsSynchronizing(false);
        }
      }
    }, [
      sessionId,
      isEnabled,
      canViewHistory,
      isCurrent,
      mergeMessages,
    ]);

  useEffect(() => {
    if (!isConnected || !canViewHistory) {
      return;
    }

    void synchronizeMessages();

    const interval = setInterval(() => {
      void synchronizeMessages();
    }, SESSION_CHAT_CONFIG.SYNC_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [
    isConnected,
    canViewHistory,
    synchronizeMessages,
  ]);

  /* ========================================
     Load Older Messages
  ======================================== */

  const loadOlderMessages =
    useCallback(async () => {
      if (
        !sessionId ||
        !canViewHistory ||
        !hasMore ||
        historyLockRef.current
      ) {
        return;
      }

      const oldest =
        messagesRef.current[0]?.sequence;

      if (!oldest) return;

      historyLockRef.current = true;

      const lifecycle = lifecycleRef.current;

      const generation = getAuthGeneration();

      setIsLoadingOlder(true);

      try {
        const response = await getChatHistory(
          sessionId,
          {
            limit:
              SESSION_CHAT_CONFIG.HISTORY_LIMIT,

            before_sequence: oldest,
          },
        );

        if (
          !isCurrent(lifecycle, generation)
        ) {
          return;
        }

        if (
          response.session_id !== sessionId
        ) {
          throw new Error(
            "Invalid chat history response.",
          );
        }

        mergeMessages(response.messages);

        setHasMore(response.has_more);
      } catch (err) {
        if (
          isCurrent(lifecycle, generation)
        ) {
          setError(
            normalizeApiError(err).message,
          );
        }
      } finally {
        if (
          isCurrent(lifecycle, generation)
        ) {
          historyLockRef.current = false;

          setIsLoadingOlder(false);
        }
      }
    }, [
      sessionId,
      canViewHistory,
      hasMore,
      isCurrent,
      mergeMessages,
    ]);

  /* ========================================
     Incoming Typing Events
  ======================================== */

  const parseTypingParticipant =
    useCallback(
      (
        payload: Record<string, unknown>,
      ): ChatTypingParticipant | null => {
        if (
          payload.session_id !== sessionId ||
          typeof payload.user_id !== "string" ||
          payload.user_id === userId ||
          typeof payload.full_name !== "string" ||
          !isChatParticipantRole(payload.role) ||
          payload.is_typing !== true ||
          typeof payload.expires_at !== "string"
        ) {
          return null;
        }

        const expiresAt = Date.parse(
          payload.expires_at,
        );

        if (!Number.isFinite(expiresAt)) {
          return null;
        }

        return {
          userId: payload.user_id,
          fullName: payload.full_name,
          role: payload.role,
          expiresAt,
        };
      },
      [sessionId, userId],
    );

  /* ========================================
     WebSocket Event Subscription
  ======================================== */

  useEffect(() => {
    if (!socket || !sessionId || !isEnabled) {
      return;
    }

    const lifecycle = lifecycleRef.current;

    const generation = getAuthGeneration();

    return socket.subscribe((event) => {
      if (
        !isCurrent(lifecycle, generation) ||
        event.session_id !== sessionId
      ) {
        return;
      }

      const payload = event.payload;

      switch (event.type) {
        case "chat.message_received":
        case "chat.system_message": {
          const message = parseMessage(
            payload,
            sessionId,
          );

          if (message) {
            mergeMessages([message]);

            if (
              message.sequence >
              cursorRef.current + 1
            ) {
              void synchronizeMessages();
            }
          }

          break;
        }

        case "chat.message_ack": {
          const clientId =
            payload.client_message_id;

          if (
            typeof clientId !== "string" ||
            payload.session_id !== sessionId ||
            payload.persisted !== true
          ) {
            break;
          }

          clearAckTimer(clientId);

          updatePending((previous) =>
            previous.map((message) =>
              message.clientMessageId === clientId
                ? {
                    ...message,
                    deliveryStatus: "sent",
                    error: null,
                  }
                : message,
            ),
          );

          void synchronizeMessages();

          break;
        }

        case "chat.error": {
          const clientId =
            payload.client_message_id;

          const message =
            typeof payload.message === "string"
              ? payload.message
              : "Unable to process chat event.";

          const affected = pendingRef.current.find(
            (item) =>
              item.clientMessageId === clientId ||
              (
                event.request_id !== null &&
                item.requestId === event.request_id
              ),
          );

          if (affected) {
            clearAckTimer(
              affected.clientMessageId,
            );

            updatePending((previous) =>
              previous.map((item) =>
                item.clientMessageId ===
                affected.clientMessageId
                  ? {
                      ...item,
                      deliveryStatus: "failed",
                      error: message,
                    }
                  : item,
              ),
            );
          }

          setError(message);

          break;
        }

        case "chat.typing_start": {
          const participant =
            parseTypingParticipant(payload);

          if (!participant) break;

          setTypingParticipants((previous) => [
            ...previous.filter(
              (item) =>
                item.userId !==
                participant.userId,
            ),
            participant,
          ]);

          break;
        }

        case "chat.typing_stop": {
          setTypingParticipants((previous) =>
            previous.filter(
              (item) =>
                item.userId !== payload.user_id,
            ),
          );

          break;
        }

        case "chat.typing_state": {
          if (
            !Array.isArray(payload.participants)
          ) {
            break;
          }

          const participants =
            payload.participants
              .filter(
                (
                  item,
                ): item is Record<string, unknown> =>
                  typeof item === "object" &&
                  item !== null,
              )
              .map(parseTypingParticipant)
              .filter(
                (
                  item,
                ): item is ChatTypingParticipant =>
                  item !== null,
              );

          setTypingParticipants(participants);

          break;
        }

        default:
          break;
      }
    });
  }, [
    socket,
    sessionId,
    isEnabled,
    isCurrent,
    mergeMessages,
    synchronizeMessages,
    clearAckTimer,
    updatePending,
    parseTypingParticipant,
  ]);

  /* ========================================
     Disconnect Handling
  ======================================== */

  useEffect(() => {
    if (isConnected) return;

    setTypingParticipants([]);

    typingActiveRef.current = false;

    for (
      const timer of
      ackTimersRef.current.values()
    ) {
      clearTimeout(timer);
    }

    ackTimersRef.current.clear();

    updatePending((previous) =>
      previous.map((message) =>
        message.deliveryStatus === "sending"
          ? {
              ...message,
              deliveryStatus: "unconfirmed",
              error: "Connection interrupted.",
            }
          : message,
      ),
    );
  }, [isConnected, updatePending]);

  /* ========================================
     Typing Expiration
  ======================================== */

  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();

      setTypingParticipants((previous) => {
        const active = previous.filter(
          (item) => item.expiresAt > now,
        );

        return active.length === previous.length
          ? previous
          : active;
      });
    }, SESSION_CHAT_CONFIG.TYPING_CLEANUP_MS);

    return () => clearInterval(interval);
  }, []);

  /* ========================================
     Stop Typing
  ======================================== */

  const stopTyping = useCallback(() => {
    if (typingTimerRef.current !== null) {
      clearTimeout(typingTimerRef.current);

      typingTimerRef.current = null;
    }

    if (!typingActiveRef.current) return;

    typingActiveRef.current = false;

    lastTypingRef.current = 0;

    if (!socket?.isConnected()) return;

    try {
      socket.send("chat.typing_stop", {
        is_typing: false,
      });
    } catch {
      // Server-side expiration clears stale state.
    }
  }, [socket]);

  /* ========================================
     Notify Typing
  ======================================== */

  const notifyTyping = useCallback(
    (content: string) => {
      if (
        !typingEnabled ||
        !socket?.isConnected() ||
        !content.trim()
      ) {
        stopTyping();

        return;
      }

      const now = Date.now();

      if (
        !typingActiveRef.current ||
        now - lastTypingRef.current >=
          SESSION_CHAT_CONFIG.TYPING_REFRESH_MS
      ) {
        try {
          socket.send("chat.typing_start", {
            is_typing: true,
          });

          typingActiveRef.current = true;

          lastTypingRef.current = now;
        } catch {
          return;
        }
      }

      if (typingTimerRef.current !== null) {
        clearTimeout(typingTimerRef.current);
      }

      typingTimerRef.current = setTimeout(
        stopTyping,
        SESSION_CHAT_CONFIG.TYPING_IDLE_MS,
      );
    },
    [
      typingEnabled,
      socket,
      stopTyping,
    ],
  );

  useEffect(() => {
    if (!typingEnabled) stopTyping();

    return stopTyping;
  }, [typingEnabled, stopTyping]);

  /* ========================================
     Send Persistent Message
  ======================================== */

  const transmitMessage = useCallback(
    (message: PendingChatMessage): boolean => {
      if (
        !canSend ||
        !socket?.isConnected() ||
        isLogoutInProgress() ||
        message.sessionId !== sessionId ||
        message.senderId !== userId
      ) {
        setError("Chat is currently unavailable.");

        return false;
      }

      if (
        message.messageType === "code" &&
        !canSendCode
      ) {
        setError(
          "Code messages are currently unavailable.",
        );

        return false;
      }

      const requestId = crypto.randomUUID();

      const clientId = message.clientMessageId;

      clearAckTimer(clientId);

      const outgoing: PendingChatMessage = {
        ...message,
        requestId,
        deliveryStatus: "sending",
        error: null,
      };

      updatePending((previous) => [
        ...previous.filter(
          (item) =>
            item.clientMessageId !== clientId,
        ),
        outgoing,
      ]);

      try {
        socket.send(
          "chat.message_send",
          {
            client_message_id: clientId,
            message_type: message.messageType,
            content: message.content,
            programming_language:
              message.programmingLanguage,
          },
          requestId,
        );

        const lifecycle = lifecycleRef.current;

        const generation = getAuthGeneration();

        const timer = setTimeout(() => {
          ackTimersRef.current.delete(clientId);

          if (
            !isCurrent(lifecycle, generation)
          ) {
            return;
          }

          updatePending((previous) =>
            previous.map((item) =>
              item.clientMessageId === clientId &&
              item.requestId === requestId &&
              item.deliveryStatus === "sending"
                ? {
                    ...item,
                    deliveryStatus: "unconfirmed",
                    error:
                      "Delivery confirmation timed out.",
                  }
                : item,
            ),
          );

          void synchronizeMessages();
        }, SESSION_CHAT_CONFIG.ACK_TIMEOUT_MS);

        ackTimersRef.current.set(clientId, timer);

        stopTyping();

        return true;
      } catch (err) {
        updatePending((previous) =>
          previous.map((item) =>
            item.clientMessageId === clientId
              ? {
                  ...item,
                  deliveryStatus: "failed",
                  error:
                    normalizeApiError(err).message,
                }
              : item,
          ),
        );

        return false;
      }
    },
    [
      canSend,
      canSendCode,
      socket,
      sessionId,
      userId,
      clearAckTimer,
      updatePending,
      isCurrent,
      synchronizeMessages,
      stopTyping,
    ],
  );

  /* ========================================
     Send New Message
  ======================================== */

  const sendMessage = useCallback(
    (draft: ChatDraft): boolean => {
      setError(null);

      const validationError =
        validateChatDraft(draft);

      if (validationError) {
        setError(validationError);

        return false;
      }

      if (!sessionId || !userId) {
        return false;
      }

      const message: PendingChatMessage = {
        clientMessageId: crypto.randomUUID(),

        requestId: null,

        sessionId,

        senderId: userId,

        content:
          draft.messageType === "code"
            ? draft.content
            : draft.content.trim(),

        messageType: draft.messageType,

        programmingLanguage:
          draft.messageType === "code"
            ? draft.programmingLanguage ?? null
            : null,

        createdAt: new Date().toISOString(),

        deliveryStatus: "sending",

        error: null,
      };

      return transmitMessage(message);
    },
    [
      sessionId,
      userId,
      transmitMessage,
    ],
  );

  /* ========================================
     Retry Failed Message

     Preserve client_message_id so the backend
     can deduplicate retried messages.
  ======================================== */

  const retryMessage = useCallback(
    (clientMessageId: string): boolean => {
      const message = pendingRef.current.find(
        (item) =>
          item.clientMessageId === clientMessageId,
      );

      if (
        !message ||
        (
          message.deliveryStatus !== "failed" &&
          message.deliveryStatus !== "unconfirmed"
        )
      ) {
        return false;
      }

      setError(null);

      return transmitMessage(message);
    },
    [transmitMessage],
  );

  /* ========================================
     Dismiss Local Failed Message
  ======================================== */

  const dismissMessage = useCallback(
    (clientMessageId: string) => {
      updatePending((previous) =>
        previous.filter(
          (item) =>
            item.clientMessageId !==
              clientMessageId ||
            (
              item.deliveryStatus !== "failed" &&
              item.deliveryStatus !== "unconfirmed"
            ),
        ),
      );
    },
    [updatePending],
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  /* ========================================
     Public Hook Interface
  ======================================== */

  return {
    sessionId,
    userId,

    isEnabled,
    isConnected,
    isTerminal,

    status,

    messages,
    pendingMessages,
    typingParticipants,

    canSend,
    canSendCode,
    canViewHistory,
    typingEnabled,

    isLoading,
    isLoadingOlder,
    isSynchronizing,

    hasMore,
    error,

    totalLoadedMessages: messages.length,

    isEmpty:
      messages.length === 0 &&
      pendingMessages.length === 0,

    sendMessage,
    retryMessage,
    dismissMessage,

    notifyTyping,
    stopTyping,

    loadOlderMessages,
    synchronizeMessages,
    refreshChat,
    clearError,
  };
}

/* ==========================================
   Public Types
========================================== */

export type SessionChatData =
  ReturnType<typeof useSessionChat>;

export default useSessionChat;