import { createHash, createHmac } from "node:crypto";

/**
 * Driver S3-compatible thuần Node (AWS Signature Version 4 + fetch).
 * Dùng chung cho cả app Next.js (src/lib/storage/objects.ts) và các script DB/Storage (db/scripts/).
 * Hỗ trợ Cloudflare R2, MinIO, AWS S3 (URL path-style).
 */

const EMPTY_SHA256 = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

function sha256Hex(data) {
  return createHash("sha256").update(data).digest("hex");
}

function hmac(key, data) {
  return createHmac("sha256", key).update(data).digest();
}

function hmacHex(key, data) {
  return createHmac("sha256", key).update(data).digest("hex");
}

/**
 * @typedef {{ endpoint: string; region: string; bucket: string; accessKeyId: string; secretAccessKey: string }} S3Config
 */

/**
 * Đọc cấu hình S3 từ biến môi trường. Không bao giờ đưa giá trị secret vào thông báo lỗi.
 * @param {Record<string, string | undefined>} [env]
 * @returns {S3Config}
 */
export function s3ConfigFromEnv(env = process.env) {
  const endpointRaw = env.S3_ENDPOINT?.trim();
  const bucket = env.S3_BUCKET?.trim();
  const accessKeyId = env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY?.trim();
  const region = env.S3_REGION?.trim() || "auto";

  const missing = [];
  if (!endpointRaw) missing.push("S3_ENDPOINT");
  if (!bucket) missing.push("S3_BUCKET");
  if (!accessKeyId) missing.push("S3_ACCESS_KEY_ID");
  if (!secretAccessKey) missing.push("S3_SECRET_ACCESS_KEY");
  if (missing.length > 0) {
    throw new Error(`Thiếu biến môi trường kho S3: ${missing.join(", ")}`);
  }

  let parsed;
  try {
    parsed = new URL(endpointRaw);
  } catch {
    throw new Error("S3_ENDPOINT không phải URL hợp lệ (cần http:// hoặc https://)");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("S3_ENDPOINT chỉ chấp nhận giao thức http: hoặc https:");
  }
  if (parsed.search || parsed.hash || parsed.username || parsed.password) {
    throw new Error("S3_ENDPOINT không được chứa query, hash hoặc thông tin đăng nhập");
  }

  const endpoint = endpointRaw.replace(/\/+$/, "");
  return { endpoint, region, bucket, accessKeyId, secretAccessKey };
}

