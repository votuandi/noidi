import { createECDH, randomBytes } from "node:crypto";
import { it, expect, vi } from "vitest";
import { GET, POST, DELETE } from "./route";
const mock = vi.hoisted(() => ({
  user: vi.fn(),
  transaction: vi.fn(),
  query: vi.fn(),
  one: vi.fn(),
}));
vi.mock("../../../../lib/auth/session", () => ({ getCurrentUser: mock.user }));
vi.mock("../../../../lib/db", () => ({
  withUser: (user: unknown, fn: CallableFunction) =>
    mock.transaction.getMockImplementation()
      ? mock.transaction(user, fn)
      : fn(mock),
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
  mock.one.mockResolvedValue({ n: 1, owned: false });
  mock.query.mockResolvedValue([{ id: "sub" }]);
  expect(await (await GET(req("GET"))).json()).toEqual({
    subscriptionCount: 1,
    currentDeviceSubscribed: false,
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
  expect(mock.query.mock.calls[1][0]).toContain(
    "order by updated_at desc,id offset 10",
  );
  expect(mock.query.mock.calls[2][1]).toEqual(["me", endpoint]);
  expect((await DELETE(req("DELETE", {}))).status).toBe(200);
  expect(mock.query.mock.calls[3][1]).toEqual(["me", null]);
  const url =
    "https://example.com/api/push/subscribe?endpoint=" +
    encodeURIComponent(endpoint);
  mock.one.mockResolvedValueOnce({ n: 1, owned: true });
  expect(
    (await (await GET(new Request(url))).json()).currentDeviceSubscribed,
  ).toBe(true);
  mock.user.mockResolvedValue({ id: "B" });
  expect(
    (await (await GET(new Request(url))).json()).currentDeviceSubscribed,
  ).toBe(false);
  expect(mock.one.mock.lastCall?.[1]).toEqual(["B", endpoint]);
  mock.one.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
  expect((await POST(req("POST", { endpoint, keys }))).status).toBe(400);
  mock.query.mockResolvedValueOnce([]);
  expect((await DELETE(req("DELETE", { endpoint }))).status).toBe(400);
  vi.unstubAllEnvs();
});

vi.mock("server-only", () => ({}));
it.runIf(process.env.NOIDI_DB_TESTS === "1")(
  "Postgres chỉ giữ 10 thiết bị và không chuyển endpoint từ admin A sang B",
  async () => {
    const { system, withUser } =
      await vi.importActual<typeof import("../../../../lib/db")>(
        "../../../../lib/db",
      );
    const a = crypto.randomUUID(),
      b = crypto.randomUUID();
    const keys = {
      p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
      auth: randomBytes(16).toString("base64url"),
    };
    const endpoint = "https://push.example.com/" + a;
    const status = async (url: string) =>
      (
        await GET(
          new Request(
            "https://example.com/api/push/subscribe?endpoint=" +
              encodeURIComponent(url),
          ),
        )
      ).json();
    await system(async (db) => {
      for (const id of [a, b])
        await db.query("insert into auth.users(id,email) values($1,$2)", [
          id,
          id + "@example.com",
        ]);
      await db.query("insert into public.admin_user(user_id) values($1)", [a]);
    });
    try {
      vi.stubEnv("APP_URL", "https://example.com");
      mock.transaction.mockImplementation(withUser);
      mock.user.mockResolvedValue({
        id: a,
        email: a + "@example.com",
        isAdmin: true,
      });
      for (let i = 0; i < 11; i++)
        expect(
          (await POST(req("POST", { endpoint: endpoint + i, keys }))).status,
        ).toBe(200);
      expect(await status(endpoint + 0)).toMatchObject({
        subscriptionCount: 10,
        currentDeviceSubscribed: false,
      });
      expect(await status(endpoint + 10)).toMatchObject({
        subscriptionCount: 10,
        currentDeviceSubscribed: true,
      });
      mock.user.mockResolvedValue({ id: b, email: b + "@example.com" });
      expect(
        (await POST(req("POST", { endpoint: endpoint + 10, keys }))).status,
      ).toBe(400);
      expect(
        (await DELETE(req("DELETE", { endpoint: endpoint + 10 }))).status,
      ).toBe(400);
      expect(await status(endpoint + 10)).toMatchObject({
        subscriptionCount: 0,
        currentDeviceSubscribed: false,
      });
      expect(
        (await POST(req("POST", { endpoint: endpoint + "B", keys }))).status,
      ).toBe(200);
      expect(await status(endpoint + 10)).toMatchObject({
        subscriptionCount: 1,
        currentDeviceSubscribed: false,
      });
    } finally {
      mock.transaction.mockReset();
      vi.unstubAllEnvs();
      await system((db) =>
        db.query("delete from auth.users where id in ($1,$2)", [a, b]),
      );
    }
  },
);
