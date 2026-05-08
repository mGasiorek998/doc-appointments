import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ZodError } from "zod";

describe("env", () => {
  const ORIGINAL_JWT_SECRET = process.env.JWT_SECRET;

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    if (ORIGINAL_JWT_SECRET === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = ORIGINAL_JWT_SECRET;
    }
  });

  it("throws a ZodError when JWT_SECRET is missing", async () => {
    delete process.env.JWT_SECRET;

    let caught: unknown;
    try {
      await import("./env.js");
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeDefined();
    expect(caught).toBeInstanceOf(ZodError);
    expect(JSON.stringify(caught)).toContain("JWT_SECRET");
  });

  it("throws a ZodError when JWT_SECRET is an empty string", async () => {
    process.env.JWT_SECRET = "";

    let caught: unknown;
    try {
      await import("./env.js");
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeDefined();
    expect(caught).toBeInstanceOf(ZodError);
    expect(JSON.stringify(caught)).toContain("JWT_SECRET");
  });
});
