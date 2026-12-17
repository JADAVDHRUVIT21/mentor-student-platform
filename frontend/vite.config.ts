
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/* ==========================================
   Vite Application Configuration
========================================== */

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
});