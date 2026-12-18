
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import {
  getSessionById,
  getSessionAccess,
  joinSession,
  startSession,
  endSession,
} from "../api/session";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
  selectIsAuthenticated,
  getAuthGeneration,
  isLogoutInProgress,
} from "../stores/authStore";

import { queryKeys } from "../lib/queryKeys";

import { normalizeApiError } from "../utils/apiError";

import SessionSocket from "../services/realtime/sessionSocket";

import type {
  SessionSocketStatus,
  SessionSocketMessage,
} from "../services/realtime/sessionSocket";

import type {
  SessionAccessResponse,
  SessionActionResponse,
  SessionJoinResponse,
  SessionParticipantRole,
} from "../types/session";

export const WORKSPACE_CONFIG = Object.freeze({
  CLOCK_INTERVAL_MS: 1000,
  ACCESS_REFRESH_INTERVAL_MS: 5000,
  SESSION_REFRESH_INTERVAL_MS: 15000,
});

export interface WorkspaceParticipant {
  userId: string;
  fullName: string;
  role: SessionParticipantRole;
  avatarUrl: string | null;
  isOnline: boolean;
  isCurrentUser: boolean;
}

export type WorkspaceAction =
  | "join"
  | "start"
  | "end";

export type WorkspacePhase =
  | "loading"
  | "unavailable"
  | "scheduled"
  | "waiting"
  | "live"
  | "ended";

const TERMINAL_STATUSES = new Set([
  "completed",
  "cancelled",
  "rejected",
  "expired",
]);

