import { describe, expect, it } from "vitest";
import { validateProductionEnv } from "./prod-env.mjs";

const VALID: Record<string, string | undefined> = {
  DATABASE_URL: "postgres://owner:db-secret-value@ep-prod.neon.tech/noidi?sslmode=require",
  STORAGE_DRIVER: "s3",
  S3_ENDPOINT: "https://account.r2.cloudflarestorage.com",
  S3_BUCKET: "noidi-prod",
  S3_ACCESS_KEY_ID: "access-key-value",
  S3_SECRET_ACCESS_KEY: "s3-secret-value",
  APP_URL: "https://noidi.vn",
  AUTH_SECRET: "auth-secret-value-0123456789abcdef",
  CRON_SECRET: "cron-secret-value",
  SMTP_URL: "smtps://resend:smtp-secret-value@smtp.resend.com:465",
  EMAIL_FROM: "NóiĐi <no-reply@noidi.vn>",
  NEXT_PUBLIC_SENTRY_DSN: "https://key@o0.ingest.de.sentry.io/1",
  NEXT_PUBLIC_POSTHOG_KEY: "phc_key",
};
const REQUIRED = Object.keys(VALID).filter((name) => !name.startsWith("NEXT_PUBLIC_"));

/** Đổi đúng một biến của cấu hình hợp lệ → chỉ được báo lỗi về biến đó. */
function expectOnlyErrorAbout(name: string, value: string | undefined) {
  const result = validateProductionEnv({ ...VALID, [name]: value });
  expect(result.ok).toBe(false);
  expect(result.errors).toHaveLength(1);
  expect(result.errors[0]).toContain(name);
}

describe("validateProductionEnv", () => {
  it("cấu hình đầy đủ → đạt, không cảnh báo", () => {
    expect(validateProductionEnv(VALID)).toEqual({ ok: true, errors: [], warnings: [] });
  });

  it("env rỗng → báo đủ mọi biến bắt buộc", () => {
    for (const result of [validateProductionEnv({}), validateProductionEnv()]) {
      expect(result.ok).toBe(false);
      for (const name of REQUIRED) expect(result.errors.filter((error) => error.startsWith(name))).toHaveLength(1);
    }
  });

  it.each(REQUIRED)("thiếu %s → lỗi", (name) => {
    expectOnlyErrorAbout(name, undefined);
    expectOnlyErrorAbout(name, "   ");
  });

  it.each([
    ["APP_URL", "http://noidi.vn"],
    ["APP_URL", "https://localhost"],
    ["APP_URL", "https://[::1]"],
    ["APP_URL", "https://noidi.vercel.app"],
    ["APP_URL", "https://noidi.vn/app"],
    ["APP_URL", "https://noidi.vn/?a=1"],
    ["APP_URL", "https://user:pass@noidi.vn"],
    ["DATABASE_URL", "khong-phai-url"],
    ["DATABASE_URL", "mysql://u:p@db.example.com/noidi"],
    ["DATABASE_URL", "postgres://u:p@127.0.0.1:55432/noidi"],
    ["DATABASE_URL", "postgres://u:p@LOCALHOST/noidi"],
    ["DATABASE_URL", "postgres://u:p@[::1]/noidi"],
    ["DATABASE_URL", "postgres:///noidi"],
    ["DATABASE_URL", "postgres://u:p@ep-Staging.neon.tech/noidi"],
    ["DATABASE_URL", "postgresql://u:p@ep-1.neon.tech/noidi_staging"],
    ["STORAGE_DRIVER", "local"],
    ["S3_ENDPOINT", "http://account.r2.cloudflarestorage.com"],
    ["S3_ENDPOINT", "https://127.0.0.1:9000"],
    ["S3_BUCKET", "noidi-Staging"],
    ["S3_BUCKET", "noidi-local"],
    ["S3_ACCESS_KEY_ID", "xxx"],
    ["S3_SECRET_ACCESS_KEY", "xxx"],
    ["AUTH_SECRET", "a".repeat(31)],
    ["AUTH_SECRET", "thay-bang-chuoi-ngau-nhien-it-nhat-32-ky-tu"],
    ["CRON_SECRET", "a".repeat(15)],
    ["CRON_SECRET", "thay-bang-chuoi-ngau-nhien-it-nhat-32-ky-tu"],
    ["SMTP_URL", "https://smtp.resend.com"],
    ["SMTP_URL", "smtps://127.0.0.1:55025"],
    ["EMAIL_FROM", "NóiĐi"],
    ["EMAIL_FROM", "NóiĐi <no-reply@noidi.local>"],
  ])("%s = %s → lỗi", (name, value) => expectOnlyErrorAbout(name, value));

  it.each([
    "NOIDI_ADMIN_PIPELINE",
    "NOIDI_LLM_FAKE",
    "NOIDI_TTS_FAKE",
    "NOIDI_SPEECH_FAKE",
    "NOIDI_ASR_FAKE",
    "NOIDI_LOOKUP_FAKE",
    "NOIDI_PUSH_FAKE",
  ])("%s = 1 → lỗi, 0 → đạt", (name) => {
    expectOnlyErrorAbout(name, "1");
    expect(validateProductionEnv({ ...VALID, [name]: "0" }).ok).toBe(true);
  });

  it.each([
    ["NEXT_PUBLIC_SENTRY_DSN", undefined],
    ["NEXT_PUBLIC_POSTHOG_KEY", undefined],
    ["SMTP_URL", "smtp://user:pass@smtp.example.com:587"],
  ])("%s = %s → vẫn đạt nhưng có cảnh báo", (name, value) => {
    const result = validateProductionEnv({ ...VALID, [name]: value });
    expect(result).toMatchObject({ ok: true, errors: [] });
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]).toContain(name);
  });

  it("không bao giờ in giá trị bí mật", () => {
    const secrets = {
      DATABASE_URL: "postgres://owner:leak-db@localhost/noidi_staging",
      AUTH_SECRET: "leak-auth",
      CRON_SECRET: "leak-cron",
      S3_SECRET_ACCESS_KEY: "xxx",
      SMTP_URL: "smtp://user:leak-smtp@localhost:25",
    };
    const broken = { ...secrets, DATABASE_URL: "leak-db-raw", SMTP_URL: "leak-smtp-raw" };
    for (const env of [secrets, broken]) {
      const { ok, errors, warnings } = validateProductionEnv({ ...VALID, ...env, S3_BUCKET: "noidi-staging" });
      expect(ok).toBe(false);
      const output = [...errors, ...warnings].join("\n");
      expect(output).not.toContain("leak-");
      for (const value of Object.values(env)) expect(output).not.toContain(value);
    }
  });
});
