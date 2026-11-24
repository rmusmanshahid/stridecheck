import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/session";
import { setupMswServer } from "@/test/msw";
import { renderWithQueryClient } from "@/test/render";
import { SignedInShell } from "./signed-in-shell";

// Test U1.3: the signed-in shell's header. Each role sees only its own links
// in the "Main" navigation, the current page is marked with
// aria-current="page", the wordmark goes to the user's home, and the header
// says who is signed in and as what. /auth/me is mocked with MSW; the router
// and the current path are mocked, because they only exist in a Next.js app.

const navigation = vi.hoisted(() => ({ pathname: "/patient", replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  usePathname: () => navigation.pathname,
  useRouter: () => ({ replace: navigation.replace }),
}));

const PATIENT: Me = { id: "user-1", role: "PATIENT", displayName: "Test Patient" };
const CLINICIAN: Me = { id: "user-2", role: "CLINICIAN", displayName: "Dr Test" };

let me: Me = PATIENT;
setupMswServer(http.get("/api/v1/auth/me", () => HttpResponse.json(me)));

beforeEach(() => {
  navigation.replace.mockReset();
});

async function renderAt(pathname: string, user: Me) {
  navigation.pathname = pathname;
  me = user;
  renderWithQueryClient(
    <SignedInShell>
      <p>Page content</p>
    </SignedInShell>,
  );
  return screen.findByRole("navigation", { name: "Main" });
}

const linkNames = (nav: HTMLElement) => within(nav).getAllByRole("link").map((link) => link.textContent);
const currentLinks = (nav: HTMLElement) =>
  within(nav)
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);

describe("Signed-in shell header (test U1.3)", () => {
  it.each([
    { pathname: "/patient", current: ["Today"] },
    { pathname: "/patient/history", current: ["History"] },
  ])("a patient on $pathname sees Today and History, with $current marked as the current page", async ({ pathname, current }) => {
    const nav = await renderAt(pathname, PATIENT);

    expect(linkNames(nav)).toEqual(["Today", "History"]);
    expect(currentLinks(nav)).toEqual(current);
  });

  it("a clinician sees only Patients, marked as current on /clinician", async () => {
    const nav = await renderAt("/clinician", CLINICIAN);

    expect(linkNames(nav)).toEqual(["Patients"]);
    expect(currentLinks(nav)).toEqual(["Patients"]);
  });

  it("on a patient record no link is marked as the current page", async () => {
    const nav = await renderAt("/clinician/patients/11111111-1111-4111-8111-111111111111", CLINICIAN);

    expect(linkNames(nav)).toEqual(["Patients"]);
    expect(currentLinks(nav)).toEqual([]);
  });

  it.each([
    { user: PATIENT, pathname: "/patient", home: "/patient", says: "Signed in as Test Patient (patient)" },
    { user: CLINICIAN, pathname: "/clinician", home: "/clinician", says: "Signed in as Dr Test (clinician)" },
  ])("the wordmark goes to $home and the header says $says", async ({ user, pathname, home, says }) => {
    await renderAt(pathname, user);
    const banner = screen.getByRole("banner");

    expect(within(banner).getByRole("link", { name: "StrideCheck" }).getAttribute("href")).toBe(home);
    expect(within(banner).getByText(says)).toBeTruthy();
    expect(navigation.replace).not.toHaveBeenCalled();
  });
});
