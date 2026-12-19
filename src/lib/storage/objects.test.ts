import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseRange } from "../../features/admin/audio-files";
import {
  deleteObject,
  isValidObjectPath,
  lessonMediaUrl,
  objectResponse,
  putObject,
  signObjectUrl,
  storageDriver,
  verifyObjectSignature,
} from "./objects";

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "noidi-storage-"));
  vi.stubEnv("STORAGE_DIR", dir);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe("đường dẫn object", () => {
  it.each(["a/v1/audio.m4a", "a/v1/lesson.json", "slug/v2/video.mp4", "error-rules/missing-final-s/d1-1234567890.mp3"])("nhận %s trong lessons", (p) => expect(isValidObjectPath("lessons", p)).toBe(true));
  it.each(["../x.m4a", "a/../b.m4a", "a//b.m4a", "/a.m4a", ".hidden/a.m4a", "a/.a.m4a", "a/b.wav", "a/b.exe", "a\\b.m4a", "a/b c.m4a"])("từ chối %s trong lessons", (p) => expect(isValidObjectPath("lessons", p)).toBe(false));
  it("recordings chỉ nhận wav", () => {
    expect(isValidObjectPath("recordings", "u/a.wav")).toBe(true);
    expect(isValidObjectPath("recordings", "u/a.m4a")).toBe(false);
  });
  it("URL công khai của media bài học", () => {
    expect(lessonMediaUrl("standup-delay-b1/v1/audio.m4a")).toBe("/media/lessons/standup-delay-b1/v1/audio.m4a");
    expect(() => lessonMediaUrl("../etc/passwd")).toThrow();
  });
});

describe("đọc ghi kho local", () => {
  it("ghi, phục vụ cả file và Range, rồi xóa", async () => {
    await putObject("lessons", "s/v1/audio.m4a", new TextEncoder().encode("0123456789"));
    expect(await readFile(path.join(dir, "lessons/s/v1/audio.m4a"), "utf8")).toBe("0123456789");
    const full = await objectResponse("lessons", "s/v1/audio.m4a", null, "public");
    expect(full.status).toBe(200);
    expect(full.headers.get("content-type")).toBe("audio/mp4");
    expect(await full.text()).toBe("0123456789");
    const part = await objectResponse("lessons", "s/v1/audio.m4a", "bytes=2-4", "public");
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe("bytes 2-4/10");
    expect(await part.text()).toBe("234");
    expect((await objectResponse("lessons", "s/v1/audio.m4a", "bytes=20-", "public")).status).toBe(416);
    await deleteObject("lessons", "s/v1/audio.m4a");
    expect((await objectResponse("lessons", "s/v1/audio.m4a", null, "public")).status).toBe(404);
  });
  it("không ghi đè bản ghi đã có và không phục vụ đường dẫn sai", async () => {
    await putObject("recordings", "u/a.wav", new Uint8Array([1]));
    await expect(putObject("recordings", "u/a.wav", new Uint8Array([2]))).rejects.toMatchObject({ code: "EEXIST" });
    expect((await objectResponse("lessons", "../recordings/u/a.wav", null, "public")).status).toBe(404);
  });
});

describe("storageDriver", () => {
  it("mặc định local, chấp nhận s3 và từ chối giá trị lạ", () => {
    expect(storageDriver(undefined)).toBe("local");
    expect(storageDriver("")).toBe("local");
    expect(storageDriver("local")).toBe("local");
    expect(storageDriver("s3")).toBe("s3");
    expect(() => storageDriver("gcs")).toThrow(/STORAGE_DRIVER/);
  });

  it("STORAGE_DRIVER=s3 thiếu biến S3_* ném lỗi rõ ràng", async () => {
    vi.stubEnv("STORAGE_DRIVER", "s3");
    vi.stubEnv("S3_ENDPOINT", "");
    vi.stubEnv("S3_BUCKET", "");
    vi.stubEnv("S3_ACCESS_KEY_ID", "");
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "");
    await expect(putObject("lessons", "s/v1/audio.m4a", new Uint8Array([1]))).rejects.toThrow(/S3_ENDPOINT/);
  });
});

