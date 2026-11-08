import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchGoogleProfile, googleAuthorizeUrl, isGoogleSignInEnabled } from "./google";
import { pkceChallenge } from "./tokens";

afterEach(() => vi.unstubAllEnvs());
const config = { clientId: "client", clientSecret: "secret" };

describe("isGoogleSignInEnabled", () => {
  it("needs both client id and secret", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
    expect(await isGoogleSignInEnabled()).toBe(true);
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    expect(await isGoogleSignInEnabled()).toBe(false);
  });
});

describe("googleAuthorizeUrl", () => {
  it("uses PKCE S256, state and the callback", () => {
    const url = new URL(googleAuthorizeUrl("client", "http://localhost:8050/auth/callback", "state-1", "verifier-1"));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: "client", redirect_uri: "http://localhost:8050/auth/callback", response_type: "code", state: "state-1",
      code_challenge: pkceChallenge("verifier-1"), code_challenge_method: "S256", scope: "openid email profile",
    });
  });
});

describe("fetchGoogleProfile", () => {
  function fetchWith(token: Response, info?: Response) {
    return vi.fn<typeof fetch>().mockResolvedValueOnce(token).mockResolvedValueOnce(info ?? Response.json({}));
  }
  it("exchanges the code with the verifier and reads userinfo", async () => {
    const fetchImpl = fetchWith(Response.json({ access_token: "at" }), Response.json({ sub: "g-1", email: " Hoa@Example.com ", email_verified: true }));
    expect(await fetchGoogleProfile(config, "code", "verifier", "http://x/auth/callback", fetchImpl)).toEqual({ sub: "g-1", email: "hoa@example.com", emailVerified: true });
    const body = fetchImpl.mock.calls[0][1]?.body as URLSearchParams;
    expect(Object.fromEntries(body)).toMatchObject({ code: "code", code_verifier: "verifier", grant_type: "authorization_code", redirect_uri: "http://x/auth/callback" });
    expect(fetchImpl.mock.calls[1][1]?.headers).toEqual({ Authorization: "Bearer at" });
  });
  it("marks unverified emails", async () => {
    const fetchImpl = fetchWith(Response.json({ access_token: "at" }), Response.json({ sub: "g-1", email: "a@b.co", email_verified: "true" }));
    expect(await fetchGoogleProfile(config, "c", "v", "r", fetchImpl)).toMatchObject({ emailVerified: false });
  });
  it.each([
    [Response.json({}, { status: 400 })],
    [Response.json({ access_token: 1 })],
  ])("returns null when the token exchange fails", async (token) => {
    expect(await fetchGoogleProfile(config, "c", "v", "r", fetchWith(token))).toBeNull();
  });
  it.each([{ email: "a@b.co" }, { sub: "g", email: "not-an-email" }, { sub: "", email: "a@b.co" }])("returns null for bad userinfo %j", async (info) => {
    expect(await fetchGoogleProfile(config, "c", "v", "r", fetchWith(Response.json({ access_token: "at" }), Response.json(info)))).toBeNull();
  });
  it("returns null on network failure", async () => {
    expect(await fetchGoogleProfile(config, "c", "v", "r", vi.fn<typeof fetch>().mockRejectedValue(new Error("offline")))).toBeNull();
  });
});
