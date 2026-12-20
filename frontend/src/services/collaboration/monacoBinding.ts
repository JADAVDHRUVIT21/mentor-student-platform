import type * as monaco from "monaco-editor";

import type * as Y from "yjs";

import {
  prepareEditorChanges,
} from "../../utils/editorChanges";

import type {
  EditorTextChange,
} from "../../utils/editorChanges";

/* ==========================================
   Monaco Binding Options
========================================== */

export interface MonacoBindingOptions {
  editor: monaco.editor.IStandaloneCodeEditor;

  yText: Y.Text;

  applyEditorChanges: (
    changes: readonly EditorTextChange[],
  ) => boolean;

  canEdit: () => boolean;

  onError?: (error: Error) => void;
}

/* ==========================================
   Validated Monaco Yjs Binding
========================================== */

export class MonacoBinding {
  private readonly options: MonacoBindingOptions;

  private readonly editor:
    monaco.editor.IStandaloneCodeEditor;

  private readonly model:
    monaco.editor.ITextModel;

  private readonly yText: Y.Text;

  private readonly disposables:
    monaco.IDisposable[] = [];

  private destroyed = false;

  private observingSharedText = false;

  private observedDocument: Y.Doc | null = null;

  private applyingRemoteChanges = false;

  private applyingLocalChanges = false;

  private readOnly = true;

  private failed = false;

  /* ========================================
     Constructor
  ======================================== */

  constructor(options: MonacoBindingOptions) {
    this.options = options;

    this.editor = options.editor;

    this.yText = options.yText;

    const model = this.editor.getModel();

    if (!model || model.isDisposed()) {
      throw new Error(
        "Monaco editor model is unavailable.",
      );
    }

    if (!this.yText.doc) {
      throw new Error(
        "Shared Yjs document is unavailable.",
      );
    }

    this.model = model;

    this.setReadOnly(true);

    try {
      this.synchronizeModel();

      this.yText.observe(
        this.handleSharedTextChange,
      );

      this.observingSharedText = true;

      this.disposables.push(
        this.model.onDidChangeContent(
          this.handleModelChange,
        ),
      );

      this.disposables.push(
        this.model.onWillDispose(() => {
          this.destroy();
        }),
      );

      this.disposables.push(
        this.editor.onDidDispose(() => {
          this.destroy();
        }),
      );

      this.disposables.push(
        this.editor.onDidChangeModel(() => {
          this.destroy();
        }),
      );

      this.yText.doc.on(
        "destroy",
        this.handleDocumentDestroy,
      );

      this.observedDocument = this.yText.doc;
    } catch (error) {
      this.destroy();

      throw error;
    }
  }

  /* ========================================
     Error Reporting
  ======================================== */

  private reportError(error: unknown): void {
    const normalized =
      error instanceof Error
        ? error
        : new Error(String(error));

    this.options.onError?.(normalized);
  }

  /* ========================================
     Validate Model Lifecycle
  ======================================== */

  private isActive(): boolean {
    return (
      !this.destroyed &&
      !this.model.isDisposed() &&
      this.editor.getModel() === this.model
    );
  }

  /* ========================================
     Validate Line Endings

     Monaco normalizes line endings.
     Reject unsupported content rather than
     silently changing the shared document.
  ======================================== */

  private validateLineEndings(
    content: string,
  ): void {
    if (content.includes("\r")) {
      throw new Error(
        "Collaborative editing currently requires LF line endings.",
      );
    }
  }

  /* ========================================
     Synchronize Monaco From Yjs
  ======================================== */

  private synchronizeModel(): void {
    if (!this.isActive()) {
      return;
    }

    const content = this.yText.toString();

    this.validateLineEndings(content);

    if (this.model.getValue() === content) {
      return;
    }

    this.applyingRemoteChanges = true;

    try {
      const selections =
        this.editor.getSelections();

      const scrollTop =
        this.editor.getScrollTop();

      const scrollLeft =
        this.editor.getScrollLeft();

      this.model.setValue(content);

      if (this.model.getValue() !== content) {
        throw new Error(
          "Monaco content differs from the shared document.",
        );
      }

      if (selections?.length) {
        this.editor.setSelections(selections);
      }

      this.editor.setScrollPosition({
        scrollTop,
        scrollLeft,
      });
    } finally {
      this.applyingRemoteChanges = false;
    }
  }

