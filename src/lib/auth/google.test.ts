import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isGoogleSignInEnabled } from "./google";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://localhost:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "public-test-key");
});
afterEach(() => vi.unstubAllEnvs());

describe("isGoogleSignInEnabled", () => {
  it("only enables Google when settings explicitly allow it", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ external: { google: true } }));
    expect(await isGoogleSignInEnabled(fetchImpl)).toBe(true);
    expect(fetchImpl).toHaveBeenCalledWith("http://localhost:54321/auth/v1/settings", { headers: { apikey: "public-test-key" }, cache: "no-store" });
  });
  it.each([false, "true", undefined])("disables Google for %s", async (google) => {
    expect(await isGoogleSignInEnabled(vi.fn<typeof fetch>().mockResolvedValue(Response.json({ external: { google } })))).toBe(false);
  });
  it.each([Response.json({}, { status: 500 }), new Response("invalid json")])("handles HTTP and JSON failures", async (response) => {
    expect(await isGoogleSignInEnabled(vi.fn<typeof fetch>().mockResolvedValue(response))).toBe(false);
  });
  it("handles network failure", async () => {
    expect(await isGoogleSignInEnabled(vi.fn<typeof fetch>().mockRejectedValue(new Error("offline")))).toBe(false);
  });
  it.each(["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"])("does not fetch without %s", async (name) => {
    vi.stubEnv(name, "");
    const fetchImpl = vi.fn<typeof fetch>();
    expect(await isGoogleSignInEnabled(fetchImpl)).toBe(false);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
