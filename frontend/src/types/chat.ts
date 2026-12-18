
/**
 * Mentor Student Platform
 * Real-Time Chat Types
 */

export const CHAT_MESSAGE_TYPE = Object.freeze({
  TEXT: "text",
  CODE: "code",
  SYSTEM: "system",
} as const);

export type ChatMessageType =
  (typeof CHAT_MESSAGE_TYPE)[keyof typeof CHAT_MESSAGE_TYPE];

export type ChatClientMessageType =
  Exclude<ChatMessageType, "system">;

export const CHAT_MESSAGE_SOURCE = Object.freeze({
  CLIENT: "client",
  SERVER: "server",
} as const);

export type ChatMessageSource =
  (typeof CHAT_MESSAGE_SOURCE)[keyof typeof CHAT_MESSAGE_SOURCE];

export const CHAT_PROGRAMMING_LANGUAGE = Object.freeze({
  PYTHON: "python",
  JAVASCRIPT: "javascript",
} as const);

export type ChatProgrammingLanguage =
  (typeof CHAT_PROGRAMMING_LANGUAGE)[keyof typeof CHAT_PROGRAMMING_LANGUAGE];

export type ChatParticipantRole =
  | "mentor"
  | "student";

export const CHAT_SYSTEM_EVENT = Object.freeze({
  SESSION_STARTED: "session_started",
  SESSION_COMPLETED: "session_completed",
  SESSION_CANCELLED: "session_cancelled",
  SESSION_EXPIRED: "session_expired",
  PARTICIPANT_JOINED: "participant_joined",
  PARTICIPANT_LEFT: "participant_left",
  SESSION_TIME_WARNING: "session_time_warning",
} as const);

export type ChatSystemEventType =
  (typeof CHAT_SYSTEM_EVENT)[keyof typeof CHAT_SYSTEM_EVENT];

/* ==========================================
   REST API Validation
========================================== */

export const CHAT_VALIDATION = Object.freeze({
  CONTENT_MIN_LENGTH: 1,
  CONTENT_MAX_LENGTH: 20_000,

  DEFAULT_HISTORY_LIMIT: 50,
  MAX_HISTORY_LIMIT: 100,
  DEFAULT_SYNC_LIMIT: 100,

  MIN_SEQUENCE: 1,
  MAX_SAFE_SEQUENCE: Number.MAX_SAFE_INTEGER,
});

/* ==========================================
   Chat Message
========================================== */

export interface ChatMessageResponse {
  id: string;

  session_id: string;

  sender_id?: string | null;

  sender_name?: string | null;

  sender_role?: ChatParticipantRole | null;

  client_message_id?: string | null;

  sequence: number;

  message_type: ChatMessageType;

  source: ChatMessageSource;

  content: string;

  programming_language?:
    | ChatProgrammingLanguage
    | null;

  system_event_type?:
    | ChatSystemEventType
    | null;

  created_at: string;
}

/* ==========================================
   Chat History
========================================== */

export interface ChatHistoryParams {
  limit?: number;

  before_sequence?: number | null;

  after_sequence?: number | null;

  message_type?: ChatMessageType | null;
}

export interface ChatHistoryResponse {
  session_id: string;

  messages: ChatMessageResponse[];

  limit: number;

  total_messages: number;

  has_more: boolean;

  oldest_sequence?: number | null;

  newest_sequence?: number | null;

  next_before_sequence?: number | null;

  next_after_sequence?: number | null;

  server_time: string;
}

/* ==========================================
   Chat Synchronization
========================================== */

export interface ChatSyncRequest {
  last_received_sequence?: number;

  limit?: number;
}

export interface ChatSyncResponse {
  session_id: string;

  messages: ChatMessageResponse[];

  requested_after_sequence: number;

  last_sequence: number;

  next_after_sequence: number;

  has_more: boolean;

  synchronized: boolean;

  server_time: string;
}

/* ==========================================
   Chat Status and Permissions
========================================== */