  /* ========================================
     Handle Incoming Yjs Changes
  ======================================== */

  private readonly handleSharedTextChange =
    (): void => {
      if (
        !this.isActive() ||
        this.applyingLocalChanges
      ) {
        return;
      }

      try {
        this.synchronizeModel();
      } catch (error) {
        this.failed = true;

        this.setReadOnly(true);

        this.reportError(error);
      }
    };

  /* ========================================
     Handle Local Monaco Changes
  ======================================== */

  private readonly handleModelChange = (
    event: monaco.editor.IModelContentChangedEvent,
  ): void => {
    if (
      !this.isActive() ||
      this.applyingRemoteChanges ||
      this.applyingLocalChanges
    ) {
      return;
    }

    try {
      if (
        this.readOnly ||
        this.failed ||
        !this.options.canEdit()
      ) {
        throw new Error(
          "Document is read-only.",
        );
      }

      const currentContent =
        this.yText.toString();

      const modelContent =
        this.model.getValue();

      this.validateLineEndings(currentContent);

      this.validateLineEndings(modelContent);

      if (event.isEolChange) {
        throw new Error(
          "Changing document line endings is not supported.",
        );
      }

      const changes: EditorTextChange[] =
        event.changes.map((change) => ({
          rangeOffset: change.rangeOffset,

          rangeLength: change.rangeLength,

          text: change.text,
        }));

      const prepared = prepareEditorChanges(
        currentContent,
        changes,
      );

      if (prepared.content !== modelContent) {
        throw new Error(
          "Editor changes do not match the shared document.",
        );
      }

      if (!prepared.hasChanges) {
        return;
      }

      this.applyingLocalChanges = true;

      try {
        const applied =
          this.options.applyEditorChanges(
            prepared.changes,
          );

        if (
          !applied ||
          this.yText.toString() !== modelContent
        ) {
          throw new Error(
            "Unable to apply editor changes.",
          );
        }

        if (!this.options.canEdit()) {
          this.setReadOnly(true);
        }
      } finally {
        this.applyingLocalChanges = false;
      }
    } catch (error) {
      try {
        this.synchronizeModel();

        if (!this.options.canEdit()) {
          this.setReadOnly(true);
        }
      } catch (recoveryError) {
        this.failed = true;

        this.setReadOnly(true);

        this.reportError(recoveryError);
      }

      this.reportError(error);
    }
  };

  /* ========================================
     Update Editing Permissions
  ======================================== */

  setReadOnly(value: boolean): void {
    if (!this.isActive()) {
      return;
    }

    this.readOnly =
      value ||
      this.failed ||
      !this.options.canEdit();

    this.editor.updateOptions({
      readOnly: this.readOnly,

      domReadOnly: this.readOnly,
    });
  }

  /* ========================================
     Retrieve Binding Status
  ======================================== */

  isReadOnly(): boolean {
    return (
      this.destroyed ||
      this.failed ||
      this.readOnly ||
      !this.options.canEdit()
    );
  }

  /* ========================================
     Handle Yjs Document Destruction
  ======================================== */

  private readonly handleDocumentDestroy =
    (): void => {
      this.destroy();
    };

  /* ========================================
     Destroy Monaco Binding
  ======================================== */

  destroy(): void {
    if (this.destroyed) {
      return;
    }

    this.setReadOnly(true);

    this.destroyed = true;

    this.readOnly = true;

    if (this.observingSharedText) {
      this.observingSharedText = false;

      this.yText.unobserve(
        this.handleSharedTextChange,
      );
    }

    if (this.observedDocument) {
      this.observedDocument.off(
        "destroy",
        this.handleDocumentDestroy,
      );

      this.observedDocument = null;
    }

    for (const disposable of this.disposables) {
      disposable.dispose();
    }

    this.disposables.length = 0;
  }
}

export default MonacoBinding;