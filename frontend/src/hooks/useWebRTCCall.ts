import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import type {
  SessionSocket,
  SessionSocketMessage,
} from "../services/realtime/sessionSocket";

type CallStatus =
  | "idle"
  | "requesting"
  | "waiting"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "ended"
  | "unavailable";

interface CallParticipant {
  user_id: string;
  ready: boolean;
  media: {
    user_id: string;
    audio_enabled: boolean;
    video_enabled: boolean;
    screen_sharing: boolean;
  };
}

interface CallState {
  call_id: string;
  negotiation_id: string | null;
  status: string;
  initiator_id: string | null;
  end_reason: string | null;
  participants: CallParticipant[];
}

interface MediaConfiguration {
  enabled: boolean;
  audio_enabled: boolean;
  video_enabled: boolean;
  ice_servers: RTCIceServer[];
  ice_transport_policy: RTCIceTransportPolicy;
  ice_candidate_pool_size: number;
}

interface UseWebRTCCallOptions {
  sessionId: string;
  userId: string;
  socket: SessionSocket;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readMediaConfiguration(
  payload: Record<string, unknown>,
  sessionId: string,
): MediaConfiguration {
  const candidatePoolSize = payload.ice_candidate_pool_size;
  if (
    payload.session_id !== sessionId ||
    typeof payload.enabled !== "boolean" ||
    typeof payload.audio_enabled !== "boolean" ||
    typeof payload.video_enabled !== "boolean" ||
    !Array.isArray(payload.ice_servers) ||
    (payload.ice_transport_policy !== "all" &&
      payload.ice_transport_policy !== "relay") ||
    typeof candidatePoolSize !== "number" ||
    !Number.isInteger(candidatePoolSize) ||
    candidatePoolSize < 0 ||
    candidatePoolSize > 10
  ) {
    throw new Error("The video call configuration is invalid.");
  }

  const iceServers: RTCIceServer[] = payload.ice_servers.map((value) => {
    if (!isRecord(value) || !Array.isArray(value.urls)) {
      throw new Error("The video call ICE configuration is invalid.");
    }

    const urls: string[] = [];
    for (const url of value.urls) {
      if (
        typeof url !== "string" ||
        !/^(stun|stuns|turn|turns):/.test(url)
      ) {
        throw new Error("The video call ICE configuration is invalid.");
      }
      urls.push(url);
    }
    if (urls.length === 0) {
      throw new Error("The video call ICE configuration is invalid.");
    }

    const server: RTCIceServer = { urls };
    if (typeof value.username === "string") {
      server.username = value.username;
    }
    if (typeof value.credential === "string") {
      server.credential = value.credential;
    }
    return server;
  });

  return {
    enabled: payload.enabled,
    audio_enabled: payload.audio_enabled,
    video_enabled: payload.video_enabled,
    ice_servers: iceServers,
    ice_transport_policy: payload.ice_transport_policy,
    ice_candidate_pool_size: candidatePoolSize,
  };
}

function requestMediaConfiguration(
  socket: SessionSocket,
  sessionId: string,
  signal: AbortSignal,
): Promise<MediaConfiguration> {
  return new Promise((resolve, reject) => {
    let requestId: string | null = null;
    let settled = false;
    let unsubscribe = () => {};
    const timer = { id: 0 };

    const finish = (
      error: Error | null,
      configuration?: MediaConfiguration,
    ) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer.id);
      unsubscribe();
      signal.removeEventListener("abort", onAbort);
      if (error) reject(error);
      else if (configuration) resolve(configuration);
      else reject(new Error("Video call configuration is unavailable."));
    };

    const onAbort = () => {
      finish(new Error("Video call setup was cancelled."));
    };

    timer.id = window.setTimeout(() => {
      finish(new Error("Timed out while loading video call configuration."));
    }, 10_000);
    signal.addEventListener("abort", onAbort, { once: true });

    if (signal.aborted) {
      onAbort();
      return;
    }

    unsubscribe = socket.subscribe((message) => {
      if (
        message.session_id !== sessionId ||
        message.request_id !== requestId
      ) {
        return;
      }

      if (message.type === "webrtc.error") {
        const detail = message.payload.message;
        finish(
          new Error(
            typeof detail === "string"
              ? detail
              : "The server could not prepare this call.",
          ),
        );
        return;
      }

      if (message.type !== "webrtc.configuration") return;

      try {
        const configuration = readMediaConfiguration(
          message.payload,
          sessionId,
        );
        finish(null, configuration);
      } catch (error) {
        finish(
          error instanceof Error
            ? error
            : new Error("The video call configuration is invalid."),
        );
      }
    });

    try {
      requestId = socket.send("webrtc.configuration_request", {});
    } catch (error) {
      finish(
        error instanceof Error
          ? error
          : new Error("Unable to request video call configuration."),
      );
    }
  });
}

