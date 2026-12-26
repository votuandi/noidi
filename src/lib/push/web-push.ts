import {
  createECDH,
  createCipheriv,
  createPrivateKey,
  createSign,
  hkdfSync,
  randomBytes,
} from "node:crypto";
import { BlockList, isIP } from "node:net";
import { lookup } from "node:dns";
import { request } from "node:https";

const blocked = new BlockList();
for (const [ip, bits] of [
  ["0.0.0.0", 8],
  ["127.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["192.168.0.0", 16],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["224.0.0.0", 3],
  ["::", 127],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
  ["64:ff9b::", 96],
] as const)
  blocked.addSubnet(ip, bits, isIP(ip) === 6 ? "ipv6" : "ipv4");
const privateIp = (ip: string) =>
  blocked.check(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");
export function isSafePushEndpoint(url: string) {
  if (
    typeof url !== "string" ||
    url.length < 16 ||
    url.length > 2048 ||
    !url.startsWith("https://") ||
    /[\s\\]/.test(url)
  )
    return false;
  try {
    const u = new URL(url),
      host = u.hostname.replace(/^\[|\]$|\.$/g, "");
    return (
      !u.username &&
      !u.password &&
      !u.hash &&
      !u.port &&
      !/(^|\.)(localhost|local)$/.test(host) &&
      (isIP(host) ? !privateIp(host) : host.includes("."))
    );
  } catch {
    return false;
  }
}
type VapidConfig = { publicKey: string; privateKey: string; subject: string };
export function getVapidConfig(): VapidConfig | null {
  const {
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
    VAPID_SUBJECT: subject,
  } = process.env;
  if (
    !publicKey ||
    !privateKey ||
    !subject ||
    !/^(mailto:|https:\/\/).+/.test(subject)
  )
    return null;
  try {
    const key = createECDH("prime256v1");
    key.setPrivateKey(Buffer.from(privateKey, "base64url"));
    if (key.getPublicKey().toString("base64url") !== publicKey) return null;
    return { publicKey, privateKey, subject };
  } catch {
    return null;
  }
}
export const isPushFakeEnabled = () => process.env.NOIDI_PUSH_FAKE === "1";
type Keys = { p256dh: string; auth: string };
export function validPushKeys(keys: Keys) {
  try {
    const pub = Buffer.from(keys.p256dh, "base64url"),
      auth = Buffer.from(keys.auth, "base64url");
    if (
      pub.length !== 65 ||
      pub[0] !== 4 ||
      auth.length !== 16 ||
      pub.toString("base64url") !== keys.p256dh ||
      auth.toString("base64url") !== keys.auth
    )
      return false;
    const key = createECDH("prime256v1");
    key.generateKeys();
    key.computeSecret(pub);
    return true;
  } catch {
    return false;
  }
}
export function encryptWebPushPayload(plaintext: Buffer, subscription: Keys) {
  if (plaintext.length > 3993) throw new RangeError("Payload too large");
  const key = createECDH("prime256v1"),
    server = key.generateKeys(),
    client = Buffer.from(subscription.p256dh, "base64url");
  const salt = randomBytes(16);
  const ikm = Buffer.from(
    hkdfSync(
      "sha256",
      key.computeSecret(client),
      Buffer.from(subscription.auth, "base64url"),
      Buffer.concat([Buffer.from("WebPush: info\0"), client, server]),
      32,
    ),
  );
  const derive = (name: string, n: number) =>
    Buffer.from(
      hkdfSync("sha256", ikm, salt, "Content-Encoding: " + name + "\0", n),
    );
  const cipher = createCipheriv(
    "aes-128-gcm",
    derive("aes128gcm", 16),
    derive("nonce", 12),
  );
  return Buffer.concat([
    salt,
    Buffer.from([0, 0, 16, 0, 65]),
    server,
    cipher.update(Buffer.concat([plaintext, Buffer.from([2])])),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
}
export function buildVapidAuthHeader(
  endpoint: string,
  config: VapidConfig,
  nowSec = Math.floor(Date.now() / 1000),
) {
  const pub = Buffer.from(config.publicKey, "base64url");
  const key = createPrivateKey({
    format: "jwk",
    key: {
      kty: "EC",
      crv: "P-256",
      x: pub.subarray(1, 33).toString("base64url"),
      y: pub.subarray(33).toString("base64url"),
      d: config.privateKey,
    },
  });
  const encode = (v: object) =>
    Buffer.from(JSON.stringify(v)).toString("base64url");
  const token =
    encode({ typ: "JWT", alg: "ES256" }) +
    "." +
    encode({
      aud: new URL(endpoint).origin,
      exp: nowSec + 43200,
      sub: config.subject,
    });
  const sig = createSign("SHA256")
    .update(token)
    .sign({ key, dsaEncoding: "ieee-p1363" }, "base64url");
  return `vapid t=${token}.${sig}, k=${config.publicKey}`;
}
type Result =
  | { ok: true; fake?: boolean }
  | {
      ok: false;
      gone: boolean;
      ambiguous?: boolean;
      status?: number;
      error: string;
    };
export async function sendWebPush(
  subscription: Keys & { endpoint: string },
  payload: object,
  options?: { signal?: AbortSignal },
): Promise<Result> {
  const { endpoint } = subscription;
  if (!isSafePushEndpoint(endpoint))
    return { ok: false, gone: false, error: "invalid_endpoint" };
  if (isPushFakeEnabled()) return { ok: true, fake: true };
  const config = getVapidConfig();
  if (!config) return { ok: false, gone: false, error: "not_configured" };
  let attempted = false;
  try {
    const data = encryptWebPushPayload(
      Buffer.from(JSON.stringify(payload)),
      subscription,
    );
    const timeout = AbortSignal.timeout(8000);
    // Kiểm tra chính địa chỉ kết nối sau DNS, không theo redirect.
    const status = await new Promise<number>((resolve, reject) => {
      const req = request(
        endpoint,
        {
          method: "POST",
          agent: false,
          signal: options?.signal
            ? AbortSignal.any([options.signal, timeout])
            : timeout,
          lookup(host, opts, cb) {
            lookup(host, { all: true }, (err, addresses) => {
              if (
                err ||
                !addresses.length ||
                addresses.some((a) => privateIp(a.address))
              )
                return cb(err || new Error("Invalid host"), "", 4);
              if (opts.all) cb(null, addresses);
              else cb(null, addresses[0].address, addresses[0].family);
            });
          },
          headers: {
            Authorization: buildVapidAuthHeader(endpoint, config),
            TTL: "3600",
            "Content-Encoding": "aes128gcm",
            "Content-Type": "application/octet-stream",
            "Content-Length": data.length,
          },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on("error", reject);
      req.on("socket", (socket) => {
        if (socket.destroyed) return;
        if (!socket.connecting) attempted = true;
        else
          socket.once("connect", () => {
            attempted = true;
          });
      });
      req.end(data);
    });
    return status >= 200 && status < 300
      ? { ok: true }
      : {
          ok: false,
          gone: status === 404 || status === 410,
          status,
          error: "push_failed",
        };
  } catch {
    return {
      ok: false,
      gone: false,
      ambiguous: attempted,
      error: "push_failed",
    };
  }
}
