import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],

  test: {
    environment: "jsdom",

    globals: true,

    setupFiles: ["./src/test/setup.ts"],

    include: [
      "src/**/*.test.{ts,tsx}",
      "src/**/*.spec.{ts,tsx}",
    ],

    exclude: [
      "node_modules",
      "dist",
      "coverage",
    ],

    clearMocks: true,

    restoreMocks: true,

    mockReset: true,

    testTimeout: 10000,

    hookTimeout: 10000,
  },
});