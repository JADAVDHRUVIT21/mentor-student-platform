
import { COLLABORATION_CONFIG } from "../types/collaboration";

/* ==========================================
   Binary Configuration
========================================== */

const BINARY_CHUNK_SIZE = 8192;

const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

const BINARY_LIMITS = Object.freeze({
  MAX_DOCUMENT_CHARACTERS: 100_000,

  MAX_DOCUMENT_LINES: 10_000,

  MAX_DOCUMENT_BYTES: 512 * 1024,

  MAX_UPDATE_BYTES: 256 * 1024,

  MAX_STATE_BYTES: COLLABORATION_CONFIG.MAX_STATE_BYTES,
});

/* ==========================================
   Encode Binary Data to Base64
========================================== */

export function encodeBase64(
  bytes: Uint8Array,
): string {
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
  maxBytes: number = BINARY_LIMITS.MAX_STATE_BYTES,
): Uint8Array {
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1
  ) {
    throw new Error(
      "Invalid maximum binary payload size.",
    );
  }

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

  if (binary.length > maxBytes) {
    throw new Error(
      "Decoded payload exceeds the allowed size.",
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
  maxBytes: number = BINARY_LIMITS.MAX_STATE_BYTES,
): Uint8Array {
  if (
    !Number.isSafeInteger(maxBytes) ||
    maxBytes < 1
  ) {
    throw new Error(
      "Invalid maximum binary payload size.",
    );
  }

  let totalLength = 0;

  for (const chunk of chunks) {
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
  if (!globalThis.crypto?.subtle) {
    throw new Error(
      "Web Crypto API is unavailable. Use HTTPS or localhost.",
    );
  }

  const buffer = new Uint8Array(
    bytes.byteLength,
  );

  buffer.set(bytes);

  const hash = await globalThis.crypto.subtle.digest(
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
     Validate Character Count
  ======================================== */

  const characterCount =
    Array.from(content).length;

  if (
    characterCount >
    BINARY_LIMITS.MAX_DOCUMENT_CHARACTERS
  ) {
    throw new Error(
      "Maximum document character limit exceeded.",
    );
  }

  /* ========================================
     Normalize Line Endings
  ======================================== */

  const normalizedContent = content
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n");

  /* ========================================
     Validate Line Count
  ======================================== */

  const lineCount =
    normalizedContent.split("\n").length;

  if (
    lineCount >
    BINARY_LIMITS.MAX_DOCUMENT_LINES
  ) {
    throw new Error(
      "Maximum document line limit exceeded.",
    );
  }

  /* ========================================
     Validate UTF-8 Document Size
  ======================================== */

  const bytes = new TextEncoder().encode(
    content,
  );

  if (
    bytes.byteLength >
    BINARY_LIMITS.MAX_DOCUMENT_BYTES
  ) {
    throw new Error(
      "Maximum document size exceeded.",
    );
  }
}

/* ==========================================
   Validate CRDT Update
========================================== */

export function validateUpdate(
  bytes: Uint8Array,
): void {
  if (!(bytes instanceof Uint8Array)) {
    throw new Error(
      "Invalid CRDT update payload.",
    );
  }

  if (bytes.byteLength === 0) {
    throw new Error(
      "Empty CRDT update.",
    );
  }

  if (
    bytes.byteLength >
    BINARY_LIMITS.MAX_UPDATE_BYTES
  ) {
    throw new Error(
      "CRDT update exceeds the allowed size.",
    );
  }
}
