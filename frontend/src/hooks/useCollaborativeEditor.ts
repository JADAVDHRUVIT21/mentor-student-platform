import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type * as Y from "yjs";

import { downloadEditorSource } from "../utils/editorDownload";

import type { EditorTextChange } from "../utils/editorChanges";

import {
  initializeCodeDocument,
  downloadCodeDocument,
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

  const accessRef = useRef({ canEdit, socketStatus });
  const activeScopeRef = useRef<object | null>(null);
  const saveGenerationRef = useRef(0);
  const readyRef = useRef(false);

  const canEditCurrentDocument = useCallback((): boolean => {
    const current = documentRef.current;
    const granted = permissionsRef.current;
    return accessRef.current.canEdit === true &&
      accessRef.current.socketStatus === "connected" &&
      granted.can_view === true &&
      granted.can_edit === true &&
      granted.can_sync === true &&
      current?.status === "active" &&
      current.is_editable === true;
  }, []);

  const lifecycleRef = useRef(0);

  const manualSaveRef = useRef(false);
  const downloadRef = useRef<AbortController | null>(null);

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

  const [isDownloading, setIsDownloading] = useState(false);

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

  const scope = useMemo(
    () => ({ sessionId, userId, socket, enabled, reloadKey }),
    [sessionId, userId, socket, enabled, reloadKey],
  );

  useLayoutEffect(() => {
    if (!canEdit || socketStatus !== "connected") {
      saveGenerationRef.current += 1;
    }
    accessRef.current = { canEdit, socketStatus };
    servicesRef.current?.refreshPermissions();
  }, [canEdit, socketStatus]);

  const cancelDownload = useCallback(() => {
    downloadRef.current?.abort();
    downloadRef.current = null;
    setIsDownloading(false);
  }, []);

  /* ========================================
     Initialize Collaboration Lifecycle
  ======================================== */

  useLayoutEffect(() => {
    activeScopeRef.current = scope;
    const lifecycle = ++lifecycleRef.current;

    const controller = new AbortController();

    let disposed = false;
    let roomTerminated = false;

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
      lifecycleRef.current === lifecycle &&
      activeScopeRef.current === scope;

    /* Reset previous document state */

    servicesRef.current = null;

    documentRef.current = null;

    permissionsRef.current = {
      ...DEFAULT_PERMISSIONS,
    };

    manualSaveRef.current = false;
    saveGenerationRef.current += 1;
    cancelDownload();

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
    readyRef.current = false;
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

      return () => { activeScopeRef.current = null; };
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

      const editable =
        !roomTerminated &&
        synchronizationReady &&
        !localUpdateFailed &&
        activeSocket.isConnected() &&
        manager.isSynchronized() &&
        canEditCurrentDocument() &&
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
        roomTerminated ||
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
      saveGenerationRef.current += 1;
      cancelDownload();

      synchronizationReady = false;

      disableEditing();

      readyRef.current = false;
      setIsReady(false);

      setSyncProgress(0);

      if (accessRef.current.socketStatus !== "connected" || !activeSocket.isConnected()) {
        setSyncStatus("out_of_sync");

        return;
      }

      if (!permissionsRef.current.can_view || !permissionsRef.current.can_sync) {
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
      previousConnection = false;

      syncGeneration += 1;
      saveGenerationRef.current += 1;
      cancelDownload();

      synchronizationReady = false;

      disableEditing();

      sync?.markDisconnected();

      updates?.markDisconnected();

      presence?.markDisconnected();

      readyRef.current = false;
      setIsReady(false);

      setSyncProgress(0);

      setSyncStatus("out_of_sync");
    };

    /* ======================================
       Monitor Connection Lifecycle
    ====================================== */

    const checkConnection = (): void => {
      if (!isActive() || roomTerminated) return;

      const connected =
        accessRef.current.socketStatus === "connected" && activeSocket.isConnected();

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
        const response = await initializeCodeDocument(
          sessionId,
          {
            signal: controller.signal,
          },
        );

        if (!isActive()) return;

        if (response.document.session_id !== sessionId || !response.document.id) {
          throw new Error("Document response session mismatch.");
        }

        if (response.permissions.can_view !== true) {
          throw new Error(
            "You do not have permission to view this document.",
          );
        }

        documentRef.current =
          response.document;

        permissionsRef.current =
          {
            can_view: response.permissions.can_view === true,
            can_edit: response.permissions.can_edit === true,
            can_sync: response.permissions.can_sync === true,
            can_save: response.permissions.can_save === true,
            can_download: response.permissions.can_download === true,
            can_view_snapshots: response.permissions.can_view_snapshots === true,
          };

        setDocument(response.document);

        setPermissions(permissionsRef.current);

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

        // Viewing REST metadata does not grant access to the realtime protocol.
        if (!permissionsRef.current.can_sync) {
          setSyncStatus("failed");
          reportError("You do not have permission to synchronize this document.");
          return;
        }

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
              if (roomTerminated || !canEditCurrentDocument() || !activeSocket.isConnected() || !updates) {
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

              readyRef.current = false;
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

            readyRef.current = false;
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

              readyRef.current = false;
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

              readyRef.current = false;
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
                  roomTerminated ||
                  !permissionsRef.current.can_sync ||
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
                  roomTerminated ||
                  accessRef.current.socketStatus !== "connected" ||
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

                readyRef.current = true;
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

                readyRef.current = false;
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
                roomTerminated = true;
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
          accessRef.current.socketStatus === "connected" && activeSocket.isConnected();

        if (previousConnection) {
          synchronize();
        } else {
          setSyncStatus("out_of_sync");
        }
      } catch (value) {
        if (!isActive()) return;

        disableEditing();

        readyRef.current = false;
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
      activeScopeRef.current = null;
      saveGenerationRef.current += 1;

      syncGeneration += 1;

      controller.abort();
      downloadRef.current?.abort();
      downloadRef.current = null;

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
    scope,
    canEditCurrentDocument,
    cancelDownload,
  ]);

  /* ========================================
     Respond to Workspace Connection Status
  ======================================== */

  useLayoutEffect(() => {
    const services = servicesRef.current;

    if (!services) return;

    if (
      socketStatus !== "connected"
    ) {
      services.disconnect();
    }
  }, [socketStatus]);

  /* ========================================
     Apply Validated Editor Changes
  ======================================== */

  const applyEditorChanges = useCallback(
    (
      expectedText: Y.Text,
      changes: readonly EditorTextChange[],
    ): boolean => {
      const services = servicesRef.current;

      if (
        activeScopeRef.current !== scope ||
        !enabled ||
        !canEditCurrentDocument() ||
        !socket?.isConnected() ||
        !services ||
        documentRef.current?.session_id !== sessionId ||
        services.manager.getText() !== expectedText ||
        !services.manager.canEdit()
      ) {
        throw new Error("Document editing is currently unavailable.");
      }

      return services.manager.applyEditorChanges(changes);
    },
    [scope, enabled, canEditCurrentDocument, socket, sessionId],
  );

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
        activeScopeRef.current !== scope ||
        !canEditCurrentDocument() ||
        !socket?.isConnected() ||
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
    [scope, canEditCurrentDocument, socket],
  );

  /* ========================================
     Clear Local Cursor
  ======================================== */

  const clearCursor = useCallback((): void => {
    if (activeScopeRef.current === scope) servicesRef.current?.presence.clearLocalCursor();
  }, [scope]);

  /* ========================================
     Request Resynchronization
  ======================================== */

  const resynchronize = useCallback((): void => {
    if (activeScopeRef.current === scope && permissionsRef.current.can_view && permissionsRef.current.can_sync) {
      servicesRef.current?.synchronize();
    }
  }, [scope]);

  /* ========================================
     Reload Document
  ======================================== */

  const reloadDocument = useCallback((): void => {
    if (activeScopeRef.current !== scope || !enabled) return;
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
  }, [scope, enabled]);

  /* ========================================
     Manual Document Save
  ======================================== */

  const saveDocument = useCallback(
    async (createSnapshot = false): Promise<boolean> => {
      const services = servicesRef.current;
      const lifecycle = lifecycleRef.current;

      if (activeScopeRef.current !== scope || manualSaveRef.current) return false;

      if (
        !enabled ||
        !services ||
        documentRef.current?.session_id !== sessionId
      ) {
        setError("Document is currently unavailable.");
        return false;
      }

      if (!accessRef.current.canEdit || !permissionsRef.current.can_view ||
          !permissionsRef.current.can_edit || !permissionsRef.current.can_sync ||
          !permissionsRef.current.can_save ||
          (createSnapshot && !permissionsRef.current.can_view_snapshots)) {
        setError("You do not have permission to save this document.");
        return false;
      }

      if (accessRef.current.socketStatus !== "connected" || !socket?.isConnected()) {
        setError("Reconnect to the session before saving.");
        return false;
      }

      if (!readyRef.current || !services.sync.isSynchronized()) {
        setError("Please wait for document synchronization.");
        return false;
      }

      if (!canEditCurrentDocument() || !services.manager.canEdit() ||
          services.updates.getSaveStatus() === "failed") {
        setError("Document saving is currently unavailable.");
        return false;
      }

      if (services.updates.hasPendingUpdates()) {
        services.updates.flush();
        setError("Please wait for pending updates to finish saving.");
        return false;
      }

      const expectedRevision = services.updates.getRevision();
      const expectedDocument = documentRef.current;
      const generation = saveGenerationRef.current;
      const isCurrentSave = () =>
        activeScopeRef.current === scope &&
        lifecycleRef.current === lifecycle &&
        servicesRef.current === services &&
        generation === saveGenerationRef.current &&
        documentRef.current === expectedDocument &&
        canEditCurrentDocument() &&
        permissionsRef.current.can_save &&
        (!createSnapshot || permissionsRef.current.can_view_snapshots) &&
        socket?.isConnected() === true &&
        services.manager.canEdit() &&
        readyRef.current && services.sync.isSynchronized();

      manualSaveRef.current = true;
      setIsSaving(true);
      setError(null);

      try {
        const response = await saveCodeDocument(sessionId, {
          expected_revision: expectedRevision,
          create_snapshot: createSnapshot,
        });

        if (!isCurrentSave()) {
          return false;
        }

        if (
          response.document_id !== documentRef.current?.id ||
          response.session_id !== sessionId
        ) {
          throw new Error("Save response document mismatch.");
        }

        if (response.save_status !== "saved") {
          setError("The document could not be saved.");
          return false;
        }

        setLastSavedAt(response.saved_at ?? null);

        if (
          !services.updates.hasPendingUpdates() &&
          services.updates.getRevision() === expectedRevision
        ) {
          setSaveStatus(response.save_status);
        }

        return true;
      } catch (value) {
        if (isCurrentSave()) {
          setError(getErrorMessage(value));
        }
        return false;
      } finally {
        if (
          activeScopeRef.current === scope &&
          lifecycle === lifecycleRef.current &&
          servicesRef.current === services
        ) {
          manualSaveRef.current = false;
          setIsSaving(false);
        }
      }
    },
    [scope, enabled, canEditCurrentDocument, sessionId, socket],
  );

  /* ========================================
     Download Persisted Source Code
  ======================================== */

  const downloadDocument = useCallback(async (): Promise<boolean> => {
    const services = servicesRef.current;
    const currentDocument = documentRef.current;
    const lifecycle = lifecycleRef.current;

    if (activeScopeRef.current !== scope || downloadRef.current) return false;

    if (!enabled || !services || !currentDocument ||
        currentDocument.session_id !== sessionId ||
        !permissionsRef.current.can_view ||
        !permissionsRef.current.can_download || !permissionsRef.current.can_sync) {
      setError("Document download is currently unavailable.");
      return false;
    }

    if (accessRef.current.socketStatus !== "connected" || !socket?.isConnected() ||
        !services.sync.isSynchronized() || !services.manager.isSynchronized() || !readyRef.current ||
        services.updates.hasPendingUpdates() ||
        services.updates.getSaveStatus() === "failed" ||
        manualSaveRef.current) {
      setError("Wait for document synchronization before downloading.");
      return false;
    }

    const controller = new AbortController();
    const expectedRevision = services.updates.getRevision();
    downloadRef.current = controller;
    setIsDownloading(true);
    setError(null);

    const isCurrent = () =>
      activeScopeRef.current === scope &&
      lifecycleRef.current === lifecycle &&
      servicesRef.current === services &&
      downloadRef.current === controller &&
      !controller.signal.aborted;

    try {
      const response = await downloadCodeDocument(sessionId, {
        signal: controller.signal,
      });

      if (!isCurrent()) return false;

      if (response.document_id !== currentDocument.id ||
          response.programming_language !== currentDocument.programming_language) {
        throw new Error("Download response document mismatch.");
      }

      if (documentRef.current !== currentDocument ||
          !permissionsRef.current.can_view || !permissionsRef.current.can_download ||
          !permissionsRef.current.can_sync || accessRef.current.socketStatus !== "connected" ||
          !socket.isConnected() || !readyRef.current || !services.sync.isSynchronized() ||
          services.updates.hasPendingUpdates() ||
          services.updates.getSaveStatus() === "failed" ||
          services.updates.getRevision() !== expectedRevision ||
          response.revision !== expectedRevision) {
        throw new Error("Document changed during download. Please try again.");
      }

      downloadEditorSource({
        fileName: response.file_name,
        language: response.programming_language,
        content: response.content,
      });
      return true;
    } catch (value) {
      if (isCurrent()) setError(getErrorMessage(value));
      return false;
    } finally {
      if (isCurrent()) {
        downloadRef.current = null;
        setIsDownloading(false);
      }
    }
  }, [scope, enabled, sessionId, socket]);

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
    isDownloading,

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

    applyEditorChanges,

    updateCursor,

    clearCursor,

    resynchronize,

    reloadDocument,

    saveDocument,
    downloadDocument,

    clearError,
  };
}

/* ==========================================
   Default Export
========================================== */

export default useCollaborativeEditor;