import { DEFAULT_COOKIE_OPTIONS } from "@supabase/ssr";
import { describe, expect, it, vi } from "vitest";
import type { AppSupabaseClient } from "../supabase/client";
import { adminGateRedirect, loadCurrentUser } from "./current-user";

function fakeClient(claims: unknown = { sub: "user-id", email: "user@example.com" }, rpcResult: unknown = { data: true, error: null }) {
  const getClaims = vi.fn().mockResolvedValue({ data: { claims }, error: null });
  const rpc = vi.fn().mockResolvedValue(rpcResult);
  return { getClaims, rpc, client: { auth: { getClaims }, rpc } as unknown as AppSupabaseClient };
}

describe("loadCurrentUser", () => {
  it("loads a verified admin", async () => {
    const { client, rpc } = fakeClient();
    expect(await loadCurrentUser(client)).toEqual({ id: "user-id", email: "user@example.com", isAdmin: true });
    expect(rpc).toHaveBeenCalledWith("is_admin");
  });
  it.each([{ data: false }, { data: "true" }, { data: true, error: { message: "denied" } }, { error: { message: "failed" } }])("does not grant admin for %j", async (result) => {
    expect(await loadCurrentUser(fakeClient(undefined, result).client)).toMatchObject({ isAdmin: false });
  });
  it("does not grant admin when RPC throws", async () => {
    const { client, rpc } = fakeClient();
    rpc.mockRejectedValue(new Error("unavailable"));
    expect(await loadCurrentUser(client)).toMatchObject({ isAdmin: false });
  });
  it.each([{ data: null }, { data: { claims: { sub: 42 } } }, { data: { claims: { sub: "" } } }, { data: { claims: { sub: "id" } }, error: { message: "invalid" } }])("rejects unverified claims %j", async (result) => {
    const { client, getClaims, rpc } = fakeClient();
    getClaims.mockResolvedValue(result);
    expect(await loadCurrentUser(client)).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("handles a claims exception", async () => {
    const { client, getClaims } = fakeClient();
    getClaims.mockRejectedValue(new Error("invalid"));
    expect(await loadCurrentUser(client)).toBeNull();
  });
  it("defaults a missing email to an empty string", async () => {
    expect(await loadCurrentUser(fakeClient({ sub: "id", email: 123 }).client)).toMatchObject({ email: "" });
  });
});

describe("adminGateRedirect", () => {
  it("requires login", () => expect(adminGateRedirect(null, "/admin")).toBe("/login?next=%2Fadmin"));
  it("rejects a regular user", () => expect(adminGateRedirect({ id: "id", email: "", isAdmin: false }, "/admin")).toBe("/library?notice=no-admin"));
  it("allows admin", () => expect(adminGateRedirect({ id: "id", email: "", isAdmin: true }, "/admin")).toBeNull());
});

it("keeps session cookies for at least thirty days", () => {
  expect(DEFAULT_COOKIE_OPTIONS.maxAge).toBeGreaterThanOrEqual(30 * 24 * 3600);
});
