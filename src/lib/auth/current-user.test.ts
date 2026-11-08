import { describe, expect, it, vi } from "vitest";
import { SESSION_TTL_SECONDS, sessionCookieOptions } from "./cookie";
import { adminGateRedirect, loadCurrentUser } from "./current-user";

const token = "a".repeat(43);

describe("loadCurrentUser", () => {
  it("loads a verified admin", async () => {
    const read = vi.fn().mockResolvedValue({ id: "user-id", email: "user@example.com", isAdmin: true });
    expect(await loadCurrentUser(token, read)).toEqual({ id: "user-id", email: "user@example.com", isAdmin: true });
    expect(read).toHaveBeenCalledWith(token);
  });
  it.each([false, "true", undefined, 1])("does not grant admin for %j", async (isAdmin) => {
    const read = vi.fn().mockResolvedValue({ id: "id", email: "a@b.co", isAdmin });
    expect(await loadCurrentUser(token, read)).toMatchObject({ isAdmin: false });
  });
  it.each([undefined, "", "short", "a".repeat(44), "a".repeat(42) + "!"])("rejects malformed token %j without a lookup", async (value) => {
    const read = vi.fn();
    expect(await loadCurrentUser(value, read)).toBeNull();
    expect(read).not.toHaveBeenCalled();
  });
  it.each([null, { id: "" }, { id: 42 }])("rejects missing or invalid sessions %j", async (session) => {
    expect(await loadCurrentUser(token, vi.fn().mockResolvedValue(session))).toBeNull();
  });
  it("treats a lookup failure as signed out", async () => {
    expect(await loadCurrentUser(token, vi.fn().mockRejectedValue(new Error("db down")))).toBeNull();
  });
  it("defaults a missing email to an empty string", async () => {
    expect(await loadCurrentUser(token, vi.fn().mockResolvedValue({ id: "id", email: 123, isAdmin: false }))).toMatchObject({ email: "" });
  });
});

describe("adminGateRedirect", () => {
  it("requires login", () => expect(adminGateRedirect(null, "/admin")).toBe("/login?next=%2Fadmin"));
  it("rejects a regular user", () => expect(adminGateRedirect({ id: "id", email: "", isAdmin: false }, "/admin")).toBe("/library?notice=no-admin"));
  it("allows admin", () => expect(adminGateRedirect({ id: "id", email: "", isAdmin: true }, "/admin")).toBeNull());
});

it("keeps session cookies httpOnly for at least thirty days", () => {
  const options = sessionCookieOptions();
  expect(SESSION_TTL_SECONDS).toBeGreaterThanOrEqual(30 * 24 * 3600);
  expect(options).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_TTL_SECONDS });
});
