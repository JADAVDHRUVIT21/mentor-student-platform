import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import type * as Y from "yjs";
import { RemoteCursorDecorations } from "../../services/collaboration/remoteCursorDecorations";
import { MonacoBinding } from "../../services/collaboration/monacoBinding";
import type { EditorTextChange } from "../../utils/editorChanges";

import Editor from "@monaco-editor/react";

import type {
  OnMount,
  BeforeMount,
} from "@monaco-editor/react";

import {
  Code2,
  Loader2,
  AlertCircle,
} from "lucide-react";

import {
  configureMonaco,
  registerMonacoThemes,
  DEFAULT_MONACO_OPTIONS,
  MONACO_THEMES,
  monaco,
} from "../../config/monaco";

import type {
  CodeCursorUpdateResponse,
  EditorLanguage,
  CursorPosition,
  CursorSelection,
} from "../../types/collaboration";

/* ==========================================
   Initialize Local Monaco Configuration
========================================== */

configureMonaco();

/* ==========================================
   Component Types
========================================== */

export interface CollaborativeEditorProps {
  documentId: string;

  userId?: string;
  remoteCursors?: readonly CodeCursorUpdateResponse[];
  revision?: number;
  remoteCursorsEnabled?: boolean;
  hasPendingUpdates?: boolean;

  yText?: Y.Text | null;

  applyEditorChanges?: (
    expectedText: Y.Text,
    changes: readonly EditorTextChange[],
  ) => boolean;

  onBindingError?: (error: Error) => void;

  language: EditorLanguage;

  fileName: string;

  theme?: "light" | "dark";

  readOnly?: boolean;

  isLoading?: boolean;

  /** Optional synchronization state supplied by the workspace. */
  isSynchronizing?: boolean;
  isReconnecting?: boolean;

  fontSize?: number;

  wordWrap?: boolean;

  showMinimap?: boolean;

  className?: string;

  onEditorMount?: (
    editor: monaco.editor.IStandaloneCodeEditor,
  ) => void;

  onEditorUnmount?: () => void;

  onCursorChange?: (
    position: CursorPosition,
    selection: CursorSelection | null,
  ) => void;

  onCursorClear?: () => void;
}

/* ==========================================
   Editor Loading State
========================================== */

function EditorLoading() {
  return (
    <div
      role="status"
      className="
        flex h-full min-h-[280px]
        flex-col items-center justify-center
        gap-4 bg-white dark:bg-zinc-900
      "
    >
      <div
        className="
          flex h-14 w-14 items-center
          justify-center rounded-2xl
          bg-indigo-500/10
        "
      >
        <Loader2
          className="
            h-6 w-6 motion-safe:animate-spin
            text-indigo-500
          "
        />
      </div>

      <div className="space-y-1 text-center">
        <p
          className="
            text-sm font-semibold
            text-zinc-800 dark:text-zinc-100
          "
        >
          Preparing code editor
        </p>

        <p
          className="
            text-xs text-zinc-500
            dark:text-zinc-400
          "
        >
          Loading Monaco editor environment...
        </p>
      </div>
    </div>
  );
}

/* ==========================================
   Editor Error State
========================================== */

function EditorError({
  message,
}: {
  message: string;
}) {
  return (
    <div
      role="alert"
      className="
        flex h-full min-h-[280px]
        flex-col items-center justify-center
        gap-3 bg-white p-6
        dark:bg-zinc-900
      "
    >
      <AlertCircle
        className="h-8 w-8 text-red-500"
      />

      <p
        className="
          text-sm font-semibold
          text-zinc-800 dark:text-zinc-100
        "
      >
        Unable to initialize editor
      </p>

      <p
        className="
          max-w-sm text-center text-xs
          text-zinc-500 dark:text-zinc-400
        "
      >
        {message}
      </p>
    </div>
  );
}

/* ==========================================
   Collaborative Editor Component
========================================== */

const EMPTY_REMOTE_CURSORS: readonly CodeCursorUpdateResponse[] = [];

export default function CollaborativeEditor(props: CollaborativeEditorProps) {
  // A document switch must never reuse the previous editor or binding.
  return (
    <CollaborativeEditorInstance
      key={JSON.stringify([props.documentId, props.fileName, props.userId])}
      {...props}
    />
  );
}

