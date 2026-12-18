import {
  COLLABORATION_CONFIG,
  getEditorStatistics,
} from "../types/collaboration";

/* ==========================================
   Binary Configuration
========================================== */

const BINARY_CHUNK_SIZE = 8192;

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

/* ==========================================
   Validate Maximum Binary Size
========================================== */

function validateMaxBytes(maxBytes: number): void {
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1
  ) {
    throw new Error(
      "Invalid maximum binary payload size.",
    );
  }
}

/* ==========================================
   Encode Binary Data to Base64
========================================== */

export function encodeBase64(
  bytes: Uint8Array,
): string {
  if (!(bytes instanceof Uint8Array)) {
    throw new Error("Invalid binary payload.");
  }

  const chunks: string[] = [];

  for (
    let offset = 0;
    offset < bytes.length;
    offset += BINARY_CHUNK_SIZE
  ) {
    const chunk = bytes.subarray(
      offset,
      offset + BINARY_CHUNK_SIZE,
    );

    chunks.push(
      String.fromCharCode(...chunk),
    );
  }

  return btoa(chunks.join(""));
}

/* ==========================================
   Decode Base64 to Binary Data
========================================== */

export function decodeBase64(
  value: string,
  maxBytes: number =
    COLLABORATION_CONFIG.MAX_STATE_BYTES,
): Uint8Array {
  validateMaxBytes(maxBytes);

  if (
    typeof value !== "string" ||
    value.length === 0
  ) {
    throw new Error(
      "Invalid Base64 payload.",
    );
  }

  const maxEncodedLength =
    Math.ceil(maxBytes / 3) * 4;

  if (value.length > maxEncodedLength) {
    throw new Error(
      "Binary payload exceeds the allowed size.",
    );
  }

  if (
    value.length % 4 !== 0 ||
    !BASE64_PATTERN.test(value)
  ) {
    throw new Error(
      "Invalid Base64 encoding.",
    );
  }

  let binary: string;

  try {
    binary = atob(value);
  } catch {
    throw new Error(
      "Unable to decode Base64 payload.",
    );
  }

  if (
    binary.length === 0 ||
    binary.length > maxBytes
  ) {
    throw new Error(
      "Invalid decoded binary payload size.",
    );
  }

  /* ========================================
     Validate Canonical Base64 Encoding
  ======================================== */

  if (btoa(binary) !== value) {
    throw new Error(
      "Binary payload must use canonical Base64 encoding.",
    );
  }

  const bytes = new Uint8Array(
    binary.length,
  );

  for (
    let index = 0;
    index < binary.length;
    index++
  ) {
    bytes[index] = binary.charCodeAt(index);
  }

  return bytes;
}

/* ==========================================
   Merge Binary Chunks
========================================== */

export function mergeBinaryChunks(
  chunks: readonly Uint8Array[],
  maxBytes: number =
    COLLABORATION_CONFIG.MAX_STATE_BYTES,
): Uint8Array {
  validateMaxBytes(maxBytes);

  let totalLength = 0;

  for (const chunk of chunks) {
    if (!(chunk instanceof Uint8Array)) {
      throw new Error(
        "Invalid binary chunk.",
      );
    }

    totalLength += chunk.byteLength;

    if (totalLength > maxBytes) {
      throw new Error(
        "Merged binary payload is too large.",
      );
    }
  }

  const result = new Uint8Array(
    totalLength,
  );

  let offset = 0;

  for (const chunk of chunks) {
    result.set(chunk, offset);

    offset += chunk.byteLength;
  }

  return result;
}

/* ==========================================
   SHA-256 Checksum
========================================== */

export async function calculateChecksum(
  bytes: Uint8Array,
): Promise<string> {
  if (!(bytes instanceof Uint8Array)) {
    throw new Error(
      "Invalid checksum payload.",
    );
  }

  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "Web Crypto API is unavailable. Use HTTPS or localhost.",
    );
  }

  const buffer = new Uint8Array(
    bytes.byteLength,
  );

  buffer.set(bytes);

  const hash =
    await globalThis.crypto.subtle.digest(
      "SHA-256",
      buffer,
    );

  return Array.from(new Uint8Array(hash))
    .map((byte) =>
      byte.toString(16).padStart(2, "0"),
    )
    .join("");
}

