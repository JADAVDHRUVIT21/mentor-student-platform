import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import type * as Y from "yjs";

import {
  getCodeDocument,
  saveCodeDocument,
} from "../api/collaboration";

import {
  CollaborationManager,
} from "../services/collaboration/collaborationManager";

import {
  CollaborationSync,
} from "../services/collaboration/collaborationSync";

import {
  CollaborationUpdates,
} from "../services/collaboration/collaborationUpdates";

import {
  CollaborationPresence,
} from "../services/collaboration/collaborationPresence";

import type {
  SessionSocket,
  SessionSocketStatus,
} from "../services/realtime/sessionSocket";

import {
  getEditorStatistics,
} from "../types/collaboration";

import type {
  CodeDocumentResponse,
  CodeDocumentPermissions,
  CodeCursorUpdateResponse,
  CollaborationParticipant,
  CursorPosition,
  CursorSelection,
  DocumentSyncStatus,
  DocumentSaveStatus,
  EditorStatistics,
} from "../types/collaboration";

/* ==========================================
   Hook Options
========================================== */

export interface UseCollaborativeEditorOptions {
  sessionId: string;

  userId: string;

  socket: SessionSocket | null;

  socketStatus: SessionSocketStatus;

  enabled?: boolean;

  canEdit?: boolean;
}

/* ==========================================
   Internal Services
========================================== */

interface CollaborationServices {
  manager: CollaborationManager;

  sync: CollaborationSync;

  updates: CollaborationUpdates;

  presence: CollaborationPresence;

  synchronize: () => void;

  disconnect: () => void;

  refreshPermissions: () => void;
}

/* ==========================================
   Default Permissions
========================================== */

const DEFAULT_PERMISSIONS: CodeDocumentPermissions = {
  can_view: false,
  can_edit: false,
  can_sync: false,
  can_save: false,
  can_download: false,
  can_view_snapshots: false,
};

/* ==========================================
   Error Normalization
========================================== */

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error);
}

/* ==========================================
   Collaborative Editor Hook
========================================== */

