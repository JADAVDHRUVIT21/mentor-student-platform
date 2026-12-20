
import { lazy, Suspense } from "react";

import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  WifiOff,
  ArrowLeft,
} from "lucide-react";

import {
  Navigate,
  useNavigate,
  useParams,
} from "react-router-dom";

import {
  useAuthStore,
  selectUser,
  selectAuthStatus,
} from "../../stores/authStore";

import {
  APP_ROUTES,
} from "../../config/navigation";

import {
  normalizeApiError,
} from "../../utils/apiError";

import useSessionWorkspace from "../../hooks/useSessionWorkspace";

import WorkspaceHeader from "../../components/workspace/WorkspaceHeader";
import ParticipantPanel from "../../components/workspace/ParticipantPanel";
import WaitingRoom from "../../components/workspace/WaitingRoom";
import WorkspaceToolbar from "../../components/workspace/WorkspaceToolbar";
import ChatPanel from "../../components/chat/ChatPanel";
import VideoCallPanel from "../../components/workspace/VideoCallPanel";

const EditorPanel = lazy(
  () => import("../../components/editor/EditorPanel"),
);

export function SessionWorkspacePageSkeleton() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background text-foreground">
      <div className="flex flex-col items-center gap-4">
        <div className="rounded-3xl border border-border bg-surface p-5">
          <Loader2 className="h-9 w-9 animate-spin text-primary" />
        </div>

        <p className="text-sm text-muted-foreground">
          Loading session workspace...
        </p>
      </div>
    </div>
  );
}

