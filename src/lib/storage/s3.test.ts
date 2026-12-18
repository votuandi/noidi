import { describe, expect, it, vi } from "vitest";
import {
  s3ConfigFromEnv,
  s3DeleteObject,
  s3GetObjectResponse,
  s3PutObject,
  signS3Request,
  type S3Config,
} from "./s3.mjs";

const SAMPLE_CONFIG: S3Config = {
  endpoint: "https://acct123.r2.cloudflarestorage.com",
  region: "auto",
  bucket: "noidi-staging",
  accessKeyId: "AKIAEXAMPLEKEY",
  secretAccessKey: "super-secret-value-do-not-leak",
};

describe("s3ConfigFromEnv", () => {
  it("đọc đủ biến, bỏ dấu / cuối endpoint và mặc định region=auto", () => {
    const cfg = s3ConfigFromEnv({
      S3_ENDPOINT: "https://acct123.r2.cloudflarestorage.com///",
      S3_BUCKET: "noidi-staging",
      S3_ACCESS_KEY_ID: "key-1",
      S3_SECRET_ACCESS_KEY: "secret-1",
    });
    expect(cfg).toEqual({
      endpoint: "https://acct123.r2.cloudflarestorage.com",
      region: "auto",
      bucket: "noidi-staging",
      accessKeyId: "key-1",
      secretAccessKey: "secret-1",
    });
  });

  it.each([
    "https://r2.example.com?foo=1",
    "https://r2.example.com#frag",
    "https://user:pass@r2.example.com",
  ])("từ chối S3_ENDPOINT có query/hash/credentials: %s", (badEndpoint) => {
    expect(() =>
      s3ConfigFromEnv({
        S3_ENDPOINT: badEndpoint,
        S3_BUCKET: "noidi-staging",
        S3_ACCESS_KEY_ID: "key-1",
        S3_SECRET_ACCESS_KEY: "secret-1",
      }),
    ).toThrow(/S3_ENDPOINT/);
  });

  it("báo rõ tên biến thiếu và không lộ giá trị secret", () => {
    let caught: unknown;
    try {
      s3ConfigFromEnv({
        S3_ENDPOINT: "https://r2.example.com",
        S3_SECRET_ACCESS_KEY: "top-secret-999",
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(Error);
    const msg = (caught as Error).message;
    expect(msg).toContain("S3_BUCKET");
    expect(msg).toContain("S3_ACCESS_KEY_ID");
    expect(msg).not.toContain("top-secret-999");
  });

  it("từ chối S3_ENDPOINT sai giao thức hoặc không phải URL", () => {
    expect(() =>
      s3ConfigFromEnv({
        S3_ENDPOINT: "ftp://r2.example.com",
        S3_BUCKET: "b",
        S3_ACCESS_KEY_ID: "k",
        S3_SECRET_ACCESS_KEY: "s",
      }),
    ).toThrow(/S3_ENDPOINT/);

    expect(() =>
      s3ConfigFromEnv({
        S3_ENDPOINT: "not-a-url",
        S3_BUCKET: "b",
        S3_ACCESS_KEY_ID: "k",
        S3_SECRET_ACCESS_KEY: "s",
      }),
    ).toThrow(/S3_ENDPOINT/);
  });
});

describe("signS3Request", () => {
  it("tạo URL path-style, Authorization AWS4-HMAC-SHA256 và chữ ký ổn định", () => {
    const now = new Date("2026-12-18T12:00:00.000Z");
    const signed1 = signS3Request({
      config: SAMPLE_CONFIG,
      method: "PUT",
      key: "lessons/standup/v1/audio.m4a",
      headers: { "Content-Type": "audio/mp4", "If-None-Match": "*" },
      payloadHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      now,
    });
    const signed2 = signS3Request({
      config: SAMPLE_CONFIG,
      method: "PUT",
      key: "lessons/standup/v1/audio.m4a",
      headers: { "content-type": "audio/mp4", "if-none-match": "*" },
      payloadHash: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      now,
    });

    expect(signed1.url).toBe("https://acct123.r2.cloudflarestorage.com/noidi-staging/lessons/standup/v1/audio.m4a");
    expect(signed1.headers["x-amz-date"]).toBe("20261218T120000Z");
    expect(signed1.headers.host).toBeUndefined();
    expect(signed1.headers.Authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLEKEY\/20261218\/auto\/s3\/aws4_request, SignedHeaders=content-type;host;if-none-match;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
    expect(signed1.headers.Authorization).toBe(signed2.headers.Authorization);
  });
});

describe("s3PutObject / s3GetObjectResponse / s3DeleteObject", () => {
  it("PUT mặc định gửi If-None-Match: * và chuyển 412 thành EEXIST", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 412 }));

    await s3PutObject(SAMPLE_CONFIG, "recordings/u1/a.wav", new Uint8Array([1, 2, 3]), "audio/wav", {
      fetchImpl: fetchMock,
    });
    const firstHeaders = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(firstHeaders["if-none-match"]).toBe("*");
    expect(firstHeaders["content-type"]).toBe("audio/wav");

    await expect(
      s3PutObject(SAMPLE_CONFIG, "recordings/u1/a.wav", new Uint8Array([1, 2, 3]), "audio/wav", {
        fetchImpl: fetchMock,
      }),
    ).rejects.toMatchObject({ code: "EEXIST" });
  });

  it("PUT với overwrite=true không gửi If-None-Match và báo lỗi khi non-2xx", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }));

    await s3PutObject(SAMPLE_CONFIG, "lessons/a/v1/audio.m4a", new Uint8Array([9]), "audio/mp4", {
      overwrite: true,
      fetchImpl: fetchMock,
    });
    const firstHeaders = fetchMock.mock.calls[0][1]?.headers as Record<string, string>;
    expect(firstHeaders["if-none-match"]).toBeUndefined();

    await expect(
      s3PutObject(SAMPLE_CONFIG, "lessons/a/v1/audio.m4a", new Uint8Array([9]), "audio/mp4", {
        overwrite: true,
        fetchImpl: fetchMock,
      }),
    ).rejects.toThrow(/500/);
  });

  it("GET xử lý 200, 206, 404, 416 và ném lỗi ở 500", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response("0123456789", {
          status: 200,
          headers: { "content-type": "audio/mp4", "content-length": "10" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(new TextEncoder().encode("234"), {
          status: 206,
          headers: { "content-length": "3", "content-range": "bytes 2-4/10" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 416, headers: { "content-range": "bytes */10" } }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));

    const r200 = await s3GetObjectResponse(SAMPLE_CONFIG, "lessons/s/v1/audio.m4a", {
      rangeHeader: null,
      cacheControl: "public, max-age=60",
      contentType: "audio/mp4",
      fetchImpl: fetchMock,
    });
    expect(r200.status).toBe(200);
    expect(r200.headers.get("accept-ranges")).toBe("bytes");
    expect(r200.headers.get("x-content-type-options")).toBe("nosniff");
    expect(r200.headers.get("content-type")).toBe("audio/mp4");
    expect(await r200.text()).toBe("0123456789");

    const r206 = await s3GetObjectResponse(SAMPLE_CONFIG, "lessons/s/v1/audio.m4a", {
      rangeHeader: "bytes=2-4",
      cacheControl: "public, max-age=60",
      contentType: "audio/mp4",
      fetchImpl: fetchMock,
    });
    expect(r206.status).toBe(206);
    expect(r206.headers.get("content-range")).toBe("bytes 2-4/10");
    expect(r206.headers.get("content-type")).toBe("audio/mp4");
    expect(await r206.text()).toBe("234");
    const req206Headers = fetchMock.mock.calls[1][1]?.headers as Record<string, string>;
    expect(req206Headers.range).toBe("bytes=2-4");

    const r404 = await s3GetObjectResponse(SAMPLE_CONFIG, "lessons/s/v1/missing.m4a", {
      rangeHeader: null,
      cacheControl: "public",
      contentType: "audio/mp4",
      fetchImpl: fetchMock,
    });
    expect(r404.status).toBe(404);

    const r416 = await s3GetObjectResponse(SAMPLE_CONFIG, "lessons/s/v1/audio.m4a", {
      rangeHeader: "bytes=99-",
      cacheControl: "public",
      contentType: "audio/mp4",
      fetchImpl: fetchMock,
    });
    expect(r416.status).toBe(416);
    expect(r416.headers.get("content-range")).toBe("bytes */10");

    await expect(
      s3GetObjectResponse(SAMPLE_CONFIG, "lessons/s/v1/audio.m4a", {
        rangeHeader: null,
        cacheControl: "public",
        contentType: "audio/mp4",
        fetchImpl: fetchMock,
      }),
    ).rejects.toThrow(/503/);
  });

  it("DELETE coi 200/204/404 là đạt và báo lỗi khi 500", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }));

    await expect(s3DeleteObject(SAMPLE_CONFIG, "recordings/u1/a.wav", { fetchImpl: fetchMock })).resolves.toBeUndefined();
    await expect(s3DeleteObject(SAMPLE_CONFIG, "recordings/u1/a.wav", { fetchImpl: fetchMock })).resolves.toBeUndefined();
    await expect(s3DeleteObject(SAMPLE_CONFIG, "recordings/u1/a.wav", { fetchImpl: fetchMock })).rejects.toThrow(/500/);
  });
});
