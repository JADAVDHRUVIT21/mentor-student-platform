import * as Y from "yjs";

import {
  COLLABORATION_CONFIG,
  getEditorStatistics,
} from "../../types/collaboration";

import type {
  EditorStatistics,
} from "../../types/collaboration";

import {
  encodeBase64,
  decodeBase64,
  validateUpdate,
  validateSourceCode,
  validateDocumentState,
  validateStateVector,
} from "../../utils/collaborationBinary";

import { prepareEditorChanges } from "../../utils/editorChanges";

import type { EditorTextChange } from "../../utils/editorChanges";

/* ==========================================
   Transaction Origins
========================================== */

export const COLLABORATION_ORIGINS = Object.freeze({
  LOCAL: Symbol("local-editor"),

  REMOTE: Symbol("remote-update"),

  SYNC: Symbol("server-synchronization"),
});

/* ==========================================
   Collaboration Manager Options
========================================== */

export interface CollaborationManagerOptions {
  onLocalUpdate?: (update: Uint8Array) => void;

  onContentChange?: (
    content: string,
    statistics: EditorStatistics,
  ) => void;

  onError?: (error: Error) => void;
}

/* ==========================================
   Yjs Collaboration Manager
========================================== */

export class CollaborationManager {
  private readonly document: Y.Doc;

  private readonly text: Y.Text;

  private readonly options: CollaborationManagerOptions;

  private destroyed = false;

  private synchronized = false;

  private editable = false;

  /* ========================================
     Constructor
  ======================================== */

  constructor(
    options: CollaborationManagerOptions = {},
  ) {
    this.options = options;

    this.document = new Y.Doc();

    this.text = this.document.getText(
      COLLABORATION_CONFIG.DOCUMENT_ROOT,
    );

    this.document.on(
      "update",
      this.handleDocumentUpdate,
    );

    this.text.observe(
      this.handleContentChange,
    );
  }

  /* ========================================
     Document Lifecycle Validation
  ======================================== */

