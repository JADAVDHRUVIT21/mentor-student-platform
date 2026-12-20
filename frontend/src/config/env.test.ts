import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
});

describe("environment endpoints", () => {
  it("normalizes localhost API and WebSocket URLs to IPv4 in development", async () => {
    vi.stubEnv("DEV", true);
    vi.stubEnv("PROD", false);
    vi.stubEnv("VITE_BACKEND_URL", "http://localhost:8000");
    vi.stubEnv(
      "VITE_API_BASE_URL",
      "http://localhost:8000/api/v1",
    );
    vi.stubEnv(
      "VITE_WS_BASE_URL",
      "ws://localhost:8000/api/v1/ws",
    );

    const { env } = await import("./env");

    expect(env.BACKEND_URL).toBe("http://127.0.0.1:8000");
    expect(env.API_BASE_URL).toBe(
      "http://127.0.0.1:8000/api/v1",
    );
    expect(env.WS_BASE_URL).toBe(
      "ws://127.0.0.1:8000/api/v1/ws",
    );
  });
});
