import type * as monaco from "monaco-editor";

import {
  COLLABORATION_CONFIG,
} from "../../types/collaboration";

import type {
  CodeCursorUpdateResponse,
  CursorPosition,
} from "../../types/collaboration";

/* ==========================================
   Remote Cursor Decoration Options
========================================== */

export interface RemoteCursorDecorationOptions {
  editor: monaco.editor.IStandaloneCodeEditor;

  documentId: string;

  userId: string;
}

export interface RemoteCursorRenderState {
  revision: number;

  enabled: boolean;

  hasPendingUpdates?: boolean;
}

/* ==========================================
   Remote Cursor Decoration Service
========================================== */

export class RemoteCursorDecorations {
  private readonly options:
    RemoteCursorDecorationOptions;

  private readonly editor:
    monaco.editor.IStandaloneCodeEditor;

  private readonly model:
    monaco.editor.ITextModel;

  private readonly decorations:
    monaco.editor.IEditorDecorationsCollection;

  private readonly disposables:
    monaco.IDisposable[] = [];

  private destroyed = false;

  /* ========================================
     Constructor
  ======================================== */

  constructor(
    options: RemoteCursorDecorationOptions,
  ) {
    this.options = options;

    this.editor = options.editor;

    const model = this.editor.getModel();

    if (!model || model.isDisposed()) {
      throw new Error(
        "Monaco editor model is unavailable.",
      );
    }

    this.model = model;

    this.decorations =
      this.editor.createDecorationsCollection();

    try {
      this.disposables.push(
        this.model.onDidChangeContent(() => {
          this.clear();
        }),
      );

      this.disposables.push(
        this.model.onWillDispose(() => {
          this.destroy();
        }),
      );

      this.disposables.push(
        this.editor.onDidChangeModel(() => {
          this.destroy();
        }),
      );

      this.disposables.push(
        this.editor.onDidDispose(() => {
          this.destroy();
        }),
      );
    } catch (error) {
      this.destroy();

      throw error;
    }
  }

  /* ========================================
     Validate Service Lifecycle
  ======================================== */

  private isActive(): boolean {
    return (
      !this.destroyed &&
      !this.model.isDisposed() &&
      this.editor.getModel() === this.model
    );
  }

  /* ========================================
     Validate Cursor Position
  ======================================== */

  private isValidPosition(
    position: CursorPosition | null | undefined,
  ): position is CursorPosition {
    if (!position) {
      return false;
    }

    const line = position.line_number;

    const column = position.column;

    if (
      !Number.isSafeInteger(line) ||
      !Number.isSafeInteger(column) ||
      line < 1 ||
      column < 1 ||
      line > COLLABORATION_CONFIG.MAX_CURSOR_LINE ||
      column > COLLABORATION_CONFIG.MAX_CURSOR_COLUMN ||
      line > this.model.getLineCount()
    ) {
      return false;
    }

    return (
      column <= this.model.getLineMaxColumn(line)
    );
  }

  /* ========================================
     Normalize Participant Name
  ======================================== */

  private getDisplayName(
    cursor: CodeCursorUpdateResponse,
  ): string {
    const fallback =
      cursor.role === "mentor"
        ? "Mentor"
        : "Student";

    if (typeof cursor.full_name !== "string") {
      return fallback;
    }

    const name = cursor.full_name
      .replace(
        /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,
        "",
      )
      .replace(/\s+/g, " ")
      .trim();

    return (
      Array.from(name).slice(0, 32).join("") ||
      fallback
    );
  }

  /* ========================================
     Validate Remote Cursor
  ======================================== */

  private isValidCursor(
    cursor: CodeCursorUpdateResponse,
    revision: number,
  ): boolean {
    return (
      cursor != null &&
      typeof cursor.user_id === "string" &&
      cursor.user_id.length > 0 &&
      cursor.user_id !== this.options.userId &&
      cursor.document_id === this.options.documentId &&
      cursor.is_active === true &&
      Number.isSafeInteger(cursor.revision) &&
      cursor.revision === revision &&
      (
        cursor.role === "mentor" ||
        cursor.role === "student"
      ) &&
      typeof cursor.updated_at === "string" &&
      Number.isFinite(Date.parse(cursor.updated_at)) &&
      this.isValidPosition(cursor.position)
    );
  }

  /* ========================================
     Create Cursor Range
  ======================================== */

  private createCursorRange(
    position: CursorPosition,
  ): monaco.IRange {
    return {
      startLineNumber: position.line_number,

      startColumn: position.column,

      endLineNumber: position.line_number,

      endColumn: position.column,
    };
  }

  /* ========================================
     Create Selection Range
  ======================================== */

  private createSelectionRange(
    anchor: CursorPosition,
    head: CursorPosition,
  ): monaco.IRange | null {
    const anchorOffset = this.model.getOffsetAt({
      lineNumber: anchor.line_number,
      column: anchor.column,
    });

    const headOffset = this.model.getOffsetAt({
      lineNumber: head.line_number,
      column: head.column,
    });

    if (anchorOffset === headOffset) {
      return null;
    }

    const start = this.model.getPositionAt(
      Math.min(anchorOffset, headOffset),
    );

    const end = this.model.getPositionAt(
      Math.max(anchorOffset, headOffset),
    );

    return {
      startLineNumber: start.lineNumber,

      startColumn: start.column,

      endLineNumber: end.lineNumber,

      endColumn: end.column,
    };
  }

