import { DEMO_CLINICIANS, DEMO_PASSWORD } from "@stridecheck/shared";
import { fireEvent, screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { setupMswServer } from "@/test/msw";
import { renderWithQueryClient } from "@/test/render";
import LoginPage from "./page";

// Test U0.1: the login page lists every demo account the seed creates (from
// the shared list), and a "Use" button fills in the form without signing in.

// useRouter() throws outside a Next.js app; the form only needs replace().
const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

let loginCalls = 0;

setupMswServer(
  // Not signed in when the page loads.
  http.get("/api/v1/auth/me", () =>
    HttpResponse.json({ error: { code: "UNAUTHENTICATED", message: "Not signed in", details: [] } }, { status: 401 }),
  ),
  http.post("/api/v1/auth/login", () => {
    loginCalls += 1;
    return HttpResponse.json({ error: { code: "INVALID_CREDENTIALS", message: "No", details: [] } }, { status: 401 });
  }),
);

beforeEach(() => {
  loginCalls = 0;
  router.replace.mockReset();
});

const demoBox = () => screen.getByRole("region", { name: "Demo accounts" });

describe("Login page demo accounts (test U0.1)", () => {
  it("lists every demo account under its clinician, with a Use button each, and the password", () => {
    renderWithQueryClient(<LoginPage />);
    const box = demoBox();

    for (const clinician of DEMO_CLINICIANS) {
      const group = within(box).getByRole("region", { name: clinician.displayName });
      for (const email of [clinician.email, ...clinician.patients.map((patient) => patient.email)]) {
        expect(within(group).getByText(email)).toBeTruthy();
        expect(within(group).getByRole("button", { name: `Use ${email}` })).toBeTruthy();
      }
    }
    expect(within(box).getAllByRole("button", { name: /^Use / })).toHaveLength(18);
    expect(within(box).getByText(DEMO_PASSWORD)).toBeTruthy();
  });

  it("a Use button fills in the email and password and moves focus to Sign in, without signing in", () => {
    renderWithQueryClient(<LoginPage />);

    fireEvent.click(within(demoBox()).getByRole("button", { name: "Use patient.six@example.test" }));

    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("patient.six@example.test");
    expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe(DEMO_PASSWORD);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Sign in" }));
    expect(loginCalls).toBe(0);
    expect(router.replace).not.toHaveBeenCalled();
  });
});