export interface ChatStatusResponse {
  session_id: string;

  enabled: boolean;

  can_send_messages: boolean;

  can_view_history: boolean;

  can_send_code: boolean;

  typing_enabled: boolean;

  total_messages: number;

  last_sequence: number;

  last_message_at?: string | null;

  supported_languages: ChatProgrammingLanguage[];

  server_time: string;
}

/* ==========================================
   Chat Statistics
========================================== */

export interface ChatStatisticsResponse {
  session_id: string;

  total_messages: number;

  text_messages: number;

  code_messages: number;

  system_messages: number;

  mentor_messages: number;

  student_messages: number;

  first_message_at?: string | null;

  last_message_at?: string | null;

  last_sequence: number;

  server_time: string;
}

/* ==========================================
   Frontend Message Delivery State

   These are local UI states, not backend
   read receipts.
========================================== */

export type ChatDeliveryStatus =
  | "sending"
  | "sent"
  | "failed"
  | "unconfirmed";

export interface ChatDraft {
  content: string;

  messageType: ChatClientMessageType;

  programmingLanguage?:
    | ChatProgrammingLanguage
    | null;
}

export interface PendingChatMessage {
  clientMessageId: string;

  requestId: string | null;

  sessionId: string;

  senderId: string;

  content: string;

  messageType: ChatClientMessageType;

  programmingLanguage:
    | ChatProgrammingLanguage
    | null;

  createdAt: string;

  deliveryStatus: ChatDeliveryStatus;

  error?: string | null;
}

/* ==========================================
   Frontend Typing State
========================================== */

export interface ChatTypingParticipant {
  userId: string;

  fullName: string;

  role: ChatParticipantRole;

  expiresAt: number;
}

/* ==========================================
   Type Guards
========================================== */

export function isChatMessageType(
  value: unknown,
): value is ChatMessageType {
  return (
    value === "text" ||
    value === "code" ||
    value === "system"
  );
}

export function isChatProgrammingLanguage(
  value: unknown,
): value is ChatProgrammingLanguage {
  return (
    value === "python" ||
    value === "javascript"
  );
}

export function isChatParticipantRole(
  value: unknown,
): value is ChatParticipantRole {
  return (
    value === "mentor" ||
    value === "student"
  );
}

export function isValidChatSequence(
  value: unknown,
  allowZero = false,
): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= (allowZero ? 0 : 1)
  );
}

/* ==========================================
   Display Helpers
========================================== */

export function getChatLanguageLabel(
  language: ChatProgrammingLanguage,
): string {
  switch (language) {
    case "python":
      return "Python";

    case "javascript":
      return "JavaScript";
  }
}

export function getChatMessageTypeLabel(
  messageType: ChatMessageType,
): string {
  switch (messageType) {
    case "text":
      return "Message";

    case "code":
      return "Code snippet";

    case "system":
      return "System message";
  }
}

export function getChatDeliveryLabel(
  status: ChatDeliveryStatus,
): string {
  switch (status) {
    case "sending":
      return "Sending...";

    case "sent":
      return "Sent";

    case "failed":
      return "Failed to send";

    case "unconfirmed":
      return "Delivery not confirmed";
  }
}

/* ==========================================
   Message Ordering and Deduplication
========================================== */

export function sortChatMessages(
  messages: readonly ChatMessageResponse[],
): ChatMessageResponse[] {
  return [...messages].sort(
    (first, second) =>
      first.sequence - second.sequence,
  );
}

export function mergeChatMessages(
  existing: readonly ChatMessageResponse[],

  incoming: readonly ChatMessageResponse[],
): ChatMessageResponse[] {
  const messagesById = new Map<
    string,
    ChatMessageResponse
  >();

  for (const message of existing) {
    messagesById.set(message.id, message);
  }

  for (const message of incoming) {
    messagesById.set(message.id, message);
  }

  return sortChatMessages(
    Array.from(messagesById.values()),
  );
}