/** Mã hóa theo RFC 3986 như SigV4 yêu cầu (encodeURIComponent bỏ sót !'()*). */
function encodeQueryPart(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

function canonicalQuery(query) {
  return Object.entries(query)
    .map(([name, value]) => [encodeQueryPart(name), encodeQueryPart(value)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([name, value]) => `${name}=${value}`)
    .join("&");
}

/**
 * Ký request S3 theo AWS Signature Version 4 (path-style).
 * `key` rỗng = thao tác trên bucket (ví dụ liệt kê object); `query` được sắp xếp và ký cùng request.
 * @param {{ config: S3Config; method: "GET" | "PUT" | "DELETE"; key: string; query?: Record<string, string>; headers?: Record<string, string>; payloadHash: string; now?: Date }} opts
 * @returns {{ url: string; headers: Record<string, string> }}
 */
export function signS3Request({ config, method, key, query = {}, headers = {}, payloadHash, now = new Date() }) {
  const encodedKey = key.split("/").map(encodeURIComponent).join("/");
  const queryString = canonicalQuery(query);
  const base = `${config.endpoint}/${encodeURIComponent(config.bucket)}${encodedKey ? `/${encodedKey}` : ""}`;
  const url = queryString ? `${base}?${queryString}` : base;
  const parsed = new URL(url);

  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${config.region}/s3/aws4_request`;

  /** @type {Record<string, string>} */
  const normalized = {
    host: parsed.host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  /** @type {Record<string, string>} */
  const outHeaders = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };

  for (const [rawName, rawValue] of Object.entries(headers)) {
    const name = rawName.toLowerCase();
    if (name === "host" || name === "authorization") continue;
    const value = String(rawValue).trim().replace(/\s+/g, " ");
    normalized[name] = value;
    outHeaders[name] = value;
  }

  const sortedNames = Object.keys(normalized).sort();
  const canonicalHeaders = sortedNames.map((name) => `${name}:${normalized[name]}\n`).join("");
  const signedHeaders = sortedNames.join(";");
  const canonicalRequest = [
    method,
    parsed.pathname,
    queryString,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${config.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, config.region);
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = hmacHex(kSigning, stringToSign);

  outHeaders.Authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return { url, headers: outHeaders };
}

/**
 * Tải một object lên kho S3. Khi overwrite !== true, gửi If-None-Match: * và chuyển 412 thành lỗi EEXIST.
 * @param {S3Config} config
 * @param {string} key
 * @param {Uint8Array} data
 * @param {string} contentType
 * @param {{ overwrite?: boolean; fetchImpl?: typeof fetch }} [opts]
 * @returns {Promise<void>}
 */
export async function s3PutObject(config, key, data, contentType, opts = {}) {
  const { overwrite = false, fetchImpl = fetch } = opts;
  const payloadHash = sha256Hex(data);
  /** @type {Record<string, string>} */
  const extraHeaders = { "content-type": contentType };
  if (overwrite !== true) extraHeaders["if-none-match"] = "*";

  const { url, headers } = signS3Request({
    config,
    method: "PUT",
    key,
    headers: extraHeaders,
    payloadHash,
  });

  const res = await fetchImpl(url, { method: "PUT", headers, body: /** @type {BodyInit} */ (data) });
  if (res.status === 412) {
    await res.body?.cancel().catch(() => {});
    /** @type {Error & { code?: string }} */
    const err = new Error("Object đã tồn tại");
    err.code = "EEXIST";
    throw err;
  }
  if (!res.ok) {
    await res.body?.cancel().catch(() => {});
    throw new Error(`S3 PUT thất bại (HTTP ${res.status})`);
  }
  await res.body?.cancel().catch(() => {});
}

/**
 * Xóa một object khỏi kho S3. Coi 200, 204, 404 là thành công.
 * @param {S3Config} config
 * @param {string} key
 * @param {{ fetchImpl?: typeof fetch }} [opts]
 * @returns {Promise<void>}
 */
export async function s3DeleteObject(config, key, opts = {}) {
  const { fetchImpl = fetch } = opts;
  const { url, headers } = signS3Request({
    config,
    method: "DELETE",
    key,
    payloadHash: EMPTY_SHA256,
  });

  const res = await fetchImpl(url, { method: "DELETE", headers });
  await res.body?.cancel().catch(() => {});
  if (res.status === 200 || res.status === 204 || res.status === 404) return;
  throw new Error(`S3 DELETE thất bại (HTTP ${res.status})`);
}

/**
 * Đọc object từ kho S3 và trả về Response chuẩn cho route /media (200/206/404/416).
 * @param {S3Config} config
 * @param {string} key
 * @param {{ rangeHeader: string | null; cacheControl: string; contentType: string; fetchImpl?: typeof fetch }} opts
 * @returns {Promise<Response>}
 */
export async function s3GetObjectResponse(config, key, { rangeHeader, cacheControl, contentType, fetchImpl = fetch }) {
  /** @type {Record<string, string>} */
  const extraHeaders = {};
  if (rangeHeader && rangeHeader.trim()) {
    extraHeaders.range = rangeHeader.trim();
  }

  const { url, headers } = signS3Request({
    config,
    method: "GET",
    key,
    headers: extraHeaders,
    payloadHash: EMPTY_SHA256,
  });

  const res = await fetchImpl(url, { method: "GET", headers });
  const baseHeaders = {
    "Accept-Ranges": "bytes",
    "Cache-Control": cacheControl,
    "X-Content-Type-Options": "nosniff",
  };

  if (res.status === 404) {
    await res.body?.cancel().catch(() => {});
    return new Response(null, { status: 404, headers: baseHeaders });
  }

  if (res.status === 416) {
    await res.body?.cancel().catch(() => {});
    const contentRange = res.headers.get("content-range");
    return new Response(null, {
      status: 416,
      headers: contentRange ? { ...baseHeaders, "Content-Range": contentRange } : baseHeaders,
    });
  }

  if (res.status === 200 || res.status === 206) {
    const outHeaders = {
      ...baseHeaders,
      "Content-Type": res.headers.get("content-type") || contentType,
    };
    const contentLength = res.headers.get("content-length");
    if (contentLength) outHeaders["Content-Length"] = contentLength;
    if (res.status === 206) {
      const contentRange = res.headers.get("content-range");
      if (contentRange) outHeaders["Content-Range"] = contentRange;
    }
    return new Response(res.body, { status: res.status, headers: outHeaders });
  }

  await res.body?.cancel().catch(() => {});
  throw new Error(`S3 GET thất bại (HTTP ${res.status})`);
}

/**
 * Đọc trọn một object vào bộ nhớ; null khi object không tồn tại (404).
 * @param {S3Config} config
 * @param {string} key
 * @param {{ fetchImpl?: typeof fetch }} [opts]
 * @returns {Promise<Uint8Array | null>}
 */
export async function s3GetObjectBytes(config, key, opts = {}) {
  const { fetchImpl = fetch } = opts;
  const { url, headers } = signS3Request({ config, method: "GET", key, payloadHash: EMPTY_SHA256 });
  const res = await fetchImpl(url, { method: "GET", headers });
  if (res.ok) return new Uint8Array(await res.arrayBuffer());
  await res.body?.cancel().catch(() => {});
  if (res.status === 404) return null;
  throw new Error(`S3 GET thất bại (HTTP ${res.status})`);
}

const XML_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(text) {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (_, hex, dec, name) =>
    name ? XML_ENTITIES[name.toLowerCase()] : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)));
}

/**
 * Liệt kê mọi key có tiền tố `prefix` (ListObjectsV2, tự đi hết các trang).
 * @param {S3Config} config
 * @param {string} prefix
 * @param {{ fetchImpl?: typeof fetch }} [opts]
 * @returns {Promise<string[]>}
 */
export async function s3ListObjects(config, prefix, opts = {}) {
  const { fetchImpl = fetch } = opts;
  /** @type {string[]} */
  const keys = [];
  /** @type {string | null} */
  let token = null;
  for (;;) {
    /** @type {Record<string, string>} */
    const query = { "list-type": "2", prefix };
    if (token) query["continuation-token"] = token;
    const { url, headers } = signS3Request({ config, method: "GET", key: "", query, payloadHash: EMPTY_SHA256 });
    const res = await fetchImpl(url, { method: "GET", headers });
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new Error(`S3 LIST thất bại (HTTP ${res.status})`);
    }
    const xml = await res.text();
    // Trả lời lạ (ví dụ trang HTML của proxy) không được hiểu nhầm là "không có file".
    if (!xml.includes("<ListBucketResult")) throw new Error("S3 LIST trả về nội dung không hợp lệ");
    for (const match of xml.matchAll(/<Key>([^<]*)<\/Key>/g)) keys.push(decodeXml(match[1]));
    if (!/<IsTruncated>\s*true\s*<\/IsTruncated>/.test(xml)) return keys;
    const next = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(xml);
    const nextToken = next ? decodeXml(next[1]) : null;
    if (!nextToken || nextToken === token) throw new Error("S3 LIST thiếu ContinuationToken cho trang kế tiếp");
    token = nextToken;
  }
}