  private ensureActive(): void {
    if (this.destroyed) {
      throw new Error(
        "Collaboration manager has been destroyed.",
      );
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
     Handle Document Updates
  ======================================== */

  private readonly handleDocumentUpdate = (
    update: Uint8Array,

    origin: unknown,
  ): void => {
    if (this.destroyed) {
      return;
    }

    // Never send remote updates back to the server.
    if (
      origin === COLLABORATION_ORIGINS.REMOTE ||
      origin === COLLABORATION_ORIGINS.SYNC
    ) {
      return;
    }

    try {
      validateUpdate(update);

      if (!this.canEdit()) {
        throw new Error(
          "Document editing is currently unavailable.",
        );
      }

      validateSourceCode(
        this.text.toString(),
      );

      this.options.onLocalUpdate?.(
        new Uint8Array(update),
      );
    } catch (error) {
      this.editable = false;

      this.reportError(error);
    }
  };

  /* ========================================
     Handle Source Code Changes
  ======================================== */

  private readonly handleContentChange =
    (): void => {
      if (this.destroyed) {
        return;
      }

      const content = this.text.toString();

      this.options.onContentChange?.(
        content,

        getEditorStatistics(content),
      );
    };

  /* ========================================
     Retrieve Yjs Document
  ======================================== */

  getDocument(): Y.Doc {
    this.ensureActive();

    return this.document;
  }

  /* ========================================
     Retrieve Shared Yjs Text
  ======================================== */

  getText(): Y.Text {
    this.ensureActive();

    return this.text;
  }

  /* ========================================
     Retrieve Source Code
  ======================================== */

  getContent(): string {
    this.ensureActive();

    return this.text.toString();
  }

  /* ========================================
     Retrieve Document Statistics
  ======================================== */

  getStatistics(): EditorStatistics {
    return getEditorStatistics(
      this.getContent(),
    );
  }

  /* ========================================
     Synchronization State
  ======================================== */

  isSynchronized(): boolean {
    return (
      !this.destroyed &&
      this.synchronized
    );
  }

  setSynchronized(value: boolean): void {
    this.ensureActive();

    this.synchronized = value;
  }

  /* ========================================
     Editing Permissions
  ======================================== */

  setEditable(value: boolean): void {
    this.ensureActive();

    this.editable = value;
  }

  canEdit(): boolean {
    return (
      !this.destroyed &&
      this.synchronized &&
      this.editable
    );
  }

  /* ========================================
     Validate Incoming CRDT State

     Apply incoming data to a temporary
     document before changing the live state.
  ======================================== */

  private validateIncomingState(
    update: Uint8Array,
  ): void {
    const temporaryDocument = new Y.Doc();

    try {
      const currentState =
        Y.encodeStateAsUpdate(
          this.document,
        );

      Y.applyUpdate(
        temporaryDocument,

        currentState,
      );

      Y.applyUpdate(
        temporaryDocument,

        update,
      );

      const temporaryText =
        temporaryDocument.getText(
          COLLABORATION_CONFIG.DOCUMENT_ROOT,
        );

      validateSourceCode(
        temporaryText.toString(),
      );

      validateDocumentState(
        Y.encodeStateAsUpdate(
          temporaryDocument,
        ),
      );
    } finally {
      temporaryDocument.destroy();
    }
  }

  /* ========================================
     Apply Server Synchronization State
  ======================================== */

  applySynchronizationState(
    update: Uint8Array,
  ): void {
    this.ensureActive();

    validateDocumentState(update);

    this.validateIncomingState(update);

    Y.applyUpdate(
      this.document,

      update,

      COLLABORATION_ORIGINS.SYNC,
    );

    this.synchronized = true;
  }

  /* ========================================
     Apply Remote CRDT Update
  ======================================== */

  applyRemoteUpdate(
    update: Uint8Array,
  ): void {
    this.ensureActive();

    validateUpdate(update);

    this.validateIncomingState(update);

    Y.applyUpdate(
      this.document,

      update,

      COLLABORATION_ORIGINS.REMOTE,
    );
  }

  /* ========================================
     Apply Base64 Remote Update
  ======================================== */

  applyEncodedRemoteUpdate(
    update: string,
  ): void {
    const decoded = decodeBase64(
      update,

      COLLABORATION_CONFIG.MAX_UPDATE_BYTES,
    );

    this.applyRemoteUpdate(decoded);
  }

  /* ========================================
     Retrieve Document State Vector
  ======================================== */

  getStateVector(): Uint8Array {
    this.ensureActive();

    const stateVector =
      Y.encodeStateVector(
        this.document,
      );

    validateStateVector(stateVector);

    return stateVector;
  }

  /* ========================================
     Retrieve Encoded State Vector
  ======================================== */

  getEncodedStateVector(): string {
    return encodeBase64(
      this.getStateVector(),
    );
  }

  /* ========================================
     Retrieve Complete Document State
  ======================================== */

  getDocumentState(): Uint8Array {
    this.ensureActive();

    const state =
      Y.encodeStateAsUpdate(
        this.document,
      );

    validateDocumentState(state);

    return state;
  }

  /* ========================================
     Retrieve Encoded Document State
  ======================================== */

  getEncodedDocumentState(): string {
    return encodeBase64(
      this.getDocumentState(),
    );
  }

  /* ========================================
     Generate Differential Update
  ======================================== */

  getDifferentialUpdate(
    stateVector: Uint8Array,
  ): Uint8Array {
    this.ensureActive();

    validateStateVector(stateVector);

    const update =
      Y.encodeStateAsUpdate(
        this.document,

        stateVector,
      );

    validateDocumentState(update);

    return update;
  }

  /* ========================================
     Apply Validated Local Editor Changes
  ======================================== */

  applyEditorChanges(
    changes: readonly EditorTextChange[],
  ): boolean {
    this.ensureActive();

    if (!this.canEdit()) {
      throw new Error("Document is read-only.");
    }

    const prepared = prepareEditorChanges(
      this.getContent(),
      changes,
    );

    if (!prepared.hasChanges) {
      return false;
    }

    const temporaryDocument = new Y.Doc();

    try {
      const currentState = this.getDocumentState();
      const currentStateVector = this.getStateVector();

      Y.applyUpdate(temporaryDocument, currentState);

      const temporaryText = temporaryDocument.getText(
        COLLABORATION_CONFIG.DOCUMENT_ROOT,
      );

      temporaryDocument.transact(() => {
        for (const change of prepared.changes) {
          if (change.rangeLength > 0) {
            temporaryText.delete(
              change.rangeOffset,
              change.rangeLength,
            );
          }

          if (change.text.length > 0) {
            temporaryText.insert(
              change.rangeOffset,
              change.text,
            );
          }
        }
      }, COLLABORATION_ORIGINS.LOCAL);

      const nextContent = temporaryText.toString();
      validateSourceCode(nextContent);

      if (nextContent !== prepared.content) {
        throw new Error(
          "Editor changes produced an unexpected document state.",
        );
      }

      validateDocumentState(
        Y.encodeStateAsUpdate(temporaryDocument),
      );

      validateStateVector(
        Y.encodeStateVector(temporaryDocument),
      );

      const update = Y.encodeStateAsUpdate(
        temporaryDocument,
        currentStateVector,
      );

      validateUpdate(update);

      this.ensureActive();

      if (!this.canEdit()) {
        throw new Error(
          "Document editing is currently unavailable.",
        );
      }

      Y.applyUpdate(
        this.document,
        update,
        COLLABORATION_ORIGINS.LOCAL,
      );

      return true;
    } finally {
      temporaryDocument.destroy();
    }
  }

  /* ========================================
     Insert Local Text
  ======================================== */

  insertText(
    index: number,

    content: string,
  ): void {
    this.ensureActive();

    if (!this.canEdit()) {
      throw new Error(
        "Document is read-only.",
      );
    }

    const current = this.getContent();

    if (
      !Number.isSafeInteger(index) ||
      index < 0 ||
      index > current.length
    ) {
      throw new Error(
        "Invalid insertion position.",
      );
    }

    if (typeof content !== "string") {
      throw new Error(
        "Invalid insertion content.",
      );
    }

    const next =
      current.slice(0, index) +
      content +
      current.slice(index);

    validateSourceCode(next);

    if (content.length === 0) {
      return;
    }

    this.document.transact(() => {
      this.text.insert(
        index,

        content,
      );
    }, COLLABORATION_ORIGINS.LOCAL);
  }

  /* ========================================
     Delete Local Text
  ======================================== */

  deleteText(
    index: number,

    length: number,
  ): void {
    this.ensureActive();

    if (!this.canEdit()) {
      throw new Error(
        "Document is read-only.",
      );
    }

    const current = this.getContent();

    if (
      !Number.isSafeInteger(index) ||
      !Number.isSafeInteger(length) ||
      index < 0 ||
      length < 0 ||
      index > current.length ||
      length > current.length - index
    ) {
      throw new Error(
        "Invalid deletion range.",
      );
    }

    const next =
      current.slice(0, index) +
      current.slice(index + length);

    validateSourceCode(next);

    if (length === 0) {
      return;
    }

    this.document.transact(() => {
      this.text.delete(
        index,

        length,
      );
    }, COLLABORATION_ORIGINS.LOCAL);
  }

  /* ========================================
     Destroy Collaboration Manager
  ======================================== */

  destroy(): void {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;

    this.editable = false;

    this.synchronized = false;

    this.text.unobserve(
      this.handleContentChange,
    );

    this.document.off(
      "update",

      this.handleDocumentUpdate,
    );

    this.document.destroy();
  }
}

/* ==========================================
   Default Export
========================================== */

export default CollaborationManager;