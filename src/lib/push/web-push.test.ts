import { EventEmitter } from "node:events";
import {
  createECDH,
  createDecipheriv,
  createPublicKey,
  verify,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { it, expect, vi, afterEach } from "vitest";
import {
  buildVapidAuthHeader,
  encryptWebPushPayload,
  isSafePushEndpoint,
  sendWebPush,
  validPushKeys,
} from "./web-push";
const client = createECDH("prime256v1"),
  pub = client.generateKeys(),
  auth = randomBytes(16);
const sub = {
  endpoint: "https://push.example.com/token",
  p256dh: pub.toString("base64url"),
  auth: auth.toString("base64url"),
};
afterEach(() => {
  vi.unstubAllEnvs();
});
it("giải mã bản ghi RFC 8291", () => {
  expect(validPushKeys(sub)).toBe(true);
  const plain = Buffer.from("Đến giờ học");
  const data = encryptWebPushPayload(plain, sub);
  expect(data.readUInt32BE(16)).toBe(4096);
  const server = data.subarray(21, 21 + data[20]);
  const ikm = Buffer.from(
    hkdfSync(
      "sha256",
      client.computeSecret(server),
      auth,
      Buffer.concat([Buffer.from("WebPush: info\0"), pub, server]),
      32,
    ),
  );
  const key = (info: string, n: number) =>
    Buffer.from(hkdfSync("sha256", ikm, data.subarray(0, 16), info, n));
  const decipher = createDecipheriv(
    "aes-128-gcm",
    key("Content-Encoding: aes128gcm\0", 16),
    key("Content-Encoding: nonce\0", 12),
  );
  decipher.setAuthTag(data.subarray(-16));
  expect(
    Buffer.concat([decipher.update(data.subarray(86, -16)), decipher.final()]),
  ).toEqual(Buffer.concat([plain, Buffer.from([2])]));
});
it("xác minh JWT ES256", () => {
  const config = {
    publicKey: sub.p256dh,
    privateKey: client.getPrivateKey().toString("base64url"),
    subject: "mailto:a@example.com",
  };
  const [h, p, s] = buildVapidAuthHeader(sub.endpoint, config, 1)
    .slice(8)
    .split(",")[0]
    .split(".");
  const key = createPublicKey({
    format: "jwk",
    key: {
      crv: "P-256",
      kty: "EC",
      x: pub.subarray(1, 33).toString("base64url"),
      y: pub.subarray(33).toString("base64url"),
    },
  });
  expect(
    verify(
      "sha256",
      Buffer.from(h + "." + p),
      { key, dsaEncoding: "ieee-p1363" },
      Buffer.from(s, "base64url"),
    ),
  ).toBe(true);
  expect(JSON.parse(Buffer.from(p, "base64url").toString())).toEqual({
    aud: "https://push.example.com",
    exp: 43201,
    sub: config.subject,
  });
});
it("chặn HTTP và IP nội bộ", () => {
  expect(isSafePushEndpoint("http://push.example.com/test")).toBe(false);
  for (const host of [
    "localhost",
    "x.local",
    "127.1",
    "10.1.1.1",
    "172.31.1.1",
    "192.168.1.1",
    "169.254.169.254",
    "[::1]",
    "[::ffff:127.0.0.1]",
    "[fd00::1]",
    "[fe80::1]",
  ])
    expect(isSafePushEndpoint("https://" + host + "/testing"), host).toBe(
      false,
    );
});
it("thiếu khóa chỉ giả lập với 1", async () => {
  vi.stubEnv("VAPID_PRIVATE_KEY", "").stubEnv("NOIDI_PUSH_FAKE", "true");
  expect(await sendWebPush(sub, {})).toMatchObject({
    ok: false,
    error: "not_configured",
  });
  vi.stubEnv("NOIDI_PUSH_FAKE", "1");
  expect(await sendWebPush(sub, {})).toEqual({ ok: true, fake: true });
});

const net = vi.hoisted(() => ({ request: vi.fn(), lookup: vi.fn() }));
vi.mock("node:https", () => ({ request: net.request }));
vi.mock("node:dns", () => ({ lookup: net.lookup }));

it.each([
  302,
  410,
  503,
  "timeout",
  "connected timeout",
  "mixed DNS",
  "ENOTFOUND",
  "ECONNREFUSED",
])(
  "phản hồi %s không theo redirect, phân biệt mất phản hồi",
  async (outcome) => {
    vi.stubEnv("NOIDI_PUSH_FAKE", "0")
      .stubEnv("VAPID_PUBLIC_KEY", sub.p256dh)
      .stubEnv(
        "VAPID_PRIVATE_KEY",
        client.getPrivateKey().toString("base64url"),
      )
      .stubEnv("VAPID_SUBJECT", "mailto:test@example.com");
    net.lookup.mockImplementation((_, opts, cb) =>
      outcome === "ENOTFOUND"
        ? cb(new Error("ENOTFOUND"))
        : cb(null, [
            { address: "8.8.8.8", family: 4 },
            { address: "127.0.0.1", family: 4 },
          ]),
    );
    net.request.mockReset().mockImplementation((_, options, respond) => {
      const req = new EventEmitter();
      const socket = Object.assign(new EventEmitter(), {
        connecting: outcome !== "connected timeout",
      });
      return Object.assign(req, {
        end() {
          req.emit("socket", socket);
          if (outcome === "mixed DNS" || outcome === "ENOTFOUND") {
            options.lookup(
              "push.example.com",
              { all: true },
              (error: Error) => {
                if (error) req.emit("error", error);
                else respond({ statusCode: 200, resume: vi.fn() });
              },
            );
            return;
          }
          if (outcome === "ECONNREFUSED") {
            req.emit("error", new Error(outcome));
            return;
          }
          if (socket.connecting) socket.emit("connect");
          if (typeof outcome === "string")
            req.emit("error", new Error("timeout"));
          else respond({ statusCode: outcome, resume: vi.fn() });
        },
      });
    });
    const result = await sendWebPush(sub, { title: "A" });
    expect(net.request).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ ok: false, gone: outcome === 410 });
    if (typeof outcome === "string")
      expect(result).toMatchObject({ ambiguous: outcome.endsWith("timeout") });
    if (typeof outcome === "number")
      expect(result).toMatchObject({ status: outcome });
  },
);
