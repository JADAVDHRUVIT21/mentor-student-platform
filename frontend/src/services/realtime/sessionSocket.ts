
import {
  WEBSOCKET_CONFIG,
  getSessionWebSocketUrl,
} from "../../config/websocket";

export type SessionSocketStatus =
  | "idle"
  | "connecting"
  | "authenticating"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "error";

export interface SessionSocketMessage {
  version: "1.0";
  id: string;
  type: string;
  session_id: string | null;
  sender_id: string | null;
  request_id: string | null;
  timestamp: string;
  payload: Record<string, unknown>;
}

export interface SessionSocketOptions {
  sessionId: string;
  userId: string;
  getAccessToken: () => Promise<string | null>;
  onStatusChange?: (status: SessionSocketStatus) => void;
  onMessage?: (message: SessionSocketMessage) => void;
  onError?: (message: string) => void;
  onClose?: (code: number, reason: string) => void;
}

const MAX_MESSAGE_BYTES = 256 * 1024;

const CLIENT_EVENTS = new Set([
  "heartbeat.ping",
  "heartbeat.pong",
  "chat.message_send",
  "chat.typing_start",
  "chat.typing_stop",
  "code.sync_request",
  "code.update",
  "code.cursor_update",
  "webrtc.offer",
  "webrtc.answer",
  "webrtc.ice_candidate",
  "webrtc.configuration_request",
  "webrtc.ready",
  "webrtc.hangup",
  "webrtc.connection_state",
  "media.microphone_update",
  "media.camera_update",
  "media.screen_share_start",
  "media.screen_share_stop",
]);

const RETRYABLE_CLOSE_CODES = new Set([
  1001,
  1006,
  1011,
  1012,
  1013,
  4402,
  4411,
]);

const TERMINAL_EVENTS = new Set([
  "room.closed",
  "session.completed",
  "session.cancelled",
  "session.expired",
  "connection.replaced",
]);

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

function parseMessage(
  raw: unknown,
): SessionSocketMessage | null {
  if (typeof raw !== "string") return null;

  if (
    new TextEncoder().encode(raw).byteLength >
    MAX_MESSAGE_BYTES
  ) {
    return null;
  }

  try {
    const value: unknown = JSON.parse(raw);

    if (!isRecord(value)) return null;

    if (
      value.version !== "1.0" ||
      typeof value.id !== "string" ||
      typeof value.type !== "string" ||
      typeof value.timestamp !== "string" ||
      !isRecord(value.payload)
    ) {
      return null;
    }

    for (const key of [
      "session_id",
      "sender_id",
      "request_id",
    ]) {
      if (
        value[key] !== null &&
        typeof value[key] !== "string"
      ) {
        return null;
      }
    }

    return value as unknown as SessionSocketMessage;
  } catch {
    return null;
  }
}

export class SessionSocket {
  private socket: WebSocket | null = null;

  private status: SessionSocketStatus = "idle";

  private generation = 0;

  private stopped = true;

  private authenticated = false;

  private roomReady = false;

  private reconnectAttempts = 0;

  private authRequestId: string | null = null;

  private connectionTimer:
    ReturnType<typeof setTimeout> | null = null;

  private reconnectTimer:
    ReturnType<typeof setTimeout> | null = null;

  private heartbeatTimer:
    ReturnType<typeof setTimeout> | null = null;

  private tokenTimer:
    ReturnType<typeof setTimeout> | null = null;

  private readonly listeners = new Set<
    (message: SessionSocketMessage) => void
  >();

  private readonly options: SessionSocketOptions;

  constructor(options: SessionSocketOptions) {
    this.options = options;
  }

  getStatus(): SessionSocketStatus {
    return this.status;
  }

  isConnected(): boolean {
    return (
      !this.stopped &&
      this.authenticated &&
      this.roomReady &&
      this.socket?.readyState === WebSocket.OPEN
    );
  }

  subscribe(
    listener: (message: SessionSocketMessage) => void,
  ): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  private setStatus(
    status: SessionSocketStatus,
  ): void {
    if (this.status === status) return;

    this.status = status;
    this.options.onStatusChange?.(status);
  }

