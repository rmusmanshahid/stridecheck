import { describe, expect, it } from "vitest";
import { createApp } from "./index.ts";

describe("createApp", () => {
  it("returns an Express app", () => {
    const app = createApp();
    expect(typeof app).toBe("function");
    expect(typeof app.listen).toBe("function");
  });
});