/* ==========================================
   Validate SHA-256 Checksum
========================================== */

export async function verifyChecksum(
  bytes: Uint8Array,
  expectedChecksum: string,
): Promise<boolean> {
  if (
    typeof expectedChecksum !== "string" ||
    !/^[0-9a-f]{64}$/.test(expectedChecksum)
  ) {
    return false;
  }

  const actualChecksum =
    await calculateChecksum(bytes);

  return actualChecksum === expectedChecksum;
}

/* ==========================================
   Validate Unicode
========================================== */

function validateUnicode(content: string): void {
  for (
    let index = 0;
    index < content.length;
    index++
  ) {
    const current = content.charCodeAt(index);

    // High surrogate
    if (
      current >= 0xd800 &&
      current <= 0xdbff
    ) {
      const next = content.charCodeAt(index + 1);

      if (
        index + 1 >= content.length ||
        next < 0xdc00 ||
        next > 0xdfff
      ) {
        throw new Error(
          "Source code contains invalid Unicode.",
        );
      }

      index++;
      continue;
    }

    // Unpaired low surrogate
    if (
      current >= 0xdc00 &&
      current <= 0xdfff
    ) {
      throw new Error(
        "Source code contains invalid Unicode.",
      );
    }
  }
}

/* ==========================================
   Validate Source Code
========================================== */

export function validateSourceCode(
  content: string,
): void {
  if (typeof content !== "string") {
    throw new Error(
      "Invalid source code content.",
    );
  }

  /* ========================================
     Reject Null Characters
  ======================================== */

  if (content.includes("\u0000")) {
    throw new Error(
      "Source code cannot contain null characters.",
    );
  }

  /* ========================================
     Validate Unicode
  ======================================== */

  validateUnicode(content);

  /* ========================================
     Calculate Document Statistics
  ======================================== */

  const statistics =
    getEditorStatistics(content);

  /* ========================================
     Validate Character Count
  ======================================== */

  if (
    statistics.characters >
    COLLABORATION_CONFIG.MAX_DOCUMENT_CHARACTERS
  ) {
    throw new Error(
      "Maximum document character limit exceeded.",
    );
  }

  /* ========================================
     Validate Line Count
  ======================================== */

  if (
    statistics.lines >
    COLLABORATION_CONFIG.MAX_DOCUMENT_LINES
  ) {
    throw new Error(
      "Maximum document line limit exceeded.",
    );
  }

  /* ========================================
     Validate UTF-8 Document Size
  ======================================== */

  if (
    statistics.bytes >
    COLLABORATION_CONFIG.MAX_DOCUMENT_BYTES
  ) {
    throw new Error(
      "Maximum document size exceeded.",
    );
  }
}

/* ==========================================
   Validate Binary Payload
========================================== */

function validateBinaryPayload(
  bytes: Uint8Array,
  maxBytes: number,
  fieldName: string,
): void {
  validateMaxBytes(maxBytes);

  if (!(bytes instanceof Uint8Array)) {
    throw new Error(
      `Invalid ${fieldName} payload.`,
    );
  }

  if (bytes.byteLength === 0) {
    throw new Error(
      `${fieldName} cannot be empty.`,
    );
  }

  if (bytes.byteLength > maxBytes) {
    throw new Error(
      `${fieldName} exceeds the allowed size.`,
    );
  }
}

/* ==========================================
   Validate CRDT Update
========================================== */

export function validateUpdate(
  bytes: Uint8Array,
): void {
  validateBinaryPayload(
    bytes,
    COLLABORATION_CONFIG.MAX_UPDATE_BYTES,
    "CRDT update",
  );
}

/* ==========================================
   Validate Document State
========================================== */

export function validateDocumentState(
  bytes: Uint8Array,
): void {
  validateBinaryPayload(
    bytes,
    COLLABORATION_CONFIG.MAX_STATE_BYTES,
    "Document state",
  );
}

/* ==========================================
   Validate State Vector
========================================== */

export function validateStateVector(
  bytes: Uint8Array,
): void {
  validateBinaryPayload(
    bytes,
    COLLABORATION_CONFIG.MAX_STATE_VECTOR_BYTES,
    "State vector",
  );
}