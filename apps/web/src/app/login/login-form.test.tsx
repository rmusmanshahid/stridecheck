import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ME_KEY, type Me } from "@/lib/session";
import { LOGIN_MESSAGES, LoginForm } from "./login-form";

// useRouter() throws outside a Next.js app; the tests only need replace().
const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const LOGIN = "/api/v1/auth/login";

const server = setupServer(
  // Not signed in when the form loads.
  http.get("/api/v1/auth/me", () =>
    HttpResponse.json({ error: { code: "UNAUTHENTICATED", message: "Not signed in", details: [] } }, { status: 401 }),
  ),
);

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

let queryClient: QueryClient;

beforeEach(() => {
  router.replace.mockReset();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

function renderForm() {
  render(
    <QueryClientProvider client={queryClient}>
      <LoginForm />
    </QueryClientProvider>,
  );
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "someone@example.test" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "a-password" } });
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
}

describe("LoginForm errors", () => {
  it("shows the generic credentials message on a 401", async () => {
    server.use(
      http.post(LOGIN, () =>
        HttpResponse.json(
          { error: { code: "INVALID_CREDENTIALS", message: "Invalid email or password", details: [] } },
          { status: 401 },
        ),
      ),
    );
    renderForm();

    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(LOGIN_MESSAGES.credentials));
    expect(router.replace).not.toHaveBeenCalled();
  });

  it("shows a separate try-again-later message on a 429", async () => {
    server.use(
      http.post(LOGIN, () =>
        HttpResponse.json(
          {
            error: {
              code: "RATE_LIMITED",
              message: "Too many failed login attempts. Try again later.",
              details: [],
            },
          },
          { status: 429 },
        ),
      ),
    );
    renderForm();

    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe(LOGIN_MESSAGES.rateLimited));
    expect(LOGIN_MESSAGES.rateLimited).not.toBe(LOGIN_MESSAGES.credentials);
    expect(router.replace).not.toHaveBeenCalled();
  });
});

describe("LoginForm success", () => {
  it.each([
    { role: "PATIENT", home: "/patient" },
    { role: "CLINICIAN", home: "/clinician" },
  ] as const)("caches the user and then redirects a $role to $home", async ({ role, home }) => {
    const user: Me = { id: "user-1", role, displayName: "Test User" };
    server.use(http.post(LOGIN, () => HttpResponse.json(user)));
    let cachedAtRedirect: unknown;
    router.replace.mockImplementation(() => {
      cachedAtRedirect = queryClient.getQueryData(ME_KEY);
    });
    renderForm();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith(home));
    expect(router.replace).toHaveBeenCalledTimes(1);
    expect(cachedAtRedirect).toEqual(user);
  });
});