export function useCollaborativeEditor({
  sessionId,
  userId,
  socket,
  socketStatus,
  enabled = true,
  canEdit = true,
}: UseCollaborativeEditorOptions) {
  /* ========================================
     Service References
  ======================================== */

  const servicesRef =
    useRef<CollaborationServices | null>(null);

  const permissionsRef =
    useRef<CodeDocumentPermissions>({
      ...DEFAULT_PERMISSIONS,
    });

  const documentRef =
    useRef<CodeDocumentResponse | null>(null);

  const canEditRef = useRef(canEdit);

  const lifecycleRef = useRef(0);

  const manualSaveRef = useRef(false);

  /* ========================================
     Document State
  ======================================== */

  const [document, setDocument] =
    useState<CodeDocumentResponse | null>(null);

  const [permissions, setPermissions] =
    useState<CodeDocumentPermissions>({
      ...DEFAULT_PERMISSIONS,
    });

  const [yDocument, setYDocument] =
    useState<Y.Doc | null>(null);

  const [yText, setYText] =
    useState<Y.Text | null>(null);

  const [content, setContent] =
    useState("");

  const [statistics, setStatistics] =
    useState<EditorStatistics>(
      getEditorStatistics(""),
    );

  /* ========================================
     Synchronization State
  ======================================== */

  const [syncStatus, setSyncStatus] =
    useState<DocumentSyncStatus>("idle");

  const [syncProgress, setSyncProgress] =
    useState(0);

  const [saveStatus, setSaveStatus] =
    useState<DocumentSaveStatus>("saved");

  const [revision, setRevision] =
    useState(0);

  const [sequence, setSequence] =
    useState(0);

  const [pendingCount, setPendingCount] =
    useState(0);

  /* ========================================
     Presence State
  ======================================== */

  const [participants, setParticipants] =
    useState<CollaborationParticipant[]>([]);

  const [remoteCursors, setRemoteCursors] =
    useState<CodeCursorUpdateResponse[]>([]);

  /* ========================================
     UI State
  ======================================== */

  const [isLoading, setIsLoading] =
    useState(false);

  const [isEditable, setIsEditable] =
    useState(false);

  const [isReady, setIsReady] =
    useState(false);

  const [isSaving, setIsSaving] =
    useState(false);

  const [error, setError] =
    useState<string | null>(null);

  const [lastSavedAt, setLastSavedAt] =
    useState<string | null>(null);

  const [reloadKey, setReloadKey] =
    useState(0);

  /* ========================================
     Keep Editing Permission Updated
  ======================================== */

  useEffect(() => {
    canEditRef.current = canEdit;

    servicesRef.current?.refreshPermissions();
  }, [canEdit]);

  /* ========================================
     Initialize Collaboration Lifecycle
  ======================================== */

  useEffect(() => {
    const lifecycle = ++lifecycleRef.current;

    const controller = new AbortController();

    let disposed = false;

    let syncGeneration = 0;

    let synchronizationReady = false;

    let localUpdateFailed = false;

    let manager: CollaborationManager | null = null;

    let sync: CollaborationSync | null = null;

    let updates: CollaborationUpdates | null = null;

    let presence: CollaborationPresence | null = null;

    let unsubscribe: (() => void) | null = null;

    let connectionTimer:
      ReturnType<typeof setInterval> | null = null;

    let previousConnection = false;

    const isActive = (): boolean =>
      !disposed &&
      lifecycleRef.current === lifecycle;

    /* Reset previous document state */

    servicesRef.current = null;

    documentRef.current = null;

    permissionsRef.current = {
      ...DEFAULT_PERMISSIONS,
    };

    manualSaveRef.current = false;

    setDocument(null);

    setPermissions({
      ...DEFAULT_PERMISSIONS,
    });

    setYDocument(null);
    setYText(null);

    setContent("");

    setStatistics(
      getEditorStatistics(""),
    );

    setSyncStatus("idle");
    setSyncProgress(0);

    setSaveStatus("saved");

    setRevision(0);
    setSequence(0);
    setPendingCount(0);

    setParticipants([]);
    setRemoteCursors([]);

    setIsEditable(false);
    setIsReady(false);
    setIsSaving(false);

    setError(null);
    setLastSavedAt(null);

    if (
      !enabled ||
      !sessionId ||
      !userId ||
      !socket
    ) {
      setIsLoading(false);

      return;
    }

    const activeSocket = socket;

    setIsLoading(true);

    /* ======================================
       Error Reporting
    ====================================== */

    const reportError = (
      value: unknown,
    ): void => {
      if (!isActive()) return;

      setError(
        getErrorMessage(value),
      );
    };

    /* ======================================
       Disable Editing
    ====================================== */

    const disableEditing = (): void => {
      if (!isActive()) return;

      manager?.setEditable(false);

      presence?.setEnabled(false);

      setIsEditable(false);
    };

    /* ======================================
       Apply Editing Permissions
    ====================================== */

    const refreshPermissions = (): void => {
      if (!isActive() || !manager) {
        return;
      }

      const currentDocument =
        documentRef.current;

      const currentPermissions =
        permissionsRef.current;

      const editable =
        synchronizationReady &&
        !localUpdateFailed &&
        activeSocket.isConnected() &&
        manager.isSynchronized() &&
        canEditRef.current &&
        currentPermissions.can_edit &&
        currentPermissions.can_sync &&
        currentDocument?.status === "active" &&
        currentDocument.is_editable === true &&
        updates?.getSaveStatus() !== "failed";

      manager.setEditable(editable);

      presence?.setEnabled(editable);

      setIsEditable(editable);
    };

    /* ======================================
       Begin Synchronization
    ====================================== */

    const synchronize = (): void => {
      if (
        !isActive() ||
        !manager ||
        !sync ||
        !updates
      ) {
        return;
      }

      if (localUpdateFailed) {
        reportError(
          "A local update could not be queued. Preserve your code before reloading.",
        );

        return;
      }

      syncGeneration += 1;

      synchronizationReady = false;

      disableEditing();

      setIsReady(false);

      setSyncProgress(0);

      if (!activeSocket.isConnected()) {
        setSyncStatus("out_of_sync");

        return;
      }

      if (!permissionsRef.current.can_sync) {
        setSyncStatus("failed");

        reportError(
          "You do not have permission to synchronize this document.",
        );

        return;
      }

      setError(null);

      updates.beginSynchronization();

      sync.synchronize();
    };

    /* ======================================
       Handle Disconnection
    ====================================== */

    const disconnect = (): void => {
      if (!isActive()) return;

      syncGeneration += 1;

      synchronizationReady = false;

      disableEditing();

      sync?.markDisconnected();

      updates?.markDisconnected();

      presence?.markDisconnected();

      setIsReady(false);

      setSyncProgress(0);

      setSyncStatus("out_of_sync");
    };

    /* ======================================
       Monitor Connection Lifecycle
    ====================================== */

    const checkConnection = (): void => {
      if (!isActive()) return;

      const connected =
        activeSocket.isConnected();

      if (connected === previousConnection) {
        return;
      }

      previousConnection = connected;

      if (connected) {
        synchronize();
      } else {
        disconnect();
      }
    };

    /* ======================================
       Load Document and Create Services
    ====================================== */

    const initialize = async (): Promise<void> => {
      try {
        const response = await getCodeDocument(
          sessionId,
          {
            signal: controller.signal,
          },
        );

        if (!isActive()) return;

        if (!response.permissions.can_view) {
          throw new Error(
            "You do not have permission to view this document.",
          );
        }

        documentRef.current =
          response.document;

        permissionsRef.current =
          response.permissions;

        setDocument(response.document);

        setPermissions(response.permissions);

        setRevision(
          response.document.revision,
        );

        setSequence(
          response.document.last_update_sequence,
        );

        setSaveStatus(
          response.save_status,
        );

        setLastSavedAt(
          response.document.last_saved_at ?? null,
        );

        /* ==================================
           Create Core Yjs Manager
        ================================== */

        manager = new CollaborationManager({
          onContentChange: (
            nextContent,
            nextStatistics,
          ) => {
            if (!isActive()) return;

            setContent(nextContent);

            setStatistics(nextStatistics);
          },

          onLocalUpdate: (update) => {
            if (!isActive()) return;

            try {
              if (!updates) {
                throw new Error(
                  "Update queue is unavailable.",
                );
              }

              updates.enqueue(update);
            } catch (value) {
              localUpdateFailed = true;

              synchronizationReady = false;

              disableEditing();

              setSaveStatus("failed");

              setIsReady(false);

              reportError(value);

              throw value;
            }
          },

          onError: (value) => {
            if (!isActive()) return;

            localUpdateFailed = true;

            synchronizationReady = false;

            disableEditing();

            setIsReady(false);

            setSaveStatus("failed");

            reportError(value);
          },
        });

        /* ==================================
           Create Update Queue
        ================================== */

        updates = new CollaborationUpdates({
          sessionId,

          socket: activeSocket,

          manager,

          onPendingChange: (count) => {
            if (!isActive()) return;

            setPendingCount(count);
          },

          onSaveStatusChange: (status) => {
            if (!isActive()) return;

            setSaveStatus(status);

            if (status === "failed") {
              synchronizationReady = false;

              disableEditing();

              setIsReady(false);
            }
          },

          onRevisionChange: (
            nextRevision,
            nextSequence,
          ) => {
            if (!isActive()) return;

            setRevision(nextRevision);

            setSequence(nextSequence);
          },

          onResyncRequired: () => {
            if (!isActive()) return;

            synchronize();
          },

          onError: reportError,
        });

        /* ==================================
           Create Participant Presence
        ================================== */

        presence = new CollaborationPresence({
          sessionId,

          userId,

          socket: activeSocket,

          getRevision: () =>
            updates?.getRevision() ?? 0,

          onParticipantsChange: (value) => {
            if (!isActive()) return;

            setParticipants(value);
          },

          onRemoteCursorsChange: (value) => {
            if (!isActive()) return;

            setRemoteCursors(value);
          },

          onError: reportError,
        });

        /* ==================================
           Create Synchronization Controller
        ================================== */

        sync = new CollaborationSync({
          sessionId,

          socket: activeSocket,

          manager,

          documentId: response.document.id,

          onStatusChange: (status) => {
            if (!isActive()) return;

            setSyncStatus(status);

            if (status !== "synced") {
              synchronizationReady = false;

              disableEditing();

              setIsReady(false);
            }
          },

          onProgress: (progress) => {
            if (!isActive()) return;

            setSyncProgress(progress);
          },

          onSynchronized: (metadata) => {
            const generation = syncGeneration;

            const finish = async (): Promise<void> => {
              try {
                if (
                  !isActive() ||
                  !updates ||
                  !manager ||
                  !presence
                ) {
                  return;
                }

                await updates.completeSynchronization(
                  metadata.document_id,

                  metadata.revision,

                  metadata.sequence,
                );

                if (
                  !isActive() ||
                  generation !== syncGeneration ||
                  !activeSocket.isConnected() ||
                  !manager.isSynchronized() ||
                  updates.getSaveStatus() === "failed"
                ) {
                  return;
                }

                synchronizationReady = true;

                setContent(
                  manager.getContent(),
                );

                setStatistics(
                  manager.getStatistics(),
                );

                setRevision(
                  updates.getRevision(),
                );

                setSequence(
                  updates.getSequence(),
                );

                setSyncStatus("synced");

                setSyncProgress(100);

                setIsReady(true);

                setError(null);

                refreshPermissions();
              } catch (value) {
                if (
                  !isActive() ||
                  generation !== syncGeneration
                ) {
                  return;
                }

                synchronizationReady = false;

                disableEditing();

                setIsReady(false);

                setSyncStatus("failed");

                reportError(value);
              }
            };

            void finish();
          },

          onError: reportError,
        });

        /* ==================================
           Start Service Subscriptions
        ================================== */

        updates.start();

        sync.start();

        presence.activate(
          response.document.id,
        );

        presence.setEnabled(false);

        servicesRef.current = {
          manager,

          sync,

          updates,

          presence,

          synchronize,

          disconnect,

          refreshPermissions,
        };

        setYDocument(
          manager.getDocument(),
        );

        setYText(
          manager.getText(),
        );

        /* ==================================
           Subscribe to Room Lifecycle
        ================================== */

        unsubscribe = activeSocket.subscribe(
          (message) => {
            if (
              !isActive() ||
              message.session_id !== sessionId
            ) {
              return;
            }

            switch (message.type) {
              case "room.state":
                checkConnection();

                break;

              case "room.closed":
              case "session.completed":
              case "session.cancelled":
              case "session.expired":
              case "connection.replaced":
                previousConnection = false;

                disconnect();

                break;

              default:
                break;
            }
          },
        );

        /*
         * SessionSocket provides message subscriptions
         * but no independent status subscription.
         *
         * This lightweight fallback checks connectivity
         * without creating another WebSocket.
         */

        connectionTimer = setInterval(
          checkConnection,
          250,
        );

        previousConnection =
          activeSocket.isConnected();

        if (previousConnection) {
          synchronize();
        } else {
          setSyncStatus("out_of_sync");
        }
      } catch (value) {
        if (!isActive()) return;

        disableEditing();

        setIsReady(false);

        setSyncStatus("failed");

        reportError(value);
      } finally {
        if (isActive()) {
          setIsLoading(false);
        }
      }
    };

    void initialize();

    /* ======================================
       Cleanup
    ====================================== */

    return () => {
      disposed = true;

      syncGeneration += 1;

      controller.abort();

      if (connectionTimer !== null) {
        clearInterval(connectionTimer);
      }

      unsubscribe?.();

      presence?.destroy();

      updates?.destroy();

      sync?.destroy();

      manager?.destroy();

      servicesRef.current = null;

      /*
       * Do not destroy or disconnect activeSocket.
       * It belongs to the session workspace.
       */
    };
  }, [
    sessionId,
    userId,
    socket,
    enabled,
    reloadKey,
  ]);

  /* ========================================
     Respond to Workspace Connection Status
  ======================================== */

  useEffect(() => {
    const services = servicesRef.current;

    if (!services) return;

    if (
      socketStatus === "disconnected" ||
      socketStatus === "reconnecting" ||
      socketStatus === "error"
    ) {
      services.disconnect();
    }
  }, [socketStatus]);

  /* ========================================
     Update Local Cursor
  ======================================== */

  const updateCursor = useCallback(
    (
      position: CursorPosition,

      selection: CursorSelection | null = null,
    ): void => {
      const services = servicesRef.current;

      if (
        !services ||
        !services.manager.canEdit()
      ) {
        return;
      }

      services.presence.updateLocalCursor(
        position,

        selection,
      );
    },
    [],
  );

  /* ========================================
     Clear Local Cursor
  ======================================== */

  const clearCursor = useCallback((): void => {
    servicesRef.current?.presence.clearLocalCursor();
  }, []);

  /* ========================================
     Request Resynchronization
  ======================================== */

  const resynchronize = useCallback((): void => {
    servicesRef.current?.synchronize();
  }, []);

  /* ========================================
     Reload Document
  ======================================== */

  const reloadDocument = useCallback((): void => {
    const services = servicesRef.current;

    if (
      services?.updates.hasPendingUpdates() ||
      services?.updates.getSaveStatus() === "failed"
    ) {
      setError(
        "Preserve your unsaved code before reloading the document.",
      );

      return;
    }

    setReloadKey(
      (previous) => previous + 1,
    );
  }, []);

  /* ========================================
     Manual Document Save
  ======================================== */

  const saveDocument = useCallback(
    async (
      createSnapshot = false,
    ): Promise<boolean> => {
      const services = servicesRef.current;

      const lifecycle = lifecycleRef.current;

      if (
        !services ||
        !services.sync.isSynchronized() ||
        !permissionsRef.current.can_save ||
        manualSaveRef.current
      ) {
        return false;
      }

      if (services.updates.hasPendingUpdates()) {
        services.updates.flush();

        setError(
          "Please wait for pending updates to finish saving.",
        );

        return false;
      }

      manualSaveRef.current = true;

      setIsSaving(true);

      setError(null);

      try {
        const response = await saveCodeDocument(
          sessionId,

          {
            expected_revision:
              services.updates.getRevision(),

            create_snapshot: createSnapshot,
          },
        );

        if (
          lifecycle !== lifecycleRef.current ||
          servicesRef.current !== services
        ) {
          return false;
        }

        setLastSavedAt(
          response.saved_at ?? null,
        );

        if (
          !services.updates.hasPendingUpdates()
        ) {
          setSaveStatus(
            response.save_status,
          );
        }

        return response.save_status === "saved";
      } catch (value) {
        if (
          lifecycle === lifecycleRef.current &&
          servicesRef.current === services
        ) {
          setError(
            getErrorMessage(value),
          );
        }

        return false;
      } finally {
        if (
          lifecycle === lifecycleRef.current &&
          servicesRef.current === services
        ) {
          manualSaveRef.current = false;

          setIsSaving(false);
        }
      }
    },
    [sessionId],
  );

  /* ========================================
     Clear Error
  ======================================== */

  const clearError = useCallback((): void => {
    setError(null);
  }, []);

  /* ========================================
     Derived State
  ======================================== */

  const isConnected =
    socketStatus === "connected";

  const onlineCount = participants.filter(
    (participant) => participant.is_online,
  ).length;

  const remoteParticipants = participants.filter(
    (participant) =>
      participant.user_id !== userId,
  );

  /* ========================================
     Public Hook Interface
  ======================================== */

  return {
    /* Document */

    document,

    permissions,

    yDocument,

    yText,

    content,

    statistics,

    /* Synchronization */

    syncStatus,

    syncProgress,

    revision,

    sequence,

    /* Saving */

    saveStatus,

    pendingCount,

    hasPendingUpdates: pendingCount > 0,

    lastSavedAt,

    isSaving,

    /* Presence */

    participants,

    remoteParticipants,

    remoteCursors,

    onlineCount,

    /* UI State */

    isLoading,

    isReady,

    isConnected,

    isEditable:
      isEditable &&
      isConnected &&
      canEdit,

    isReadOnly:
      !isEditable ||
      !isConnected ||
      !canEdit,

    error,

    /* Actions */

    updateCursor,

    clearCursor,

    resynchronize,

    reloadDocument,

    saveDocument,

    clearError,
  };
}

/* ==========================================
   Default Export
========================================== */

export default useCollaborativeEditor;