describe("đọc ghi kho S3", () => {
  let server: Server;
  let store: Map<string, { body: Buffer; contentType: string }>;

  beforeEach(async () => {
    store = new Map();
    server = createServer((req, res) => {
      const urlPath = req.url ?? "/";
      if (!req.headers.authorization?.startsWith("AWS4-HMAC-SHA256 ")) {
        res.writeHead(403).end();
        return;
      }
      if (req.method === "PUT") {
        const chunks: Buffer[] = [];
        req.on("data", (chunk: Buffer) => chunks.push(chunk));
        req.on("end", () => {
          if (req.headers["if-none-match"] === "*" && store.has(urlPath)) {
            res.writeHead(412).end();
            return;
          }
          store.set(urlPath, {
            body: Buffer.concat(chunks),
            contentType: String(req.headers["content-type"] ?? "application/octet-stream"),
          });
          res.writeHead(200).end();
        });
        return;
      }
      if (req.method === "GET") {
        const item = store.get(urlPath);
        if (!item) {
          res.writeHead(404).end();
          return;
        }
        const rangeHeader = typeof req.headers.range === "string" ? req.headers.range : null;
        const range = parseRange(rangeHeader, item.body.byteLength);
        if (range === "invalid") {
          res.writeHead(416, { "Content-Range": `bytes */${item.body.byteLength}` }).end();
          return;
        }
        if (range) {
          const slice = item.body.subarray(range.start, range.end + 1);
          res.writeHead(206, {
            "Content-Type": item.contentType,
            "Content-Length": String(slice.byteLength),
            "Content-Range": `bytes ${range.start}-${range.end}/${item.body.byteLength}`,
          });
          res.end(slice);
          return;
        }
        res.writeHead(200, {
          "Content-Type": item.contentType,
          "Content-Length": String(item.body.byteLength),
        });
        res.end(item.body);
        return;
      }
      if (req.method === "DELETE") {
        const existed = store.delete(urlPath);
        res.writeHead(existed ? 204 : 404).end();
        return;
      }
      res.writeHead(405).end();
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const { port } = server.address() as AddressInfo;
    vi.stubEnv("STORAGE_DRIVER", "s3");
    vi.stubEnv("S3_ENDPOINT", `http://127.0.0.1:${port}`);
    vi.stubEnv("S3_REGION", "auto");
    vi.stubEnv("S3_BUCKET", "noidi-staging");
    vi.stubEnv("S3_ACCESS_KEY_ID", "test-key");
    vi.stubEnv("S3_SECRET_ACCESS_KEY", "test-secret");
    vi.stubEnv("AUTH_SECRET", "0123456789abcdef0123456789abcdef");
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });

  it("PUT, GET 200/206/416/404, DELETE và không ghi đè khi overwrite=false", async () => {
    await putObject("lessons", "s/v1/audio.m4a", new TextEncoder().encode("0123456789"), { overwrite: true });
    expect(store.has("/noidi-staging/lessons/s/v1/audio.m4a")).toBe(true);

    const full = await objectResponse("lessons", "s/v1/audio.m4a", null, "public, max-age=60");
    expect(full.status).toBe(200);
    expect(full.headers.get("content-type")).toBe("audio/mp4");
    expect(full.headers.get("accept-ranges")).toBe("bytes");
    expect(await full.text()).toBe("0123456789");

    const part = await objectResponse("lessons", "s/v1/audio.m4a", "bytes=2-4", "public, max-age=60");
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe("bytes 2-4/10");
    expect(await part.text()).toBe("234");

    const invalidRange = await objectResponse("lessons", "s/v1/audio.m4a", "bytes=99-", "public");
    expect(invalidRange.status).toBe(416);

    await putObject("recordings", "u1/clip.wav", new Uint8Array([1, 2]));
    await expect(putObject("recordings", "u1/clip.wav", new Uint8Array([3, 4]))).rejects.toMatchObject({ code: "EEXIST" });

    await deleteObject("lessons", "s/v1/audio.m4a");
    expect((await objectResponse("lessons", "s/v1/audio.m4a", null, "public")).status).toBe(404);
  });

  it("URL ký giữ nguyên hành vi khi dùng driver S3", () => {
    const now = 1_700_000_000_000;
    const url = signObjectUrl("recordings", "u1/clip.wav", 3600, now);
    const parsed = new URL(url, "https://staging.example.com");
    expect(
      verifyObjectSignature("recordings", "u1/clip.wav", parsed.searchParams.get("expires"), parsed.searchParams.get("sig"), now + 1000),
    ).toBe(true);
    expect(
      verifyObjectSignature("recordings", "u1/clip.wav", parsed.searchParams.get("expires"), parsed.searchParams.get("sig"), now + 3_700_000),
    ).toBe(false);
  });
});