  /* ========================================
     Create Participant Decorations
  ======================================== */

  private createDecorations(
    cursor: CodeCursorUpdateResponse,
  ): monaco.editor.IModelDeltaDecoration[] {
    if (!this.isValidPosition(cursor.position)) {
      return [];
    }

    const decorations:
      monaco.editor.IModelDeltaDecoration[] = [];

    const roleClass =
      cursor.role === "mentor"
        ? "mentor"
        : "student";

    const name = this.getDisplayName(cursor);

    /* Remote Selection */

    const selection = cursor.selection;

    if (
      selection &&
      this.isValidPosition(selection.anchor) &&
      this.isValidPosition(selection.head)
    ) {
      const selectionRange =
        this.createSelectionRange(
          selection.anchor,
          selection.head,
        );

      if (selectionRange) {
        decorations.push({
          range: selectionRange,

          options: {


            className:
              `collaboration-remote-selection ` +
              `collaboration-remote-selection-${roleClass}`,

            // NeverGrowsWhenTypingAtEdges
            stickiness: 1,

            zIndex: 5,
          },
        });
      }
    }

    /* Remote Cursor */

    decorations.push({
      range: this.createCursorRange(
        cursor.position,
      ),

      options: {


        beforeContentClassName:
          `collaboration-remote-cursor ` +
          `collaboration-remote-cursor-${roleClass}`,

        showIfCollapsed: true,

        // NeverGrowsWhenTypingAtEdges
        stickiness: 1,

        zIndex: 20,
      },
    });

    /* Participant Name Label */

    decorations.push({
      range: this.createCursorRange(
        cursor.position,
      ),

      options: {


        after: {
          content: name,

          inlineClassName:
            `collaboration-remote-label ` +
            `collaboration-remote-label-${roleClass}`,

          inlineClassNameAffectsLetterSpacing: true,
        },

        showIfCollapsed: true,

        stickiness: 1,

        zIndex: 21,
      },
    });

    return decorations;
  }

  /* ========================================
     Render Remote Cursors
  ======================================== */

  update(
    cursors: readonly CodeCursorUpdateResponse[],
    state: RemoteCursorRenderState,
  ): void {
    if (!this.isActive()) {
      return;
    }

    if (
      !state.enabled ||
      state.hasPendingUpdates ||
      !Number.isSafeInteger(state.revision) ||
      state.revision < 0 ||
      !Array.isArray(cursors)
    ) {
      this.clear();

      return;
    }

    const latestCursors =
      new Map<string, CodeCursorUpdateResponse>();

    /* Keep Latest Cursor Per Participant */

    for (const cursor of cursors) {
      if (
        !cursor ||
        typeof cursor.user_id !== "string" ||
        cursor.user_id === this.options.userId ||
        cursor.document_id !== this.options.documentId ||
        typeof cursor.updated_at !== "string" ||
        !Number.isFinite(Date.parse(cursor.updated_at))
      ) {
        continue;
      }

      const existing =
        latestCursors.get(cursor.user_id);

      if (
        !existing ||
        Date.parse(cursor.updated_at) >=
          Date.parse(existing.updated_at)
      ) {
        latestCursors.set(
          cursor.user_id,
          cursor,
        );
      }
    }

    const nextDecorations:
      monaco.editor.IModelDeltaDecoration[] = [];

    let participantCount = 0;

    /* Generate Valid Decorations */

    for (const cursor of latestCursors.values()) {
      if (
        participantCount >=
        COLLABORATION_CONFIG.MAX_PARTICIPANTS - 1
      ) {
        break;
      }

      if (
        !this.isValidCursor(
          cursor,
          state.revision,
        )
      ) {
        continue;
      }

      nextDecorations.push(
        ...this.createDecorations(cursor),
      );

      participantCount += 1;
    }

    /* Replace Previous Decorations */

    this.decorations.set(nextDecorations);
  }

  /* ========================================
     Get Decoration Count
  ======================================== */

  getDecorationCount(): number {
    if (!this.isActive()) {
      return 0;
    }

    return this.decorations.length;
  }

  /* ========================================
     Clear Remote Cursor Decorations
  ======================================== */

  clear(): void {
    if (!this.isActive()) {
      return;
    }

    this.decorations.clear();
  }

  /* ========================================
     Destroy Decoration Service
  ======================================== */

  destroy(): void {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;

    try {
      if (!this.model.isDisposed()) {
        this.decorations.clear();
      }
    } finally {
      for (const disposable of this.disposables) {
        disposable.dispose();
      }

      this.disposables.length = 0;
    }
  }
}

/* ==========================================
   Default Export
========================================== */

export default RemoteCursorDecorations;
    