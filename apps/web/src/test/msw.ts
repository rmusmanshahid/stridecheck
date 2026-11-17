import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll } from "vitest";

// The MSW pattern for component tests: call this once at the top of a test
// file with the handlers every test in it needs. The API is the only thing
// mocked; the component and its hooks run for real. A request with no handler
// fails the test, and handlers added with `server.use()` in one test are
// removed before the next. Relative paths ("/api/v1/...") resolve against the
// jsdom origin, as the app's fetch helper sends them.
export function setupMswServer(...handlers: Parameters<typeof setupServer>) {
  const server = setupServer(...handlers);
  beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
  return server;
}
