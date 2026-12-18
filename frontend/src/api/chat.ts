
/**
 * Mentor Student Platform
 * Real-Time Chat REST API
 */

import { apiClient } from "./client";

import {
  CHAT_VALIDATION,
  isChatMessageType,
  isValidChatSequence,
} from "../types/chat";

import type {
  ChatHistoryParams,
  ChatHistoryResponse,
  ChatMessageResponse,
  ChatSyncRequest,
  ChatSyncResponse,
  ChatStatusResponse,
  ChatStatisticsResponse,
} from "../types/chat";

/* ==========================================
   Request Options
========================================== */

export interface ChatRequestOptions {
  signal?: AbortSignal;
}

/* ==========================================
   UUID Validation
========================================== */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateUuid(
  value: string,
  fieldName: string,
): void {
  if (
    typeof value !== "string" ||
    !UUID_PATTERN.test(value)
  ) {
    throw new Error(
      `${fieldName} must be a valid UUID.`,
    );
  }
}

/* ==========================================
   Sequence Validation
========================================== */

function validateSequence(
  value: number,
  allowZero = false,
): void {
  if (
    !isValidChatSequence(value, allowZero)
  ) {
    throw new Error(
      allowZero
        ? "Sequence must be a non-negative safe integer."
        : "Sequence must be a positive safe integer.",
    );
  }
}

/* ==========================================
   Pagination Validation
========================================== */

function validateLimit(
  limit: number,
): void {
  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > CHAT_VALIDATION.MAX_HISTORY_LIMIT
  ) {
    throw new Error(
      `Chat limit must be between 1 and ${CHAT_VALIDATION.MAX_HISTORY_LIMIT}.`,
    );
  }
}

/* ==========================================
   Base Chat Endpoint
========================================== */

function getChatBasePath(
  sessionId: string,
): string {
  validateUuid(sessionId, "Session ID");

  return `/sessions/${sessionId}/chat`;
}

/* ==========================================
   Normalize Chat History Parameters
========================================== */

function normalizeHistoryParams(
  params: ChatHistoryParams,
): ChatHistoryParams {
  const limit =
    params.limit ??
    CHAT_VALIDATION.DEFAULT_HISTORY_LIMIT;

  validateLimit(limit);

  const beforeSequence =
    params.before_sequence;

  const afterSequence =
    params.after_sequence;

  if (
    beforeSequence != null &&
    afterSequence != null
  ) {
    throw new Error(
      "Before sequence and after sequence cannot be used together.",
    );
  }

  const normalized: ChatHistoryParams = {
    limit,
  };

  if (beforeSequence != null) {
    validateSequence(beforeSequence);

    normalized.before_sequence =
      beforeSequence;
  }

  if (afterSequence != null) {
    validateSequence(
      afterSequence,
      true,
    );

    normalized.after_sequence =
      afterSequence;
  }

  if (params.message_type != null) {
    if (
      !isChatMessageType(
        params.message_type,
      )
    ) {
      throw new Error(
        "Invalid chat message type.",
      );
    }

    normalized.message_type =
      params.message_type;
  }

  return normalized;
}

/* ==========================================
   Retrieve Session Chat History

   GET /sessions/{session_id}/chat/messages
========================================== */

export async function getChatHistory(
  sessionId: string,

  params: ChatHistoryParams = {},

  options: ChatRequestOptions = {},
): Promise<ChatHistoryResponse> {
  const path =
    getChatBasePath(sessionId);

  const response =
    await apiClient.get<ChatHistoryResponse>(
      `${path}/messages`,
      {
        params: normalizeHistoryParams(
          params,
        ),

        signal: options.signal,
      },
    );

  return response.data;
}

/* ==========================================
   Retrieve Individual Chat Message

   GET /sessions/{session_id}/chat/messages/{message_id}
========================================== */

export async function getChatMessage(
  sessionId: string,

  messageId: string,

  options: ChatRequestOptions = {},
): Promise<ChatMessageResponse> {
  const path =
    getChatBasePath(sessionId);

  validateUuid(messageId, "Message ID");

  const response =
    await apiClient.get<ChatMessageResponse>(
      `${path}/messages/${messageId}`,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

/* ==========================================
   Retrieve Chat Message by Sequence

   GET /sessions/{session_id}/chat/messages/sequence/{sequence}
========================================== */

export async function getChatMessageBySequence(
  sessionId: string,

  sequence: number,

  options: ChatRequestOptions = {},
): Promise<ChatMessageResponse> {
  const path =
    getChatBasePath(sessionId);

  validateSequence(sequence);

  const response =
    await apiClient.get<ChatMessageResponse>(
      `${path}/messages/sequence/${sequence}`,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

/* ==========================================
   Synchronize Missed Chat Messages

   POST /sessions/{session_id}/chat/sync
========================================== */

export async function synchronizeChatMessages(
  sessionId: string,

  payload: ChatSyncRequest = {},

  options: ChatRequestOptions = {},
): Promise<ChatSyncResponse> {
  const path =
    getChatBasePath(sessionId);

  const lastReceivedSequence =
    payload.last_received_sequence ?? 0;

  const limit =
    payload.limit ??
    CHAT_VALIDATION.DEFAULT_SYNC_LIMIT;

  validateSequence(
    lastReceivedSequence,
    true,
  );

  validateLimit(limit);

  const response =
    await apiClient.post<ChatSyncResponse>(
      `${path}/sync`,
      {
        last_received_sequence:
          lastReceivedSequence,

        limit,
      },
      {
        signal: options.signal,
      },
    );

  return response.data;
}

/* ==========================================
   Retrieve Chat Status and Permissions

   GET /sessions/{session_id}/chat/status
========================================== */

export async function getChatStatus(
  sessionId: string,

  options: ChatRequestOptions = {},
): Promise<ChatStatusResponse> {
  const path =
    getChatBasePath(sessionId);

  const response =
    await apiClient.get<ChatStatusResponse>(
      `${path}/status`,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

/* ==========================================
   Retrieve Chat Statistics

   GET /sessions/{session_id}/chat/statistics
========================================== */

export async function getChatStatistics(
  sessionId: string,

  options: ChatRequestOptions = {},
): Promise<ChatStatisticsResponse> {
  const path =
    getChatBasePath(sessionId);

  const response =
    await apiClient.get<ChatStatisticsResponse>(
      `${path}/statistics`,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

/* ==========================================
   Retrieve Supported Chat Languages

   GET /sessions/{session_id}/chat/languages

   OpenAPI does not declare a response schema.
   Keep the response unknown until validated.
========================================== */

export async function getChatLanguages(
  sessionId: string,

  options: ChatRequestOptions = {},
): Promise<unknown> {
  const path =
    getChatBasePath(sessionId);

  const response =
    await apiClient.get<unknown>(
      `${path}/languages`,
      {
        signal: options.signal,
      },
    );

  return response.data;
}

/* ==========================================
   Centralized Chat API
========================================== */

export const chatApi = Object.freeze({
  getChatHistory,

  getChatMessage,

  getChatMessageBySequence,

  synchronizeChatMessages,

  getChatStatus,

  getChatStatistics,

  getChatLanguages,
});

export default chatApi;
