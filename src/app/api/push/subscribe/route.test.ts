import { createECDH, randomBytes } from "node:crypto";
import { it, expect, vi } from "vitest";
import { GET, POST, DELETE } from "./route";
const mock = vi.hoisted(() => ({
  user: vi.fn(),
  query: vi.fn(),
  one: vi.fn(),
}));
vi.mock("../../../../lib/auth/session", () => ({ getCurrentUser: mock.user }));
vi.mock("../../../../lib/db", () => ({
  withUser: (_: unknown, fn: CallableFunction) => fn(mock),
}));
const req = (method: string, body?: unknown, origin = "https://example.com") =>
  new Request("https://example.com/api/push/subscribe", {
    method,
    headers: { origin },
    body: JSON.stringify(body),
  });
it("giới hạn thao tác theo phiên, kiểm tra khóa và endpoint", async () => {
  vi.stubEnv("APP_URL", "https://example.com").stubEnv("VAPID_PUBLIC_KEY", "");
  expect((await GET(req("GET"))).status).toBe(401);
  mock.user.mockResolvedValue({ id: "me" });
  mock.one.mockResolvedValue({ n: 1 });
  expect(await (await GET(req("GET"))).json()).toEqual({
    subscriptionCount: 1,
    publicKey: null,
    pushEnabled: false,
  });
  const endpoint = "https://push.example.com/sub";
  const keys = {
    p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
    auth: randomBytes(16).toString("base64url"),
  };
  expect(
    (await POST(req("POST", { endpoint, keys }, "https://evil.com"))).status,
  ).toBe(403);
  expect((await POST(req("POST", "x".repeat(4100)))).status).toBe(413);
  expect((await POST(req("POST", { endpoint, keys: {} }))).status).toBe(400);
  expect(
    (await POST(req("POST", { endpoint: "https://localhost/test", keys })))
      .status,
  ).toBe(400);
  expect((await POST(req("POST", { endpoint, keys }))).status).toBe(200);
  expect((await DELETE(req("DELETE", { endpoint }))).status).toBe(200);
  expect(mock.query.mock.calls[1][1]).toEqual(["me", endpoint]);
  expect((await DELETE(req("DELETE", {}))).status).toBe(200);
  expect(mock.query.mock.calls[2][1]).toEqual(["me", null]);
  vi.unstubAllEnvs();
});