function SessionWorkspaceContent({
  sessionId,
}: {
  sessionId: string;
}) {
  const navigate = useNavigate();

  const workspace =
    useSessionWorkspace(sessionId);

  const {
    session,
    isMentor,
    isLoading,
    isError,
    error,
    isLive,
    isTerminal,
    isJoined,
    isConnected,
    isBusy,
    connectionStatus,
    connectionError,
    actionError,
    leaveWorkspace,
    refreshWorkspace,
    reconnectWorkspace,
    clearErrors,
  } = workspace;

  const sessionsPath = isMentor
    ? APP_ROUTES.MENTOR.SESSIONS
    : APP_ROUTES.STUDENT.SESSIONS;

  const handleLeave = () => {
    if (isBusy) return;

    if (
      isJoined &&
      !isTerminal &&
      !window.confirm(
        "Leave this workspace? You can rejoin while the session is available.",
      )
    ) {
      return;
    }

    leaveWorkspace();

    navigate(sessionsPath, {
      replace: true,
    });
  };

  if (isLoading) {
    return <SessionWorkspacePageSkeleton />;
  }

  if (!session && isError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
        <section className="w-full max-w-md space-y-5 rounded-3xl border border-border bg-surface p-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-danger-soft text-danger">
            <AlertCircle className="h-8 w-8" />
          </div>

          <h1 className="text-xl font-semibold">
            Unable to load session
          </h1>

          <p className="text-sm text-muted-foreground">
            {error
              ? normalizeApiError(error).message
              : "Session information is unavailable."}
          </p>

          <button
            type="button"
            onClick={() => {
              void refreshWorkspace();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-primary-foreground"
          >
            <RefreshCw className="h-4 w-4" />
            Try again
          </button>

          <button
            type="button"
            onClick={handleLeave}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-border px-4 py-3"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to sessions
          </button>
        </section>
      </div>
    );
  }

  if (!session) {
    return <SessionWorkspacePageSkeleton />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <WorkspaceHeader
        workspace={workspace}
        onBack={handleLeave}
      />

      <main className="mx-auto w-full max-w-[1800px] min-w-0 flex-1 space-y-4 p-3 sm:p-4 lg:p-6">
        {(connectionError ||
          actionError ||
          isError) && (
          <div
            role="alert"
            className="flex flex-wrap items-start gap-3 rounded-2xl border border-danger/20 bg-danger-soft p-4 text-danger"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />

            <p className="flex-1 text-sm">
              {actionError ??
                connectionError ??
                (error
                  ? normalizeApiError(error).message
                  : "Unable to refresh session.")}
            </p>

            <button
              type="button"
              onClick={clearErrors}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {isTerminal ? (
          <section className="flex min-h-[450px] items-center justify-center rounded-3xl border border-border bg-surface p-8 text-center">
            <div className="max-w-md space-y-5">
              <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-primary-soft text-primary">
                <CheckCircle2 className="h-10 w-10" />
              </div>

              <h2 className="text-2xl font-semibold">
                Session {session.status}
              </h2>

              <p className="text-sm text-muted-foreground">
                This session is no longer active.
                You can review its details from
                your sessions page.
              </p>

              <button
                type="button"
                onClick={handleLeave}
                className="rounded-xl bg-primary px-6 py-3 font-medium text-primary-foreground"
              >
                Back to sessions
              </button>
            </div>
          </section>
        ) : (
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
            <div className="min-w-0 space-y-4">
              {!isLive ||
              !isJoined ||
              !isConnected ? (
                <WaitingRoom workspace={workspace} />
              ) : (
                <Suspense
                  fallback={
                    <section
                      aria-label="Loading code editor"
                      className="flex min-h-[450px] items-center justify-center rounded-3xl border border-border bg-surface"
                    >
                      <div className="flex items-center gap-3 text-sm text-muted-foreground">
                        <Loader2 className="h-5 w-5 animate-spin" />
                        Loading editor...
                      </div>
                    </section>
                  }
                >
                  <EditorPanel workspace={workspace} />
                </Suspense>
              )}

              {isJoined &&
                !isConnected &&
                connectionStatus !== "idle" && (
                  <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-4">
                    <WifiOff className="h-5 w-5 text-muted-foreground" />

                    <p className="flex-1 text-sm">
                      {connectionStatus === "connecting" ||
                      connectionStatus === "authenticating" ||
                      connectionStatus === "reconnecting"
                        ? "Establishing live connection..."
                        : "Live connection is unavailable."}
                    </p>

                    <button
                      type="button"
                      disabled={
                        isBusy ||
                        connectionStatus === "connecting" ||
                        connectionStatus === "authenticating" ||
                        connectionStatus === "reconnecting"
                      }
                      onClick={() => {
                        void reconnectWorkspace();
                      }}
                      className="rounded-xl border border-border bg-surface-secondary px-4 py-2 text-sm disabled:opacity-50"
                    >
                      Reconnect
                    </button>
                  </section>
                )}
            </div>

            <aside className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-1">
              <VideoCallPanel workspace={workspace} />

              <ParticipantPanel workspace={workspace} />

              <ChatPanel
                workspace={workspace}
                className="h-[520px] sm:col-span-2 xl:col-span-1 xl:h-[560px]"
              />
            </aside>
          </div>
        )}
      </main>

      <WorkspaceToolbar
        workspace={workspace}
        onLeave={handleLeave}
      />
    </div>
  );
}

export function SessionWorkspacePage() {
  const { sessionId } = useParams<{
    sessionId: string;
  }>();

  const user = useAuthStore(selectUser);

  const authStatus = useAuthStore(
    selectAuthStatus,
  );

  if (authStatus === "initializing") {
    return <SessionWorkspacePageSkeleton />;
  }

  if (
    authStatus !== "authenticated" ||
    !user
  ) {
    return (
      <Navigate
        to={APP_ROUTES.LOGIN}
        replace
      />
    );
  }

  if (
    !user.is_active ||
    !["mentor", "student"].includes(user.role)
  ) {
    return (
      <Navigate
        to={APP_ROUTES.FORBIDDEN}
        replace
      />
    );
  }

  if (
    !sessionId ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      sessionId,
    )
  ) {
    return (
      <Navigate
        to={APP_ROUTES.NOT_FOUND}
        replace
      />
    );
  }

  return (
    <SessionWorkspaceContent
      key={`${user.id}:${sessionId}`}
      sessionId={sessionId}
    />
  );
}

export default SessionWorkspacePage;