import { act, renderHook, waitFor } from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import type {
  SessionSocket,
  SessionSocketMessage,
} from "../services/realtime/sessionSocket";
import { useWebRTCCall } from "./useWebRTCCall";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const STUDENT_ID = "22222222-2222-4222-8222-222222222222";
const MENTOR_ID = "33333333-3333-4333-8333-333333333333";
const CALL_ID = "44444444-4444-4444-8444-444444444444";
const NEGOTIATION_ID = "55555555-5555-4555-8555-555555555555";

class MockSessionSocket {
  private listeners = new Set<
    (message: SessionSocketMessage) => void
  >();

  isConnected = vi.fn(() => true);

  send = vi.fn(
    (
      _type: string,
      payload: Record<string, unknown> = {},
      requestId = crypto.randomUUID(),
    ) => {
      void payload;
      return requestId;
    },
  );

  subscribe = vi.fn(
    (listener: (message: SessionSocketMessage) => void) => {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    },
  );

  emit(
    type: string,
    payload: Record<string, unknown>,
    requestId: string | null = null,
  ): void {
    const message: SessionSocketMessage = {
      version: "1.0",
      id: crypto.randomUUID(),
      type,
      session_id: SESSION_ID,
      sender_id: MENTOR_ID,
      request_id: requestId,
      timestamp: new Date().toISOString(),
      payload,
    };
    for (const listener of [...this.listeners]) listener(message);
  }

  asSocket(): SessionSocket {
    return this as unknown as SessionSocket;
  }
}

class MockPeerConnection {
  connectionState: RTCPeerConnectionState = "new";
  iceConnectionState: RTCIceConnectionState = "new";
  iceGatheringState: RTCIceGatheringState = "new";
  signalingState: RTCSignalingState = "stable";
  localDescription: RTCLocalSessionDescriptionInit | null = null;
  remoteDescription: RTCSessionDescriptionInit | null = null;
  onicecandidate: ((event: RTCPeerConnectionIceEvent) => void) | null = null;
  ontrack: ((event: RTCTrackEvent) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  oniceconnectionstatechange: (() => void) | null = null;
  onsignalingstatechange: (() => void) | null = null;

  addTrack = vi.fn(() => ({} as RTCRtpSender));
  createOffer = vi.fn(async () => ({ type: "offer" as const, sdp: "offer-sdp" }));
  createAnswer = vi.fn(async () => ({ type: "answer" as const, sdp: "answer-sdp" }));
  setLocalDescription = vi.fn(async (description?: RTCLocalSessionDescriptionInit) => {
    this.localDescription = description ?? null;
  });
  setRemoteDescription = vi.fn(async (description: RTCSessionDescriptionInit) => {
    this.remoteDescription = description;
  });
  addIceCandidate = vi.fn(async () => {});
  close = vi.fn(() => {
    this.connectionState = "closed";
  });
}

function makeTrack(kind: "audio" | "video") {
  return {
    id: `${kind}-track`,
    kind,
    enabled: true,
    stop: vi.fn(),
  } as unknown as MediaStreamTrack;
}

function makeStream() {
  const audio = makeTrack("audio");
  const video = makeTrack("video");
  const tracks = [audio, video];
  const stream = {
    getTracks: () => tracks,
    getAudioTracks: () => [audio],
    getVideoTracks: () => [video],
  } as unknown as MediaStream;
  return { stream, audio, video };
}

class MockMediaStream {
  private tracks: MediaStreamTrack[] = [];

  getTracks() {
    return this.tracks;
  }

