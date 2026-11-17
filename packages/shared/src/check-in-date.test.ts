import { describe, expect, it } from "vitest";
import { checkInDate } from "./check-in-date.ts";

describe("checkInDate", () => {
  it.each([
    {
      name: "summer (BST): 23:30 UTC is already the next day in London",
      submittedAt: "2026-07-01T23:30:00Z",
      expected: "2026-07-02",
    },
    {
      name: "winter (GMT): 23:30 UTC is the same day in London",
      submittedAt: "2026-01-15T23:30:00Z",
      expected: "2026-01-15",
    },
  ])("$name", ({ submittedAt, expected }) => {
    expect(checkInDate(new Date(submittedAt))).toBe(expected);
  });
});
