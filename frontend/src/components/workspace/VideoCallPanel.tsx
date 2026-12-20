import { useEffect, useRef } from "react";
import {
  Camera,
  CameraOff,
  Loader2,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Video,
  Wifi,
} from "lucide-react";

import type {
  SessionWorkspaceData,
} from "../../hooks/useSessionWorkspace";
import { useWebRTCCall } from "../../hooks/useWebRTCCall";
import { WEBSOCKET_CONFIG } from "../../config/websocket";
import { Button } from "../ui/Button";

interface VideoCallPanelProps {
  workspace: SessionWorkspaceData;
}

function MediaTile({
  label,
  stream,
  muted = false,
  emptyLabel,
}: {
  label: string;
  stream: MediaStream | null;
  muted?: boolean;
  emptyLabel: string;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className="relative aspect-video min-w-0 overflow-hidden rounded-xl bg-zinc-950">
      {stream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={muted}
          aria-label={`${label} video`}
          className="size-full object-cover"
        />
      ) : (
        <div className="flex size-full items-center justify-center px-3 text-center text-xs text-zinc-300">
          {emptyLabel}
        </div>
      )}
      <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-2 py-1 text-xs text-white">
        {label}
      </span>
    </div>
  );
}

function ActiveVideoCall({
  workspace,
}: VideoCallPanelProps) {
  const socket = workspace.socket;
  if (!socket) return null;

  return (
    <CallControls
      key={`${workspace.sessionId}:${workspace.userId}`}
      workspace={workspace}
      socket={socket}
    />
  );
}

function CallControls({
  workspace,
  socket,
}: VideoCallPanelProps & {
  socket: NonNullable<SessionWorkspaceData["socket"]>;
}) {
  const call = useWebRTCCall({
    sessionId: workspace.sessionId ?? "",
    userId: workspace.userId,
    socket,
  });

  const remoteName =
    workspace.participants.find(
      (participant) => participant.userId === call.remoteParticipant?.user_id,
    )?.fullName ?? "Other participant";
  const hasCall = Boolean(call.localStream);
  const hasAudioTrack = Boolean(call.localStream?.getAudioTracks().length);
  const hasVideoTrack = Boolean(call.localStream?.getVideoTracks().length);
  const statusText = {
    idle: "Start a call when you are ready.",
    requesting: "Preparing your camera and microphone...",
    waiting: call.callState?.participants.length === 2
      ? "Waiting for the other participant..."
      : "Waiting for the other participant to join the call.",
    connecting: "Connecting call...",
    connected: "Call connected",
    reconnecting: "Call connection interrupted. Trying to reconnect...",
    ended: "Call ended.",
    unavailable: "Call is unavailable. Check your camera and microphone permissions.",
  }[call.status];

  return (
    <section
      aria-label="Video call"
      className="min-w-0 rounded-2xl border border-border bg-surface p-4"
    >
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Video aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <h2 className="truncate font-semibold">Video call</h2>
        </div>
        <span
          className="inline-flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground"
          role="status"
        >
          <Wifi aria-hidden="true" className="size-3.5" />
          {call.status === "connected" ? "Connected" : "Private session"}
        </span>
      </header>

      <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        <MediaTile
          label={`${workspace.user?.full_name ?? "You"} (you)`}
          stream={call.videoEnabled ? call.localStream : null}
          muted
          emptyLabel={
            call.status === "requesting"
              ? "Waiting for media permission"
              : hasCall && !hasVideoTrack
                ? "Audio-only call"
                : "Your camera is off"
          }
        />
        <MediaTile
          label={remoteName}
          stream={
            call.remoteParticipant?.media.video_enabled
              ? call.remoteStream
              : null
          }
          emptyLabel={
            call.status === "waiting"
              ? "Waiting for the other participant"
              : call.remoteParticipant &&
                  !call.remoteParticipant.media.video_enabled
                ? "The other participant's camera is off"
                : "Remote video will appear here"
          }
        />
      </div>

      <p
        role={call.error ? "alert" : "status"}
        className={`mt-3 break-words text-xs leading-relaxed ${
          call.error ? "text-danger" : "text-muted-foreground"
        }`}
      >
        {call.error ?? statusText}
      </p>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        {!hasCall ? (
          <Button
            type="button"
            disabled={call.status === "requesting"}
            isLoading={call.status === "requesting"}
            loadingText="Joining call..."
            leftIcon={<Phone />}
            onClick={() => void call.startCall()}
          >
            {call.status === "ended" || call.status === "unavailable"
              ? "Try again"
              : "Join call"}
          </Button>
        ) : (
          <>
            <Button
              type="button"
              variant={call.audioEnabled ? "secondary" : "destructive"}
              size="icon"
              aria-label={call.audioEnabled ? "Mute microphone" : "Unmute microphone"}
              title={
                hasAudioTrack
                  ? call.audioEnabled
                    ? "Mute microphone"
                    : "Unmute microphone"
                  : "Microphone unavailable"
              }
              disabled={!hasAudioTrack || !call.callState}
              onClick={() => call.setMicrophone(!call.audioEnabled)}
            >
              {call.audioEnabled ? <Mic /> : <MicOff />}
            </Button>
            <Button
              type="button"
              variant={call.videoEnabled ? "secondary" : "destructive"}
              size="icon"
              aria-label={call.videoEnabled ? "Turn camera off" : "Turn camera on"}
              title={
                hasVideoTrack
                  ? call.videoEnabled
                    ? "Turn camera off"
                    : "Turn camera on"
                  : "Camera unavailable in this call"
              }
              disabled={!hasVideoTrack || !call.callState}
              onClick={() => call.setCamera(!call.videoEnabled)}
            >
              {call.videoEnabled ? <Camera /> : <CameraOff />}
            </Button>
            <Button
              type="button"
              variant="destructive"
              leftIcon={<PhoneOff />}
              onClick={call.hangUp}
            >
              Leave call
            </Button>
          </>
        )}
      </div>
      {call.status === "connecting" || call.status === "reconnecting" ? (
        <p className="sr-only">
          <Loader2 aria-hidden="true" className="animate-spin" />
          Establishing call connection
        </p>
      ) : null}
    </section>
  );
}