const SESSION_REFRESH_EVENTS = new Set([
  "room.state",
  "room.closed",
  "session.updated",
  "session.status_changed",
  "session.permissions_updated",
  "session.started",
  "session.completed",
  "session.cancelled",
  "session.expired",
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

export function formatWorkspaceDuration(
  totalSeconds: number,
): string {
  const seconds = Math.max(
    0,
    Math.floor(totalSeconds),
  );

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(
    (seconds % 3600) / 60,
  );

  const remainingSeconds = seconds % 60;

  return [
    hours,
    minutes,
    remainingSeconds,
  ]
    .map((value) =>
      String(value).padStart(2, "0"),
    )
    .join(":");
}

function getErrorMessage(
  error: unknown,
): string {
  return normalizeApiError(error).message;
}

function isCurrentAccount(
  userId: string,
  generation: number,
): boolean {
  const current = useAuthStore.getState();

  return (
    getAuthGeneration() === generation &&
    !isLogoutInProgress() &&
    selectAuthStatus(current) ===
      "authenticated" &&
    selectIsAuthenticated(current) &&
    current.user?.id === userId &&
    current.user.is_active
  );
}

export function useSessionWorkspace(
  sessionId: string | undefined,
) {
  const queryClient = useQueryClient();

  const user = useAuthStore(selectUser);

  const authStatus = useAuthStore(
    selectAuthStatus,
  );

  const isAuthenticated = useAuthStore(
    selectIsAuthenticated,
  );

  const userId = user?.id ?? "";

  const isMentor = user?.role === "mentor";
  const isStudent = user?.role === "student";

  const isEnabled = Boolean(
    sessionId &&
    userId &&
    user?.is_active &&
    isAuthenticated &&
    authStatus === "authenticated" &&
    (isMentor || isStudent) &&
    !isLogoutInProgress(),
  );

  const [now, setNow] = useState(
    () => Date.now(),
  );

  const [
    connectionStatus,
    setConnectionStatus,
  ] = useState<SessionSocketStatus>("idle");

  const [
    connectionError,
    setConnectionError,
  ] = useState<string | null>(null);

  const [
    actionError,
    setActionError,
  ] = useState<string | null>(null);

  const [
    activeAction,
    setActiveAction,
  ] = useState<WorkspaceAction | null>(
    null,
  );

  const [
    joinedSession,
    setJoinedSession,
  ] = useState<SessionJoinResponse | null>(
    null,
  );

  const [
    onlineParticipants,
    setOnlineParticipants,
  ] = useState<Record<string, boolean>>({});

  const [
    socket,
    setSocket,
  ] = useState<SessionSocket | null>(null);

  const socketRef =
    useRef<SessionSocket | null>(null);

  const actionLock = useRef(false);

  const lifecycleRef = useRef(0);

  const serverOffsetRef = useRef(0);

  const sessionQuery = useQuery({
    queryKey: queryKeys.sessions.detail(
      userId,
      sessionId ?? "",
    ),

    queryFn: ({ signal }) =>
      getSessionById(
        sessionId!,
        { signal },
      ),

    enabled: isEnabled,

    staleTime: 0,

    refetchInterval:
      WORKSPACE_CONFIG
        .SESSION_REFRESH_INTERVAL_MS,

    retry: false,
  });

  const session = sessionQuery.data ?? null;

  const isTerminal = Boolean(
    session &&
    TERMINAL_STATUSES.has(session.status),
  );

  const accessQuery = useQuery({
    queryKey: queryKeys.sessions.access(
      userId,
      sessionId ?? "",
    ),

    queryFn: ({ signal }) =>
      getSessionAccess(
        sessionId!,
        { signal },
      ),

    enabled: isEnabled && !isTerminal,

    staleTime: 0,

    refetchInterval:
      WORKSPACE_CONFIG
        .ACCESS_REFRESH_INTERVAL_MS,

    retry: false,
  });

  const access = accessQuery.data ?? null;

  const permissions = access?.permissions;

  const hasValidAccess = Boolean(
    isEnabled &&
    !isTerminal &&
    !sessionQuery.isError &&
    !accessQuery.isError &&
    access &&
    access.session_id === sessionId &&
    access.role === user?.role,
  );

  const canJoin = Boolean(
    hasValidAccess &&
    permissions?.can_join,
  );

  const canStart = Boolean(
    hasValidAccess &&
    isMentor &&
    permissions?.can_start,
  );

  const canEnd = Boolean(
    hasValidAccess &&
    isMentor &&
    permissions?.can_end,
  );

  const isConnected =
    connectionStatus === "connected";

  const isJoined = Boolean(
    joinedSession &&
    joinedSession.session_id === sessionId &&
    joinedSession.user_id === userId,
  );

  const canChat = Boolean(
    hasValidAccess &&
    isConnected &&
    isJoined &&
    permissions?.can_chat,
  );

  const canEditCode = Boolean(
    hasValidAccess &&
    isConnected &&
    isJoined &&
    permissions?.can_edit_code,
  );

  const canUseVideo = Boolean(
    hasValidAccess &&
    isConnected &&
    isJoined &&
    permissions?.can_use_video,
  );

  const disconnectSocket = useCallback(() => {
    const currentSocket = socketRef.current;

    socketRef.current = null;

    currentSocket?.destroy();

    setSocket(null);

    setConnectionStatus("disconnected");

    setOnlineParticipants({});
  }, []);

  useEffect(() => {
    const lifecycle = ++lifecycleRef.current;

    actionLock.current = false;

    serverOffsetRef.current = 0;

    setJoinedSession(null);
    setActiveAction(null);
    setActionError(null);
    setConnectionError(null);
    setConnectionStatus("idle");
    setOnlineParticipants({});
    setSocket(null);

    return () => {
      if (
        lifecycleRef.current === lifecycle
      ) {
        lifecycleRef.current += 1;
      }

      const currentSocket = socketRef.current;

      socketRef.current = null;

      currentSocket?.destroy();
    };
  }, [sessionId, userId, isEnabled]);

  useEffect(() => {
    if (!isEnabled) return;

    const interval = window.setInterval(() => {
      setNow(
        Date.now() + serverOffsetRef.current,
      );
    }, WORKSPACE_CONFIG.CLOCK_INTERVAL_MS);

    return () => {
      window.clearInterval(interval);
    };
  }, [isEnabled]);

  useEffect(() => {
    if (!access?.server_time) return;

    const serverTime = Date.parse(
      access.server_time,
    );

    if (!Number.isFinite(serverTime)) return;

    serverOffsetRef.current =
      serverTime - Date.now();

    setNow(serverTime);
  }, [access?.server_time]);

  useEffect(() => {
    if (!isTerminal) return;

    disconnectSocket();

    setJoinedSession(null);
  }, [isTerminal, disconnectSocket]);

  const refreshWorkspace =
    useCallback(async () => {
      if (!isEnabled || !sessionId) return;

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey:
            queryKeys.sessions.detail(
              userId,
              sessionId,
            ),
        }),

        queryClient.invalidateQueries({
          queryKey:
            queryKeys.sessions.access(
              userId,
              sessionId,
            ),
        }),
      ]);
    }, [
      isEnabled,
      queryClient,
      sessionId,
      userId,
    ]);

  const handleSocketMessage = useCallback(
    (message: SessionSocketMessage) => {
      if (
        message.session_id !== sessionId
      ) {
        return;
      }

      const payload = message.payload;

      if (
        message.type === "room.state" ||
        message.type === "presence.snapshot"
      ) {
        const participants =
          payload.participants;

        if (Array.isArray(participants)) {
          const next: Record<
            string,
            boolean
          > = {};

          for (const participant of participants) {
            if (!isRecord(participant)) {
              continue;
            }

            if (
              typeof participant.user_id ===
                "string" &&
              typeof participant.is_online ===
                "boolean"
            ) {
              next[participant.user_id] =
                participant.is_online;
            }
          }

          setOnlineParticipants(next);
        }
      }

      if (
        message.type === "presence.update"
      ) {
        const participant = isRecord(
          payload.participant,
        )
          ? payload.participant
          : payload;

        if (
          typeof participant.user_id ===
            "string" &&
          typeof participant.is_online ===
            "boolean"
        ) {
          const participantId =
            participant.user_id;

          const isOnline =
            participant.is_online;

          setOnlineParticipants(
            (previous) => ({
              ...previous,
              [participantId]: isOnline,
            }),
          );
        }
      }

      if (
        SESSION_REFRESH_EVENTS.has(
          message.type,
        )
      ) {
        void refreshWorkspace();
      }
    },
    [sessionId, refreshWorkspace],
  );

  const connectSocket = useCallback(() => {
    if (
      !isEnabled ||
      !sessionId ||
      !userId
    ) {
      return;
    }

    const generation = getAuthGeneration();

    const lifecycle = lifecycleRef.current;

    const isCurrent = () =>
      lifecycleRef.current === lifecycle &&
      isCurrentAccount(
        userId,
        generation,
      );

    if (!isCurrent()) return;

    disconnectSocket();

    setConnectionError(null);

    const nextSocket = new SessionSocket({
      sessionId,

      userId,

      getAccessToken: async () => {
        if (!isCurrent()) return null;

        const current =
          useAuthStore.getState();

        const token =
          current.session?.accessToken;

        if (!token) return null;

        return token;
      },

      onStatusChange: (status) => {
        if (!isCurrent()) return;

        if (
          socketRef.current !== nextSocket
        ) {
          return;
        }

        setConnectionStatus(status);

        if (status === "connected") {
          setConnectionError(null);

          void refreshWorkspace();
        }

        if (
          status === "disconnected" ||
          status === "reconnecting" ||
          status === "error"
        ) {
          setOnlineParticipants({});
        }
      },

      onMessage: (message) => {
        if (
          !isCurrent() ||
          socketRef.current !== nextSocket
        ) {
          return;
        }

        handleSocketMessage(message);
      },

      onError: (message) => {
        if (
          !isCurrent() ||
          socketRef.current !== nextSocket
        ) {
          return;
        }

        setConnectionError(message);
      },

      onClose: () => {
        if (
          !isCurrent() ||
          socketRef.current !== nextSocket
        ) {
          return;
        }

        setOnlineParticipants({});

        void refreshWorkspace();
      },
    });

    socketRef.current = nextSocket;

    setSocket(nextSocket);

    nextSocket.connect();
  }, [
    isEnabled,
    sessionId,
    userId,
    disconnectSocket,
    refreshWorkspace,
    handleSocketMessage,
  ]);

  const getFreshAccess =
    useCallback(async (): Promise<
      SessionAccessResponse
    > => {
      if (
        !isEnabled ||
        !sessionId ||
        !userId
      ) {
        throw new Error(
          "Session access is unavailable.",
        );
      }

      const generation =
        getAuthGeneration();

      const response =
        await getSessionAccess(sessionId);

      if (
        !isCurrentAccount(
          userId,
          generation,
        )
      ) {
        throw new Error(
          "Authentication has changed.",
        );
      }

      if (
        response.session_id !== sessionId ||
        response.role !== user?.role
      ) {
        throw new Error(
          "Invalid session access response.",
        );
      }

      queryClient.setQueryData(
        queryKeys.sessions.access(
          userId,
          sessionId,
        ),
        response,
      );

      return response;
    }, [
      isEnabled,
      sessionId,
      userId,
      user?.role,
      queryClient,
    ]);

  const joinWorkspace =
    useCallback(async (): Promise<
      SessionJoinResponse
    > => {
      if (
        !isEnabled ||
        !sessionId ||
        actionLock.current
      ) {
        throw new Error(
          "Unable to join this session.",
        );
      }

      const generation =
        getAuthGeneration();

      const lifecycle =
        lifecycleRef.current;

      const isCurrent = () =>
        lifecycleRef.current === lifecycle &&
        isCurrentAccount(
          userId,
          generation,
        );

      actionLock.current = true;

      setActiveAction("join");
      setActionError(null);

      try {
        const freshAccess =
          await getFreshAccess();

        if (!isCurrent()) {
          throw new Error(
            "Session workspace has changed.",
          );
        }

        if (
          !freshAccess.permissions.can_join
        ) {
          throw new Error(
            freshAccess.message ??
              "This session is not available to join.",
          );
        }

        const response =
          await joinSession(sessionId);

        if (!isCurrent()) {
          throw new Error(
            "Session workspace has changed.",
          );
        }

        if (
          response.session_id !== sessionId ||
          response.user_id !== userId ||
          response.role !== user?.role
        ) {
          throw new Error(
            "Invalid session join response.",
          );
        }

        setJoinedSession(response);

        connectSocket();

        void refreshWorkspace();

        return response;
      } catch (error) {
        if (isCurrent()) {
          setActionError(
            getErrorMessage(error),
          );
        }

        throw error;
      } finally {
        if (
          lifecycleRef.current === lifecycle
        ) {
          actionLock.current = false;

          setActiveAction(null);
        }
      }
    }, [
      isEnabled,
      sessionId,
      userId,
      user?.role,
      getFreshAccess,
      connectSocket,
      refreshWorkspace,
    ]);

  const performSessionAction = useCallback(
    async (
      action: "start" | "end",
    ): Promise<SessionActionResponse> => {
      if (
        !isEnabled ||
        !sessionId ||
        !isMentor ||
        actionLock.current
      ) {
        throw new Error(
          "Session action is unavailable.",
        );
      }

      const generation =
        getAuthGeneration();

      const lifecycle =
        lifecycleRef.current;

      const isCurrent = () =>
        lifecycleRef.current === lifecycle &&
        isCurrentAccount(
          userId,
          generation,
        );

      actionLock.current = true;

      setActiveAction(action);
      setActionError(null);

      try {
        const freshAccess =
          await getFreshAccess();

        if (!isCurrent()) {
          throw new Error(
            "Session workspace has changed.",
          );
        }

        const allowed =
          action === "start"
            ? freshAccess.permissions.can_start
            : freshAccess.permissions.can_end;

        if (!allowed) {
          throw new Error(
            "You cannot perform this session action.",
          );
        }

        const response =
          action === "start"
            ? await startSession(sessionId)
            : await endSession(sessionId);

        if (!isCurrent()) {
          throw new Error(
            "Session workspace has changed.",
          );
        }

        queryClient.setQueryData(
          queryKeys.sessions.detail(
            userId,
            sessionId,
          ),
          response.session,
        );

        if (action === "end") {
          disconnectSocket();

          setJoinedSession(null);
        }

        await Promise.all([
          queryClient.invalidateQueries({
            queryKey:
              queryKeys.sessions.all(
                userId,
              ),
          }),

          queryClient.invalidateQueries({
            queryKey:
              queryKeys.dashboard.all(
                userId,
              ),
          }),
        ]);

        return response;
      } catch (error) {
        if (isCurrent()) {
          setActionError(
            getErrorMessage(error),
          );

          void refreshWorkspace();
        }

        throw error;
      } finally {
        if (
          lifecycleRef.current === lifecycle
        ) {
          actionLock.current = false;

          setActiveAction(null);
        }
      }
    },
    [
      isEnabled,
      sessionId,
      userId,
      isMentor,
      getFreshAccess,
      queryClient,
      disconnectSocket,
      refreshWorkspace,
    ],
  );

  const startWorkspace = useCallback(
    () => performSessionAction("start"),
    [performSessionAction],
  );

  const endWorkspace = useCallback(
    () => performSessionAction("end"),
    [performSessionAction],
  );

  const leaveWorkspace = useCallback(() => {
    lifecycleRef.current += 1;

    actionLock.current = false;

    disconnectSocket();

    setJoinedSession(null);
    setActiveAction(null);
    setActionError(null);
    setConnectionError(null);
  }, [disconnectSocket]);

  const reconnectWorkspace =
    useCallback(async () => {
      if (
        !isEnabled ||
        !isJoined ||
        actionLock.current
      ) {
        return;
      }

      try {
        const freshAccess =
          await getFreshAccess();

        if (
          !freshAccess.permissions.can_join
        ) {
          throw new Error(
            "This session is no longer available.",
          );
        }

        connectSocket();
      } catch (error) {
        setConnectionError(
          getErrorMessage(error),
        );
      }
    }, [
      isEnabled,
      isJoined,
      getFreshAccess,
      connectSocket,
    ]);

  const participants: WorkspaceParticipant[] =
    session
      ? [
          session.mentor,
          session.student,
        ].map((participant) => ({
          userId: participant.id,

          fullName: participant.full_name,

          role: participant.role,

          avatarUrl:
            participant.avatar_url ?? null,

          isOnline:
            participant.id === userId
              ? isConnected
              : onlineParticipants[
                  participant.id
                ] === true,

          isCurrentUser:
            participant.id === userId,
        }))
      : [];

  const scheduledStart = session
    ? Date.parse(session.scheduled_start)
    : 0;

  const scheduledEnd = session
    ? Date.parse(session.scheduled_end)
    : 0;

  const joinAvailableAt = access
    ? Date.parse(access.join_available_at)
    : scheduledStart;

  const actualStart =
    session?.actual_start
      ? Date.parse(session.actual_start)
      : scheduledStart;

  const actualEnd =
    session?.actual_end
      ? Date.parse(session.actual_end)
      : now;

  const secondsUntilJoin = Math.max(
    0,
    Math.ceil(
      (joinAvailableAt - now) / 1000,
    ),
  );

  const secondsUntilStart = Math.max(
    0,
    Math.ceil(
      (scheduledStart - now) / 1000,
    ),
  );

  const remainingSeconds = Math.max(
    0,
    Math.ceil(
      (scheduledEnd - now) / 1000,
    ),
  );

  const elapsedSeconds =
    session?.actual_start
      ? Math.max(
          0,
          Math.floor(
            (actualEnd - actualStart) /
              1000,
          ),
        )
      : 0;

  const isLoading =
    sessionQuery.isLoading ||
    accessQuery.isLoading;

  const isError =
    sessionQuery.isError ||
    accessQuery.isError;

  let phase: WorkspacePhase =
    "unavailable";

  if (isLoading) {
    phase = "loading";
  } else if (isTerminal) {
    phase = "ended";
  } else if (
    session?.status === "in_progress" &&
    hasValidAccess
  ) {
    phase = "live";
  } else if (
    session?.status === "confirmed" &&
    canJoin
  ) {
    phase = "waiting";
  } else if (
    session?.status === "confirmed"
  ) {
    phase = "scheduled";
  }

  const clearErrors = useCallback(() => {
    setActionError(null);
    setConnectionError(null);
  }, []);

  return {
    user,
    userId,
    sessionId,

    isEnabled,
    isMentor,
    isStudent,

    session,
    access,
    permissions,
    phase,

    participants,

    now,
    scheduledStart,
    scheduledEnd,
    joinAvailableAt,

    secondsUntilJoin,
    secondsUntilStart,
    remainingSeconds,
    elapsedSeconds,

    formattedRemainingTime:
      formatWorkspaceDuration(
        remainingSeconds,
      ),

    formattedElapsedTime:
      formatWorkspaceDuration(
        elapsedSeconds,
      ),

    formattedWaitingTime:
      formatWorkspaceDuration(
        secondsUntilStart,
      ),

    isLoading,

    isFetching:
      sessionQuery.isFetching ||
      accessQuery.isFetching,

    isError,

    error:
      sessionQuery.error ??
      accessQuery.error ??
      null,

    isTerminal,
    isJoined,
    isConnected,

    isWaitingRoom:
      phase === "waiting",

    isLive:
      phase === "live",

    canJoin,
    canStart,
    canEnd,
    canChat,
    canEditCode,
    canUseVideo,

    socket,
    connectionStatus,
    connectionError,

    joinedSession,

    activeAction,

    isBusy:
      activeAction !== null,

    isJoining:
      activeAction === "join",

    isStarting:
      activeAction === "start",

    isEnding:
      activeAction === "end",

    actionError,

    joinWorkspace,
    startWorkspace,
    endWorkspace,
    leaveWorkspace,
    reconnectWorkspace,

    refreshWorkspace,
    clearErrors,

    sessionQuery,
    accessQuery,
  };
}

export type SessionWorkspaceData =
  ReturnType<typeof useSessionWorkspace>;

export default useSessionWorkspace;