  private reportError(message: string): void {
    this.options.onError?.(message);
  }

  private clearConnectionTimer(): void {
    if (this.connectionTimer !== null) {
      clearTimeout(this.connectionTimer);
      this.connectionTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearConnectionTimer();

    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.heartbeatTimer !== null) {
      clearTimeout(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }

    if (this.tokenTimer !== null) {
      clearTimeout(this.tokenTimer);
      this.tokenTimer = null;
    }
  }

  private isCurrent(
    generation: number,
    socket?: WebSocket,
  ): boolean {
    return (
      !this.stopped &&
      this.generation === generation &&
      (!socket || this.socket === socket)
    );
  }

  private disposeSocket(): void {
    const socket = this.socket;

    this.socket = null;
    this.authenticated = false;
    this.roomReady = false;
    this.authRequestId = null;

    if (!socket) return;

    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;

    if (
      socket.readyState === WebSocket.OPEN ||
      socket.readyState === WebSocket.CONNECTING
    ) {
      try {
        socket.close(1000, "client_disconnect");
      } catch {
        // Connection is already closing.
      }
    }
  }

  connect(): void {
    if (!this.stopped) return;

    this.stopped = false;
    this.reconnectAttempts = 0;

    void this.openConnection();
  }

  disconnect(): void {
    this.stopped = true;
    this.generation += 1;

    this.clearTimers();
    this.disposeSocket();
    this.setStatus("disconnected");
  }

  reconnect(): void {
    this.disconnect();
    this.connect();
  }

  destroy(): void {
    this.disconnect();
    this.listeners.clear();
  }

  private async openConnection(): Promise<void> {
    if (this.stopped) return;

    this.clearTimers();
    this.disposeSocket();

    const generation = ++this.generation;

    this.setStatus(
      this.reconnectAttempts > 0
        ? "reconnecting"
        : "connecting",
    );

    try {
      // Obtain the token before opening the socket,
      // preserving the backend authentication window.
      const accessToken =
        await this.options.getAccessToken();

      if (!this.isCurrent(generation)) return;

      if (!accessToken) {
        this.fail("Authentication is required.");
        return;
      }

      const url = getSessionWebSocketUrl(
        this.options.sessionId,
      );

      const socket = new WebSocket(url);

      this.socket = socket;

      this.connectionTimer = setTimeout(() => {
        if (!this.isCurrent(generation, socket)) return;

        this.retry("Connection timed out.");
      }, WEBSOCKET_CONFIG.CONNECTION_TIMEOUT_MS);

      socket.onopen = () => {
        if (!this.isCurrent(generation, socket)) return;

        this.clearConnectionTimer();
        this.setStatus("authenticating");

        try {
          this.authRequestId = this.sendFrame(
            "auth.authenticate",
            { access_token: accessToken },
          );
        } catch {
          this.retry("Unable to authenticate connection.");
          return;
        }

        this.connectionTimer = setTimeout(() => {
          if (!this.isCurrent(generation, socket)) return;

          this.retry("Session authentication timed out.");
        }, WEBSOCKET_CONFIG.AUTH_TIMEOUT_MS);
      };

      socket.onmessage = (event) => {
        if (!this.isCurrent(generation, socket)) return;

        this.handleMessage(event.data, generation);
      };

      socket.onerror = () => {
        if (!this.isCurrent(generation, socket)) return;

        // Browsers normally emit a close event next.
        // Reconnection is handled there.
      };

      socket.onclose = (event) => {
        if (!this.isCurrent(generation, socket)) return;

        this.clearTimers();
        this.disposeSocket();

        this.options.onClose?.(
          event.code,
          event.reason,
        );

        if (!this.isCurrent(generation)) return;

        if (
          RETRYABLE_CLOSE_CODES.has(event.code) ||
          (
            event.code === 4401 &&
            event.reason === "token_expired"
          )
        ) {
          this.scheduleReconnect();
          return;
        }

        this.stopped = true;
        this.generation += 1;

        if (event.code === 1000) {
          this.setStatus("disconnected");
          return;
        }

        this.setStatus("error");

        this.reportError(
          this.getCloseMessage(event.code),
        );
      };
    } catch {
      if (!this.isCurrent(generation)) return;

      this.retry("Unable to establish session connection.");
    }
  }

  private sendFrame(
    type: string,
    payload: Record<string, unknown>,
    requestId: string = crypto.randomUUID(),
  ): string {
    const socket = this.socket;

    if (
      !socket ||
      socket.readyState !== WebSocket.OPEN
    ) {
      throw new Error("Session connection is unavailable.");
    }

    const raw = JSON.stringify({
      version: "1.0",
      type,
      request_id: requestId,
      payload,
    });

    const bytes =
      new TextEncoder().encode(raw).byteLength;

    if (bytes > MAX_MESSAGE_BYTES) {
      throw new Error("Message exceeds the allowed size.");
    }

    if (
      socket.bufferedAmount + bytes >
      MAX_MESSAGE_BYTES * 4
    ) {
      throw new Error("Session connection is congested.");
    }

    socket.send(raw);

    return requestId;
  }

  send(
    type: string,
    payload: Record<string, unknown> = {},
    requestId?: string,
  ): string {
    if (!this.isConnected()) {
      throw new Error("Session is not connected.");
    }

    if (!CLIENT_EVENTS.has(type)) {
      throw new Error("Unsupported client event.");
    }

    return this.sendFrame(
      type,
      payload,
      requestId,
    );
  }

  private handleMessage(
    raw: unknown,
    generation: number,
  ): void {
    const message = parseMessage(raw);

    if (!message) {
      this.fail("Invalid message received from server.");
      return;
    }

    if (
      message.session_id !== this.options.sessionId &&
      !(
        message.session_id === null &&
        message.type === "auth.error"
      )
    ) {
      this.fail("Invalid session message.");
      return;
    }

    if (message.type === "auth.error") {
      const code = message.payload.code;

      const error =
        typeof message.payload.message === "string"
          ? message.payload.message
          : "Session authentication failed.";

      if (
        code === "token_expired" ||
        code === "service_unavailable" ||
        code === "authentication_timeout"
      ) {
        this.retry(error);
      } else {
        this.fail(error);
      }

      return;
    }

    if (message.type === "auth.success") {
      if (
        this.authenticated ||
        message.request_id !== this.authRequestId ||
        message.payload.user_id !== this.options.userId ||
        message.payload.session_id !==
          this.options.sessionId
      ) {
        this.fail("Invalid authentication response.");
        return;
      }

      this.authenticated = true;
      this.authRequestId = null;

      this.clearConnectionTimer();
      this.resetHeartbeat(generation);

      this.scheduleTokenRenewal(
        message.payload,
        generation,
      );

      if (!this.isCurrent(generation)) return;

      // Wait for the authoritative room snapshot
      // before enabling collaboration.
      this.connectionTimer = setTimeout(() => {
        if (!this.isCurrent(generation)) return;

        this.retry("Session room initialization timed out.");
      }, WEBSOCKET_CONFIG.CONNECTION_TIMEOUT_MS);

      this.publish(message);
      return;
    }

    if (!this.authenticated) {
      this.fail("Received an unauthenticated session event.");
      return;
    }

    if (message.type === "heartbeat.ping") {
      const nonce = message.payload.nonce;

      if (
        nonce !== null &&
        typeof nonce !== "string"
      ) {
        this.fail("Invalid heartbeat challenge.");
        return;
      }

      try {
        this.sendFrame(
          "heartbeat.pong",
          { nonce },
        );

        this.resetHeartbeat(generation);
      } catch {
        this.retry("Heartbeat response failed.");
      }

      return;
    }

    if (message.type === "room.state") {
      if (
        message.payload.session_id !==
        this.options.sessionId
      ) {
        this.fail("Invalid room state.");
        return;
      }

      this.roomReady = true;
      this.reconnectAttempts = 0;
      this.clearConnectionTimer();

      this.publish(message);

      if (this.isCurrent(generation)) {
        this.setStatus("connected");
      }

      return;
    }

    if (TERMINAL_EVENTS.has(message.type)) {
      this.publish(message);

      if (this.isCurrent(generation)) {
        this.disconnect();
      }

      return;
    }

    if (message.type === "error") {
      const error =
        typeof message.payload.message === "string"
          ? message.payload.message
          : "A session connection error occurred.";

      this.publish(message);

      if (!this.isCurrent(generation)) return;

      if (message.payload.recoverable === false) {
        this.fail(error);
      } else {
        this.reportError(error);
      }

      return;
    }

    this.publish(message);
  }

  private publish(
    message: SessionSocketMessage,
  ): void {
    const generation = this.generation;

    try {
      this.options.onMessage?.(message);
    } catch {
      this.reportError("Unable to process a session event.");
    }

    for (const listener of [...this.listeners]) {
      if (!this.isCurrent(generation)) break;

      try {
        listener(message);
      } catch {
        this.reportError(
          "Unable to process a real-time feature event.",
        );
      }
    }
  }

  private resetHeartbeat(
    generation: number,
  ): void {
    if (this.heartbeatTimer !== null) {
      clearTimeout(this.heartbeatTimer);
    }

    this.heartbeatTimer = setTimeout(() => {
      if (!this.isCurrent(generation)) return;

      this.retry("Session heartbeat timed out.");
    }, WEBSOCKET_CONFIG.HEARTBEAT_TIMEOUT_MS);
  }

  private scheduleTokenRenewal(
    payload: Record<string, unknown>,
    generation: number,
  ): void {
    if (
      typeof payload.token_expires_at !== "string" ||
      typeof payload.server_time !== "string"
    ) {
      this.fail("Invalid authentication expiry information.");
      return;
    }

    const expiry = Date.parse(payload.token_expires_at);
    const serverTime = Date.parse(payload.server_time);

    const lifetime = expiry - serverTime;

    if (
      !Number.isFinite(lifetime) ||
      lifetime <= 0
    ) {
      this.fail("Session authentication has expired.");
      return;
    }

    if (this.tokenTimer !== null) {
      clearTimeout(this.tokenTimer);
    }

    this.tokenTimer = setTimeout(() => {
      if (!this.isCurrent(generation)) return;

      this.retry("Renewing session authentication.", false);
    }, Math.min(lifetime + 1000, 2_147_000_000));
  }

  private retry(
    message: string,
    notify = true,
  ): void {
    if (this.stopped) return;

    this.generation += 1;
    this.clearTimers();
    this.disposeSocket();

    if (notify) {
      this.reportError(message);
    }

    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.stopped) return;

    if (
      this.reconnectAttempts >=
      WEBSOCKET_CONFIG.MAX_RECONNECT_ATTEMPTS
    ) {
      this.fail(
        "Unable to reconnect. Please try again manually.",
      );

      return;
    }

    this.reconnectAttempts += 1;

    const delay = Math.min(
      WEBSOCKET_CONFIG.RECONNECT_INTERVAL_MS *
        2 ** (this.reconnectAttempts - 1),
      30_000,
    );

    this.setStatus("reconnecting");

    this.reconnectTimer = setTimeout(() => {
      if (this.stopped) return;

      void this.openConnection();
    }, delay);
  }

  private fail(message: string): void {
    this.stopped = true;
    this.generation += 1;

    this.clearTimers();
    this.disposeSocket();

    this.setStatus("error");
    this.reportError(message);
  }

  private getCloseMessage(code: number): string {
    switch (code) {
      case 4401:
        return "Session authentication is required.";

      case 4403:
        return "You do not have access to this session.";

      case 4404:
        return "Session was not found.";

      case 4405:
        return "Session is not available to join.";

      case 4406:
        return "This session has ended.";

      case 4407:
        return "This session has been cancelled.";

      case 4408:
        return "This session has expired.";

      case 4409:
        return "Session opened in another browser or tab.";

      case 4410:
        return "The session room is full.";

      case 4429:
        return "Too many requests. Please wait and retry.";

      default:
        return "The session connection was closed.";
    }
  }
}

export default SessionSocket;