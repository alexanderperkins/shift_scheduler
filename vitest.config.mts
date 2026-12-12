import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}", ".claude/hooks/**/*.mjs", "scripts/**/*.mjs"],
      exclude: ["src/generated/**"],
      reporter: ["text", "html", "json-summary"],
      // Issue #15: the coverage run (and so CI) fails below 70% on any metric.
      thresholds: { statements: 70, branches: 70, functions: 70, lines: 70 },
    },
  },
});
