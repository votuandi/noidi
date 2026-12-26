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