export function VideoCallPanel({ workspace }: VideoCallPanelProps) {
  if (!WEBSOCKET_CONFIG.FEATURES.VIDEO_CALL) {
    return (
      <section
        aria-label="Video call"
        className="rounded-2xl border border-border bg-surface p-4"
      >
        <div className="mb-3 flex items-center gap-2">
          <Video aria-hidden="true" className="size-5 text-primary" />
          <h2 className="font-semibold">Video call</h2>
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          Video calling is disabled by the application configuration.
        </p>
      </section>
    );
  }

  if (!workspace.canUseVideo) {
    return (
      <section
        aria-label="Video call"
        className="rounded-2xl border border-border bg-surface p-4"
      >
        <div className="mb-3 flex items-center gap-2">
          <Video aria-hidden="true" className="size-5 text-primary" />
          <h2 className="font-semibold">Video call</h2>
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {workspace.isTerminal
            ? "Calls are unavailable because this session has ended."
            : workspace.isLive && workspace.isJoined
              ? "Video calling is unavailable for your current session permissions."
              : "Join the live session to start a call."}
        </p>
      </section>
    );
  }

  if (!workspace.isConnected || !workspace.socket) {
    return (
      <section
        aria-label="Video call"
        className="rounded-2xl border border-border bg-surface p-4"
      >
        <div className="mb-3 flex items-center gap-2">
          <Video aria-hidden="true" className="size-5 text-primary" />
          <h2 className="font-semibold">Video call</h2>
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          Reconnect to the session before starting a call.
        </p>
      </section>
    );
  }

  return <ActiveVideoCall workspace={workspace} />;
}

export default VideoCallPanel;
