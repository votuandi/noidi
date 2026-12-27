// Kiểm tra biến môi trường production (dùng chung cho CLI scripts/ops/prod-env-check.mjs và unit test).
// Thông báo chỉ nêu tên biến và lý do, không bao giờ chèn giá trị thật.

const FORBIDDEN_FLAGS = [
  "NOIDI_ADMIN_PIPELINE",
  "NOIDI_LLM_FAKE",
  "NOIDI_TTS_FAKE",
  "NOIDI_SPEECH_FAKE",
  "NOIDI_ASR_FAKE",
  "NOIDI_LOOKUP_FAKE",
  "NOIDI_PUSH_FAKE",
];
const SAMPLE_SECRET_PREFIX = "thay-bang-chuoi";

/** @param {string} value */
function parseUrl(value) {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/** @param {URL} url */
function hostOf(url) {
  return url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
}

/** @param {string} host */
function isLoopback(host) {
  return host === "localhost" || host === "::1" || /^127(\.\d+){3}$/.test(host);
}

/**
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ ok: boolean, errors: string[], warnings: string[] }}
 */
export function validateProductionEnv(env = {}) {
  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];
  /** @param {string} name */
  const get = (name) => env[name]?.trim() ?? "";

  const db = parseUrl(get("DATABASE_URL"));
  if (!db || !["postgres:", "postgresql:"].includes(db.protocol)) {
    errors.push("DATABASE_URL thiếu hoặc không phải URL postgres:// hợp lệ");
  } else {
    const host = hostOf(db);
    if (!host || isLoopback(host)) errors.push("DATABASE_URL không được trỏ về máy local");
    if (host.includes("staging") || db.pathname.toLowerCase().includes("staging")) {
      errors.push("DATABASE_URL đang trỏ về staging");
    }
  }

  // So khớp nguyên văn: app cũng không trim STORAGE_DRIVER.
  if (env.STORAGE_DRIVER !== "s3") errors.push("STORAGE_DRIVER phải là s3");

  const s3 = parseUrl(get("S3_ENDPOINT"));
  if (!s3 || s3.protocol !== "https:") errors.push("S3_ENDPOINT thiếu hoặc không phải URL https:// hợp lệ");
  else if (isLoopback(hostOf(s3))) errors.push("S3_ENDPOINT không được trỏ về máy local");

  const bucket = get("S3_BUCKET").toLowerCase();
  if (!bucket) errors.push("S3_BUCKET thiếu");
  else if (bucket.includes("staging") || bucket.includes("local")) {
    errors.push("S3_BUCKET đang là bucket staging hoặc local");
  }

  for (const name of ["S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) {
    if (!get(name) || get(name) === "xxx") errors.push(`${name} thiếu hoặc còn là giá trị mẫu`);
  }

  const app = parseUrl(get("APP_URL"));
  if (!app || app.protocol !== "https:") {
    errors.push("APP_URL thiếu hoặc không phải URL https:// hợp lệ");
  } else {
    if (app.username || app.password || app.search || app.hash || !["", "/"].includes(app.pathname)) {
      errors.push("APP_URL chỉ được gồm https:// và tên miền, không kèm đường dẫn, tham số hay tài khoản");
    }
    const host = hostOf(app);
    if (isLoopback(host) || host.endsWith(".vercel.app")) {
      errors.push("APP_URL phải là tên miền production, không phải localhost hay *.vercel.app");
    }
  }

  for (const [name, min] of /** @type {[string, number][]} */ ([["AUTH_SECRET", 32], ["CRON_SECRET", 16]])) {
    const value = get(name);
    if (value.length < min) errors.push(`${name} thiếu hoặc ngắn hơn ${min} ký tự`);
    else if (value.startsWith(SAMPLE_SECRET_PREFIX)) errors.push(`${name} còn là giá trị mẫu`);
  }

  const smtp = parseUrl(get("SMTP_URL"));
  if (!smtp || !["smtp:", "smtps:"].includes(smtp.protocol)) {
    errors.push("SMTP_URL thiếu hoặc không phải URL smtp:// hay smtps:// hợp lệ");
  } else {
    const host = hostOf(smtp);
    if (!host || isLoopback(host)) errors.push("SMTP_URL không được trỏ về máy local");
    if (smtp.protocol === "smtp:") warnings.push("SMTP_URL dùng smtp:// (không TLS ngầm); nên dùng smtps://");
  }

  const from = get("EMAIL_FROM").toLowerCase();
  if (!from.includes("@")) errors.push("EMAIL_FROM thiếu hoặc không có địa chỉ email");
  else if (from.includes(".local")) errors.push("EMAIL_FROM còn là địa chỉ local");

  for (const name of FORBIDDEN_FLAGS) {
    if (get(name) === "1") errors.push(`${name} không được bật (1) trên production`);
  }

  if (!get("NEXT_PUBLIC_SENTRY_DSN")) warnings.push("NEXT_PUBLIC_SENTRY_DSN thiếu: không theo dõi được lỗi");
  if (!get("NEXT_PUBLIC_POSTHOG_KEY")) warnings.push("NEXT_PUBLIC_POSTHOG_KEY thiếu: không có số liệu sử dụng");

  return { ok: errors.length === 0, errors, warnings };
}