function normalizeMediaError(error: unknown): string {
  const name = isRecord(error) && typeof error.name === "string"
    ? error.name
    : "";

  if (name === "NotAllowedError" || name === "SecurityError") {
    return "Camera or microphone permission was denied. Allow access in your browser and try again.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No compatible camera or microphone was found.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "The camera or microphone is already in use by another application.";
  }
  if (name === "OverconstrainedError") {
    return "The selected camera or microphone is unavailable.";
  }

  return error instanceof Error
    ? error.message
    : "Unable to access the camera or microphone.";
}

function readCallState(
  payload: Record<string, unknown>,
  sessionId: string,
): CallState | null {
  if (
    payload.session_id !== sessionId ||
    typeof payload.call_id !== "string" ||
    typeof payload.status !== "string" ||
    !Array.isArray(payload.participants)
  ) {
    return null;
  }

  const participants: CallParticipant[] = [];
  for (const value of payload.participants) {
    if (
      !isRecord(value) ||
      typeof value.user_id !== "string" ||
      typeof value.ready !== "boolean" ||
      !isRecord(value.media) ||
      typeof value.media.user_id !== "string" ||
      typeof value.media.audio_enabled !== "boolean" ||
      typeof value.media.video_enabled !== "boolean" ||
      typeof value.media.screen_sharing !== "boolean"
    ) {
      return null;
    }
    participants.push({
      user_id: value.user_id,
      ready: value.ready,
      media: {
        user_id: value.media.user_id,
        audio_enabled: value.media.audio_enabled,
        video_enabled: value.media.video_enabled,
        screen_sharing: value.media.screen_sharing,
      },
    });
  }

  return {
    call_id: payload.call_id,
    negotiation_id:
      typeof payload.negotiation_id === "string"
        ? payload.negotiation_id
        : null,
    status: payload.status,
    initiator_id:
      typeof payload.initiator_id === "string"
        ? payload.initiator_id
        : null,
    end_reason:
      typeof payload.end_reason === "string"
        ? payload.end_reason
        : null,
    participants,
  };
}

function readDescription(
  value: unknown,
  expectedType: "offer" | "answer",
): RTCSessionDescriptionInit | null {
  if (
    !isRecord(value) ||
    value.type !== expectedType ||
    typeof value.sdp !== "string"
  ) {
    return null;
  }
  return { type: expectedType, sdp: value.sdp };
}

function readRemoteCandidate(value: unknown): RTCIceCandidateInit | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.candidate !== "string" ||
    (value.sdp_mid !== null && typeof value.sdp_mid !== "string") ||
    (value.sdp_mline_index !== null &&
      typeof value.sdp_mline_index !== "number") ||
    (value.username_fragment !== null &&
      typeof value.username_fragment !== "string")
  ) {
    return null;
  }
  return {
    candidate: value.candidate,
    sdpMid: value.sdp_mid,
    sdpMLineIndex: value.sdp_mline_index,
    usernameFragment: value.username_fragment,
  };
}

function describeConnectionState(
  state: RTCPeerConnectionState,
): CallStatus {
  if (state === "connected") return "connected";
  if (state === "failed" || state === "disconnected") return "reconnecting";
  return "connecting";
}