  addTrack(track: MediaStreamTrack) {
    this.tracks.push(track);
  }
}

const configuration = {
  session_id: SESSION_ID,
  enabled: true,
  audio_enabled: true,
  video_enabled: true,
  ice_servers: [{ urls: ["stun:stun.example.test:3478"] }],
  ice_transport_policy: "all",
  ice_candidate_pool_size: 2,
};

function callState(initiatorId: string) {
  return {
    session_id: SESSION_ID,
    call_id: CALL_ID,
    negotiation_id: null,
    status: "connecting",
    initiator_id: initiatorId,
    participants: [
      {
        user_id: STUDENT_ID,
        ready: true,
        media: {
          user_id: STUDENT_ID,
          audio_enabled: true,
          video_enabled: true,
          screen_sharing: false,
        },
      },
      {
        user_id: MENTOR_ID,
        ready: true,
        media: {
          user_id: MENTOR_ID,
          audio_enabled: true,
          video_enabled: true,
          screen_sharing: false,
        },
      },
    ],
  };
}

describe("useWebRTCCall", () => {
  let socket: MockSessionSocket;
  let stream: ReturnType<typeof makeStream>;
  let getUserMedia: ReturnType<typeof vi.fn>;
  let peerConnection: MockPeerConnection;

  beforeEach(() => {
    socket = new MockSessionSocket();
    stream = makeStream();
    getUserMedia = vi.fn().mockResolvedValue(stream.stream);
    peerConnection = new MockPeerConnection();
    vi.stubGlobal("RTCPeerConnection", class {
      constructor() {
        return peerConnection;
      }
    });
    vi.stubGlobal("MediaStream", MockMediaStream);
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("does not request media until the user starts a call", () => {
    renderHook(() =>
      useWebRTCCall({
        sessionId: SESSION_ID,
        userId: STUDENT_ID,
        socket: socket.asSocket(),
      }),
    );

    expect(getUserMedia).not.toHaveBeenCalled();
    expect(socket.send).not.toHaveBeenCalled();
  });

  it("uses the authorized signaling flow and cleans up local media", async () => {
    const { result, unmount } = renderHook(() =>
      useWebRTCCall({
        sessionId: SESSION_ID,
        userId: STUDENT_ID,
        socket: socket.asSocket(),
      }),
    );
    let start = Promise.resolve();

    act(() => {
      start = result.current.startCall();
    });
    await waitFor(() => {
      expect(socket.send).toHaveBeenCalledWith(
        "webrtc.configuration_request",
        {},
      );
    });

    const requestId = socket.send.mock.results[0]?.value;
    expect(typeof requestId).toBe("string");
    act(() => {
      socket.emit(
        "webrtc.configuration",
        configuration,
        requestId,
      );
    });
    await act(async () => start);
    expect(result.current.error).toBeNull();

    expect(getUserMedia).toHaveBeenCalledWith({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: { facingMode: "user" },
    });
    expect(socket.send).toHaveBeenCalledWith(
      "webrtc.ready",
      { audio_enabled: true, video_enabled: true },
    );

    act(() => {
      socket.emit("webrtc.call_state", callState(MENTOR_ID));
    });
    let releaseRemoteDescription = () => {};
    const remoteDescriptionGate = new Promise<void>((resolve) => {
      releaseRemoteDescription = resolve;
    });
    peerConnection.setRemoteDescription.mockImplementation(async (description) => {
      await remoteDescriptionGate;
      peerConnection.remoteDescription = description;
    });
    act(() => {
      socket.emit("webrtc.offer", {
        call_id: CALL_ID,
        negotiation_id: NEGOTIATION_ID,
        description: { type: "offer", sdp: "remote-offer-sdp" },
      });
    });
    await waitFor(() => {
      expect(peerConnection.setRemoteDescription).toHaveBeenCalledOnce();
    });
    act(() => {
      socket.emit("webrtc.ice_candidate", {
        call_id: CALL_ID,
        negotiation_id: NEGOTIATION_ID,
        candidate: {
          candidate: "candidate:1 1 UDP 1 192.0.2.1 5000 typ host",
          sdp_mid: "0",
          sdp_mline_index: 0,
          username_fragment: null,
        },
      });
    });
    expect(peerConnection.addIceCandidate).not.toHaveBeenCalled();
    releaseRemoteDescription();
    await waitFor(() => {
      expect(socket.send).toHaveBeenCalledWith(
        "webrtc.answer",
        {
          call_id: CALL_ID,
          negotiation_id: NEGOTIATION_ID,
          description: { type: "answer", sdp: "answer-sdp" },
        },
      );
    });
    expect(peerConnection.addIceCandidate).toHaveBeenCalledWith({
      candidate: "candidate:1 1 UDP 1 192.0.2.1 5000 typ host",
      sdpMid: "0",
      sdpMLineIndex: 0,
      usernameFragment: null,
    });

    unmount();
    expect(stream.audio.stop).toHaveBeenCalledOnce();
    expect(stream.video.stop).toHaveBeenCalledOnce();
    expect(peerConnection.close).toHaveBeenCalledOnce();
    expect(socket.subscribe).toHaveBeenCalled();
  });
});