function CollaborativeEditorInstance({
  documentId,
  userId = "",
  remoteCursors = EMPTY_REMOTE_CURSORS,
  revision = 0,
  remoteCursorsEnabled = false,
  hasPendingUpdates = false,
  yText = null,
  applyEditorChanges,
  onBindingError,

  language,

  fileName,

  theme = "light",

  readOnly = true,

  isLoading = false,
  isSynchronizing = false,
  isReconnecting = false,

  fontSize = 14,

  wordWrap = false,

  showMinimap = false,

  className = "",

  onEditorMount,

  onEditorUnmount,

  onCursorChange,

  onCursorClear,
}: CollaborativeEditorProps) {
  /* ========================================
     Editor References
  ======================================== */

  const editorRef =
    useRef<monaco.editor.IStandaloneCodeEditor | null>(
      null,
    );

  const disposablesRef =
    useRef<monaco.IDisposable[]>([]);

  const [mountedEditor, setMountedEditor] =
    useState<monaco.editor.IStandaloneCodeEditor | null>(null);
  const bindingRef = useRef<MonacoBinding | null>(null);
  const [boundText, setBoundText] = useState<Y.Text | null>(null);
  const interactionBlocked = isLoading || isSynchronizing || isReconnecting;
  const remoteDecorationsRef = useRef<RemoteCursorDecorations | null>(null);
  const [remoteCursorError, setRemoteCursorError] = useState<string | null>(null);
  const [bindingError, setBindingError] = useState<string | null>(null);
  const accessRef = useRef({ yText, applyEditorChanges, readOnly, isLoading: interactionBlocked, onBindingError });
  useLayoutEffect(() => {
    accessRef.current = { yText, applyEditorChanges, readOnly, isLoading: interactionBlocked, onBindingError };
  }, [yText, applyEditorChanges, readOnly, interactionBlocked, onBindingError]);

  const [error, setError] =
    useState<string | null>(null);

  /* ========================================
     Latest Callback References
  ======================================== */

  const callbacksRef = useRef({
    onEditorMount,
    onEditorUnmount,
    onCursorChange,
    onCursorClear,
  });

  useLayoutEffect(() => {
    callbacksRef.current = {
      onEditorMount,
      onEditorUnmount,
      onCursorChange,
      onCursorClear,
    };
  }, [
    onEditorMount,
    onEditorUnmount,
    onCursorChange,
    onCursorClear,
  ]);

  /* ========================================
     Dispose Editor Subscriptions
  ======================================== */

  const disposeSubscriptions =
    useCallback(() => {
      for (
        const disposable of
        disposablesRef.current
      ) {
        disposable.dispose();
      }

      disposablesRef.current = [];
    }, []);

  /* ========================================
     Publish Cursor Position
  ======================================== */

  const publishCursor = useCallback(
    (
      editor:
        monaco.editor.IStandaloneCodeEditor,
    ) => {
      if (editorRef.current !== editor || !bindingRef.current ||
          bindingRef.current.isReadOnly() || accessRef.current.isLoading) return;
      const position = editor.getPosition();

      if (!position) {
        return;
      }

      const cursor: CursorPosition = {
        line_number: position.lineNumber,
        column: position.column,
      };

      const editorSelection =
        editor.getSelection();

      let selection: CursorSelection | null =
        null;

      if (
        editorSelection &&
        !editorSelection.isEmpty()
      ) {
        selection = {
          anchor: {
            line_number:
              editorSelection.selectionStartLineNumber,

            column:
              editorSelection.selectionStartColumn,
          },

          head: {
            line_number:
              editorSelection.positionLineNumber,

            column:
              editorSelection.positionColumn,
          },
        };
      }

      callbacksRef.current.onCursorChange?.(
        cursor,
        selection,
      );
    },
    [],
  );

  /* ========================================
     Before Monaco Mount
  ======================================== */

  const handleBeforeMount: BeforeMount =
    useCallback(() => {
      registerMonacoThemes();
    }, []);

  /* ========================================
     Monaco Editor Mount
  ======================================== */

  const handleMount: OnMount =
    useCallback(
      (editor) => {
        remoteDecorationsRef.current?.destroy();
        remoteDecorationsRef.current = null;
        bindingRef.current?.destroy();
        bindingRef.current = null;
        disposeSubscriptions();

        editorRef.current = editor;
        setMountedEditor(editor);

        setError(null);

        try {
          const cursorSubscription =
            editor.onDidChangeCursorSelection(
              () => {
                if (editor.hasTextFocus()) {
                  publishCursor(editor);
                }
              },
            );

          const focusSubscription =
            editor.onDidFocusEditorText(() => {
              publishCursor(editor);
            });

          const blurSubscription =
            editor.onDidBlurEditorText(() => {
              callbacksRef.current
                .onCursorClear?.();
            });

          const disposeSubscription =
            editor.onDidDispose(() => {
              if (
                editorRef.current === editor
              ) {
                remoteDecorationsRef.current?.destroy();
                remoteDecorationsRef.current = null;
                bindingRef.current?.destroy();
                bindingRef.current = null;
                editorRef.current = null;
                setMountedEditor(null);

                disposeSubscriptions();

                callbacksRef.current
                  .onCursorClear?.();

                callbacksRef.current
                  .onEditorUnmount?.();
              }
            });

          disposablesRef.current.push(
            cursorSubscription,
            focusSubscription,
            blurSubscription,
            disposeSubscription,
          );

          callbacksRef.current
            .onEditorMount?.(editor);
        } catch (mountError) {
          disposeSubscriptions();

          editorRef.current = null;
          setMountedEditor(null);

          callbacksRef.current
            .onEditorUnmount?.();

          setError(
            mountError instanceof Error
              ? mountError.message
              : "Editor initialization failed.",
          );
        }
      },
      [
        disposeSubscriptions,
        publishCursor,
      ],
    );

  /* ========================================
     Shared Document Binding
  ======================================== */

  const hasApplyAction = Boolean(applyEditorChanges);

  useLayoutEffect(() => {
    setBindingError(null);
    setBoundText(null);
    if (!mountedEditor || editorRef.current !== mountedEditor) return;
    mountedEditor.updateOptions({ readOnly: true, domReadOnly: true });
    if (!yText || !hasApplyAction) {
      mountedEditor.getModel()?.setValue("");
      return;
    }

    const canEdit = () => {
      const current = accessRef.current;
      return editorRef.current === mountedEditor &&
        current.yText === yText && !current.readOnly &&
        !current.isLoading && Boolean(current.applyEditorChanges);
    };
    const reportError = (value: Error) => {
      setBindingError(value.message);
      accessRef.current.onBindingError?.(value);
    };
    let binding: MonacoBinding;
    try {
      binding = new MonacoBinding({
        editor: mountedEditor,
        yText,
        canEdit,
        applyEditorChanges: (changes) => {
          const action = accessRef.current.applyEditorChanges;
          if (!canEdit() || !action) throw new Error("Document is read-only.");
          const applied = action(yText, changes);
          setBindingError(null);
          return applied;
        },
        onError: reportError,
      });
      bindingRef.current = binding;
      setBoundText(yText);
    } catch (value) {
      reportError(value instanceof Error ? value : new Error(String(value)));
      return;
    }
    return () => {
      binding.destroy();
      if (bindingRef.current === binding) bindingRef.current = null;
    };
  }, [mountedEditor, yText, hasApplyAction]);

  /* ========================================
     Remote Cursor Decoration Lifecycle
  ======================================== */

  useLayoutEffect(() => {
    setRemoteCursorError(null);
    if (!mountedEditor || editorRef.current !== mountedEditor ||
        !documentId || !userId || !yText || !hasApplyAction ||
        !bindingRef.current) return;

    let service: RemoteCursorDecorations;
    try {
      service = new RemoteCursorDecorations({
        editor: mountedEditor, documentId, userId,
      });
      remoteDecorationsRef.current = service;
    } catch (value) {
      setRemoteCursorError(value instanceof Error ? value.message : String(value));
      return;
    }

    return () => {
      service.destroy();
      if (remoteDecorationsRef.current === service) {
        remoteDecorationsRef.current = null;
      }
    };
  }, [mountedEditor, documentId, fileName, userId, yText, hasApplyAction]);

  /* Render only synchronized, revision-matched remote cursors. */
  useLayoutEffect(() => {
    const service = remoteDecorationsRef.current;
    if (!service) return;
    try {
      service.update(remoteCursors, {
        revision,
        enabled: remoteCursorsEnabled && !interactionBlocked && !bindingError &&
          Boolean(yText && bindingRef.current && mountedEditor &&
            mountedEditor.getModel()?.getValue() === yText.toString()),
        hasPendingUpdates,
      });
      setRemoteCursorError(null);
    } catch (value) {
      service.clear();
      setRemoteCursorError(value instanceof Error ? value.message : String(value));
    }
  }, [mountedEditor, documentId, fileName, userId, yText, hasApplyAction,
    remoteCursors, revision, remoteCursorsEnabled, interactionBlocked, bindingError, hasPendingUpdates]);

  /* ========================================
     Editor Configuration
  ======================================== */

  const editorTheme =
    theme === "dark"
      ? MONACO_THEMES.DARK
      : MONACO_THEMES.LIGHT;

  const editorOptions:
    monaco.editor.IStandaloneEditorConstructionOptions =
    useMemo(() => ({
      ...DEFAULT_MONACO_OPTIONS,

      // The binding alone grants editing access.
      readOnly: true,

      domReadOnly: true,

      fontSize: Math.min(
        24,
        Math.max(10, fontSize),
      ),

      wordWrap: wordWrap ? "on" : "off",

      minimap: {
        enabled: showMinimap,
      },

      ariaLabel:
        `Collaborative ${language} editor: ${fileName}`,
    }), [fontSize, wordWrap, showMinimap, language, fileName]);

  const initialOptions = useMemo(() => ({ ...DEFAULT_MONACO_OPTIONS, readOnly: true, domReadOnly: true }), []);
  useLayoutEffect(() => {
    if (mountedEditor && editorRef.current === mountedEditor) {
      mountedEditor.updateOptions(editorOptions);
    }
    bindingRef.current?.setReadOnly(readOnly || interactionBlocked);
  }, [mountedEditor, yText, hasApplyAction, readOnly, interactionBlocked, editorOptions]);

  /* ========================================
     Model Identity
  ======================================== */

  const modelPath =
    `inmemory://collaboration/` +
    `${encodeURIComponent(documentId)}/` +
    `${encodeURIComponent(fileName)}`;

  /* ========================================
     Error State
  ======================================== */

  const bindingReady = Boolean(mountedEditor && yText && boundText === yText && hasApplyAction && !bindingError);
  const showLoading = !bindingError && (interactionBlocked || !mountedEditor || Boolean(yText && hasApplyAction && !bindingReady));
  const loadingMessage = isReconnecting ? "Reconnecting to session..." :
    isLoading ? "Loading code document..." :
    isSynchronizing ? "Synchronizing code document..." :
    "Preparing shared document...";

  if (error) {
    return <EditorError message={error} />;
  }

  /* ========================================
     Render Editor
  ======================================== */

  return (
    <div
      className={`
        relative flex h-full min-h-[280px]
        min-w-0 flex-col overflow-hidden
        bg-white dark:bg-zinc-900
        ${className}
      `}
      aria-busy={showLoading}
      data-read-only={readOnly || interactionBlocked || !bindingReady}
    >
      {bindingError && (
        <div role="alert" className="flex items-center gap-2 border-b border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{bindingError}</span>
        </div>
      )}
      {remoteCursorError && (
        <div role="status" className="border-b border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
          Remote cursors unavailable: {remoteCursorError}
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        <Editor
          key={modelPath}
          height="100%"
          width="100%"
          path={modelPath}
          defaultLanguage={language}
          language={language}
          defaultValue=""
          theme={editorTheme}
          options={initialOptions}
          beforeMount={handleBeforeMount}
          onMount={handleMount}
          loading={<EditorLoading />}
          keepCurrentModel={false}
          saveViewState={false}
        />

        {mountedEditor && showLoading && (
          <div
            role="status"
            className="
              absolute inset-0 z-10
              flex flex-col items-center
              justify-center gap-3
              bg-white/80 backdrop-blur-sm
              dark:bg-zinc-900/80
            "
          >
            <div
              className="
                flex h-12 w-12 items-center
                justify-center rounded-2xl
                bg-indigo-500/10
              "
            >
              <Code2
                className="
                  h-6 w-6 motion-safe:animate-pulse
                  text-indigo-500
                "
              />
            </div>

            <p
              className="
                text-sm font-medium
                text-zinc-700
                dark:text-zinc-200
              "
            >
              {loadingMessage}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}