export function useWebRTCCall({
  sessionId,
  userId,
  socket,
}: UseWebRTCCallOptions) {
  const [status, setStatus] = useState<CallStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [callState, setCallState] = useState<CallState | null>(null);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [videoEnabled, setVideoEnabled] = useState(false);

  const generationRef = useRef(0);
  const connectionRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const callIdRef = useRef<string | null>(null);
  const negotiationIdRef = useRef<string | null>(null);
  const offerSentRef = useRef<string | null>(null);
  const restartAttemptedRef = useRef(false);
  const callStateRef = useRef<CallState | null>(null);
  const pendingCandidatesRef = useRef<
    Array<{ negotiationId: string; candidate: RTCIceCandidateInit }>
  >([]);
  const onMessageRef = useRef<(message: SessionSocketMessage) => void>(() => {});
  const configurationAbortRef = useRef<AbortController | null>(null);

  const cleanup = useCallback((signalHangup: boolean) => {
    generationRef.current += 1;
    configurationAbortRef.current?.abort();
    configurationAbortRef.current = null;
    const callId = callIdRef.current;
    if (signalHangup && callId && socket.isConnected()) {
      try {
        socket.send("webrtc.hangup", { call_id: callId });
      } catch {
        setError("Unable to notify the other participant that you left the call.");
      }
    }

    const connection = connectionRef.current;
    connectionRef.current = null;
    if (connection) {
      connection.onicecandidate = null;
      connection.ontrack = null;
      connection.onconnectionstatechange = null;
      connection.oniceconnectionstatechange = null;
      connection.onsignalingstatechange = null;
      connection.close();
    }

    const local = localStreamRef.current;
    localStreamRef.current = null;
    local?.getTracks().forEach((track) => track.stop());

    remoteStreamRef.current?.getTracks().forEach((track) => track.stop());
    remoteStreamRef.current = null;
    callIdRef.current = null;
    negotiationIdRef.current = null;
    offerSentRef.current = null;
    restartAttemptedRef.current = false;
    callStateRef.current = null;
    pendingCandidatesRef.current = [];
    configurationAbortRef.current = null;
    setLocalStream(null);
    setRemoteStream(null);
    setCallState(null);
    setAudioEnabled(false);
    setVideoEnabled(false);
  }, [socket]);

  const sendConnectionState = useCallback(() => {
    const connection = connectionRef.current;
    const callId = callIdRef.current;
    const negotiationId = negotiationIdRef.current;
    if (!connection || !callId || !negotiationId || !socket.isConnected()) return;

    try {
      socket.send("webrtc.connection_state", {
        call_id: callId,
        negotiation_id: negotiationId,
        connection_state: connection.connectionState,
        ice_connection_state: connection.iceConnectionState,
        ice_gathering_state: connection.iceGatheringState,
        signaling_state: connection.signalingState,
      });
    } catch (sendError) {
      setError(
        sendError instanceof Error
          ? sendError.message
          : "Unable to update call connection state.",
      );
    }
  }, [socket]);

  const sendIceCandidate = useCallback(
    (candidate: RTCIceCandidate | null) => {
      const callId = callIdRef.current;
      const negotiationId = negotiationIdRef.current;
      if (!callId || !negotiationId || !socket.isConnected()) return;

      const value = candidate?.toJSON();
      try {
        socket.send("webrtc.ice_candidate", {
          call_id: callId,
          negotiation_id: negotiationId,
          candidate: value
            ? {
                candidate: value.candidate ?? "",
                sdp_mid: value.sdpMid ?? null,
                sdp_mline_index: value.sdpMLineIndex ?? null,
                username_fragment: value.usernameFragment ?? null,
              }
            : null,
        });
      } catch (sendError) {
        setError(
          sendError instanceof Error
            ? sendError.message
            : "Unable to send a network candidate.",
        );
      }
    },
    [socket],
  );

  const drainCandidates = useCallback(async (
    connection: RTCPeerConnection,
    negotiationId: string,
  ) => {
    const queued = pendingCandidatesRef.current;
    pendingCandidatesRef.current = [];
    for (const item of queued) {
      if (item.negotiationId !== negotiationId) continue;
      await connection.addIceCandidate(item.candidate);
    }
  }, []);

  const sendOffer = useCallback(async (
    connection: RTCPeerConnection,
    callId: string,
    iceRestart = false,
  ) => {
    if (!iceRestart && offerSentRef.current === callId) return;
    if (iceRestart && restartAttemptedRef.current) return;
    const generation = generationRef.current;
    if (iceRestart) restartAttemptedRef.current = true;
    const negotiationId = crypto.randomUUID();
    negotiationIdRef.current = negotiationId;
    if (!iceRestart) offerSentRef.current = callId;

    const offer = await connection.createOffer(
      iceRestart ? { iceRestart: true } : undefined,
    );
    if (
      generation !== generationRef.current ||
      connectionRef.current !== connection
    ) {
      return;
    }
    await connection.setLocalDescription(offer);
    if (
      generation !== generationRef.current ||
      connectionRef.current !== connection
    ) {
      return;
    }
    if (!connection.localDescription?.sdp) {
      throw new Error("Unable to create the call offer.");
    }
    socket.send("webrtc.offer", {
      call_id: callId,
      negotiation_id: negotiationId,
      description: {
        type: "offer",
        sdp: connection.localDescription.sdp,
      },
      ice_restart: iceRestart,
    });
  }, [socket]);

  const processMessage = useCallback(async (
    message: SessionSocketMessage,
  ): Promise<void> => {
    if (message.session_id !== sessionId) return;

    if (message.type === "webrtc.call_state") {
      const nextState = readCallState(message.payload, sessionId);
      if (!nextState) return;
      callIdRef.current = nextState.call_id;
      callStateRef.current = nextState;
      setCallState(nextState);

      if (nextState.status === "ended" || nextState.status === "failed") {
        cleanup(false);
        setStatus("ended");
        return;
      }

      const readyParticipants = nextState.participants.filter(
        (participant) => participant.ready,
      );
      if (readyParticipants.length < 2) {
        setStatus("waiting");
        return;
      }

      if (nextState.status === "connected") {
        restartAttemptedRef.current = false;
        setStatus("connected");
        return;
      }

      if (
        nextState.status === "disconnected" ||
        nextState.status === "reconnecting"
      ) {
        setStatus("reconnecting");
      }

      const connection = connectionRef.current;
      if (
        connection &&
        nextState.initiator_id === userId &&
        offerSentRef.current !== nextState.call_id
      ) {
        setStatus("connecting");
        await sendOffer(connection, nextState.call_id);
      }
      return;
    }

    if (message.type === "webrtc.media_state") {
      const callId = message.payload.call_id;
      if (typeof callId !== "string" || callId !== callIdRef.current) return;
      setCallState((current) => {
        if (!current || current.call_id !== callId) return current;
        const media = message.payload.participants;
        if (!Array.isArray(media)) return current;
        const nextParticipants = current.participants.map((participant) => {
          const update = media.find(
            (entry) => isRecord(entry) && entry.user_id === participant.user_id,
          );
          if (!isRecord(update)) return participant;
          return {
            ...participant,
            media: {
              user_id: participant.user_id,
              audio_enabled: update.audio_enabled === true,
              video_enabled: update.video_enabled === true,
              screen_sharing: update.screen_sharing === true,
            },
          };
        });
        return { ...current, participants: nextParticipants };
      });
      return;
    }

    if (message.type === "webrtc.error") {
      const messageCallId = message.payload.call_id;
      if (
        typeof messageCallId === "string" &&
        callIdRef.current &&
        messageCallId !== callIdRef.current
      ) {
        return;
      }
      if (typeof message.payload.message === "string") {
        setError(message.payload.message);
      } else {
        setError("The server could not complete the video call action.");
      }
      return;
    }

    if (message.type === "webrtc.offer") {
      const connection = connectionRef.current;
      const callId = message.payload.call_id;
      const negotiationId = message.payload.negotiation_id;
      const description = readDescription(
        message.payload.description,
        "offer",
      );
      if (
        !connection ||
        typeof callId !== "string" ||
        typeof negotiationId !== "string" ||
        !description ||
        (callIdRef.current && callIdRef.current !== callId)
      ) {
        return;
      }

      const generation = generationRef.current;
      callIdRef.current = callId;
      negotiationIdRef.current = negotiationId;
      await connection.setRemoteDescription(description);
      if (
        generation !== generationRef.current ||
        connectionRef.current !== connection
      ) {
        return;
      }
      await drainCandidates(connection, negotiationId);
      const answer = await connection.createAnswer();
      if (
        generation !== generationRef.current ||
        connectionRef.current !== connection
      ) {
        return;
      }
      await connection.setLocalDescription(answer);
      if (
        generation !== generationRef.current ||
        connectionRef.current !== connection
      ) {
        return;
      }
      if (!connection.localDescription?.sdp) {
        throw new Error("Unable to create the call answer.");
      }
      socket.send("webrtc.answer", {
        call_id: callId,
        negotiation_id: negotiationId,
        description: {
          type: "answer",
          sdp: connection.localDescription.sdp,
        },
      });
      setStatus("connecting");
      sendConnectionState();
      return;
    }

    if (message.type === "webrtc.answer") {
      const connection = connectionRef.current;
      const callId = message.payload.call_id;
      const negotiationId = message.payload.negotiation_id;
      const description = readDescription(
        message.payload.description,
        "answer",
      );
      if (
        !connection ||
        typeof callId !== "string" ||
        callId !== callIdRef.current ||
        typeof negotiationId !== "string" ||
        negotiationId !== negotiationIdRef.current ||
        !description
      ) {
        return;
      }
      const generation = generationRef.current;
      await connection.setRemoteDescription(description);
      if (
        generation !== generationRef.current ||
        connectionRef.current !== connection
      ) {
        return;
      }
      await drainCandidates(connection, negotiationId);
      sendConnectionState();
      return;
    }

    if (message.type === "webrtc.ice_candidate") {
      const callId = message.payload.call_id;
      const negotiationId = message.payload.negotiation_id;
      if (
        typeof callId !== "string" ||
        callId !== callIdRef.current ||
        typeof negotiationId !== "string" ||
        negotiationId !== negotiationIdRef.current
      ) {
        return;
      }
      const candidate = readRemoteCandidate(message.payload.candidate);
      if (!candidate) return;
      const connection = connectionRef.current;
      if (!connection?.remoteDescription) {
        pendingCandidatesRef.current.push({
          negotiationId,
          candidate,
        });
        return;
      }
      await connection.addIceCandidate(candidate);
    }
  }, [
    cleanup,
    drainCandidates,
    sendConnectionState,
    sendOffer,
    sessionId,
    socket,
    userId,
  ]);

  useEffect(() => {
    onMessageRef.current = (message) => {
      void processMessage(message).catch((error: unknown) => {
        setError(
          error instanceof Error
            ? error.message
            : "Unable to process a video call signal.",
        );
      });
    };
  }, [processMessage]);

  useEffect(() => {
    const unsubscribe = socket.subscribe((message) => {
      onMessageRef.current(message);
    });
    return unsubscribe;
  }, [socket]);

  const startCall = useCallback(async () => {
    if (!socket.isConnected()) {
      setError("Reconnect to the session before starting a call.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus("unavailable");
      setError("This browser does not support camera and microphone access.");
      return;
    }

    cleanup(false);
    const generation = generationRef.current;
    setError(null);
    setStatus("requesting");

    try {
      const configurationAbort = new AbortController();
      configurationAbortRef.current = configurationAbort;
      const configPromise = requestMediaConfiguration(
        socket,
        sessionId,
        configurationAbort.signal,
      );
      const config = await configPromise;
      configurationAbortRef.current = null;
      if (generation !== generationRef.current) return;
      if (!config.enabled || (!config.audio_enabled && !config.video_enabled)) {
        throw new Error("Video calling is disabled for this session.");
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: config.audio_enabled
            ? {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : false,
          video: config.video_enabled
            ? { facingMode: "user" }
            : false,
        });
      } catch (mediaError) {
        if (!config.audio_enabled || !config.video_enabled) {
          throw mediaError;
        }
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
        } catch {
          throw mediaError;
        }
      }

      if (generation !== generationRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const audioTracks = stream.getAudioTracks();
      const videoTracks = stream.getVideoTracks();
      const connection = new RTCPeerConnection({
        iceServers: config.ice_servers,
        iceTransportPolicy: config.ice_transport_policy,
        iceCandidatePoolSize: config.ice_candidate_pool_size,
      });
      const remote = new MediaStream();
      localStreamRef.current = stream;
      remoteStreamRef.current = remote;
      connectionRef.current = connection;
      stream.getTracks().forEach((track) => {
        connection.addTrack(track, stream);
      });

      connection.ontrack = (event) => {
        const incoming = event.streams[0];
        if (!incoming) {
          remote.addTrack(event.track);
        } else {
          incoming.getTracks().forEach((track) => {
            if (!remote.getTracks().some((existing) => existing.id === track.id)) {
              remote.addTrack(track);
            }
          });
        }
        setRemoteStream(remote);
      };
      connection.onicecandidate = (event) => sendIceCandidate(event.candidate);
      connection.onconnectionstatechange = () => {
        setStatus(describeConnectionState(connection.connectionState));
        if (connection.connectionState === "connected") {
          restartAttemptedRef.current = false;
        }
        sendConnectionState();
      };
      connection.oniceconnectionstatechange = () => {
        if (
          connection.iceConnectionState === "failed" &&
          callStateRef.current?.initiator_id === userId &&
          callStateRef.current.call_id === callIdRef.current
        ) {
          const callId = callIdRef.current;
          if (callId) {
            void sendOffer(connection, callId, true).catch((restartError: unknown) => {
              setError(
                restartError instanceof Error
                  ? restartError.message
                  : "Unable to reconnect the video call.",
              );
            });
          }
        }
        sendConnectionState();
      };
      connection.onsignalingstatechange = sendConnectionState;

      setLocalStream(stream);
      setRemoteStream(null);
      setAudioEnabled(audioTracks.length > 0);
      setVideoEnabled(videoTracks.length > 0);
      setStatus("waiting");
      socket.send("webrtc.ready", {
        audio_enabled: audioTracks.length > 0,
        video_enabled: videoTracks.length > 0,
      });
    } catch (startError) {
      if (generation !== generationRef.current) return;
      cleanup(false);
      setStatus("unavailable");
      setError(normalizeMediaError(startError));
    }
  }, [
    cleanup,
    sendConnectionState,
    sendIceCandidate,
    sendOffer,
    sessionId,
    socket,
    userId,
  ]);

  const hangUp = useCallback(() => {
    cleanup(true);
    setError(null);
    setStatus("ended");
  }, [cleanup]);

  const setMicrophone = useCallback((enabled: boolean) => {
    const stream = localStreamRef.current;
    const callId = callIdRef.current;
    const track = stream?.getAudioTracks()[0];
    if (!track || !callId) return;
    const previous = track.enabled;
    track.enabled = enabled;
    try {
      socket.send("media.microphone_update", {
        call_id: callId,
        enabled,
      });
      setAudioEnabled(enabled);
      setError(null);
    } catch (toggleError) {
      track.enabled = previous;
      setError(
        toggleError instanceof Error
          ? toggleError.message
          : "Unable to update microphone state.",
      );
    }
  }, [socket]);

  const setCamera = useCallback((enabled: boolean) => {
    const stream = localStreamRef.current;
    const callId = callIdRef.current;
    const track = stream?.getVideoTracks()[0];
    if (!track || !callId) return;
    const previous = track.enabled;
    track.enabled = enabled;
    try {
      socket.send("media.camera_update", {
        call_id: callId,
        enabled,
      });
      setVideoEnabled(enabled);
      setError(null);
    } catch (toggleError) {
      track.enabled = previous;
      setError(
        toggleError instanceof Error
          ? toggleError.message
          : "Unable to update camera state.",
      );
    }
  }, [socket]);

  useEffect(() => () => cleanup(false), [cleanup]);

  const remoteParticipant =
    callState?.participants.find(
      (participant) => participant.user_id !== userId,
    ) ?? null;

  return {
    status,
    error,
    localStream,
    remoteStream,
    callState,
    remoteParticipant,
    audioEnabled,
    videoEnabled,
    startCall,
    hangUp,
    setMicrophone,
    setCamera,
  };
}

export default useWebRTCCall;
