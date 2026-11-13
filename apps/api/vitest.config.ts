import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "test/**/*.test.ts"],
    // Applies migrations to stridecheck_test once per run (its own process).
    globalSetup: ["test/global-setup.ts"],
    // Points DATABASE_URL at TEST_DATABASE_URL in every test file.
    setupFiles: ["test/setup-env.ts"],
    // All API test files share the one test database, so run them one at a time.
    fileParallelism: false,
    passWithNoTests: true,
  },
});
