// Tiện ích chung cho script DB (chạy bằng node, không qua Next). Kết nối bằng DATABASE_URL (owner, bỏ qua RLS).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Ajv from "ajv";
import pg from "pg";
import { s3ConfigFromEnv, s3PutObject } from "../../src/lib/storage/s3.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const MIGRATIONS_DIR = path.join(ROOT, "db/migrations");
export const SEED_DIR = path.join(ROOT, "db/seed/lessons");
export const SEED_SQL = path.join(ROOT, "db/seed.sql");
export const LOCAL_DATABASE_URL = "postgres://noidi:noidi@127.0.0.1:55432/noidi";

export function databaseUrl() {
  return process.env.DATABASE_URL || LOCAL_DATABASE_URL;
}

/** Thư mục kho file (thay Supabase Storage): <STORAGE_DIR>/<kho>/<đường dẫn>. Mặc định .storage ở gốc repo. */
export function storageDir() {
  const dir = process.env.STORAGE_DIR || ".storage";
  return path.isAbsolute(dir) ? dir : path.join(ROOT, dir);
}

export async function connect(url = databaseUrl()) {
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10_000 });
  try {
    await client.connect();
  } catch (error) {
    throw new Error(`không kết nối được Postgres (${redact(url)}): ${error.message} — chạy npm run db:start`);
  }
  return client;
}

export function redact(url) {
  try {
    const parsed = new URL(url);
    if (parsed.password) parsed.password = "***";
    if (parsed.searchParams.has("password")) parsed.searchParams.set("password", "***");
    return parsed.toString();
  } catch {
    return "DATABASE_URL";
  }
}

export function listMigrations() {
  return fs.readdirSync(MIGRATIONS_DIR).filter((name) => /^\d{14}_[a-z0-9_]+\.sql$/.test(name)).sort();
}

/** Trạng thái migration, chỉ đọc: không tạo schema/bảng kể cả khi DB trống. */
export async function listMigrationStatus(client, files = listMigrations()) {
  const { rows } = await client.query("select to_regclass('meta.schema_migration') as reg");
  if (!rows[0]?.reg) return { applied: [], pending: [...files], unknown: [] };
  const versions = (await client.query("select version from meta.schema_migration order by version")).rows.map(
    (row) => row.version,
  );
  const versionSet = new Set(versions);
  const knownVersions = new Set(files.map((name) => name.slice(0, 14)));
  return {
    applied: files.filter((name) => versionSet.has(name.slice(0, 14))),
    pending: files.filter((name) => !versionSet.has(name.slice(0, 14))),
    unknown: versions.filter((version) => !knownVersions.has(version)),
  };
}

/** Áp các migration chưa chạy, mỗi file một transaction; ghi vết ở meta.schema_migration. */
export async function migrate(client, { log = console.log } = {}) {
  await client.query("create schema if not exists meta");
  await client.query("create table if not exists meta.schema_migration (version text primary key, applied_at timestamptz not null default now())");
  const applied = new Set((await client.query("select version from meta.schema_migration")).rows.map((row) => row.version));
  let count = 0;
  for (const name of listMigrations()) {
    const version = name.slice(0, 14);
    if (applied.has(version)) continue;
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, name), "utf8");
    try {
      await client.query("begin");
      await client.query(sql);
      await client.query("insert into meta.schema_migration (version) values ($1)", [version]);
      await client.query("commit");
    } catch (error) {
      await client.query("rollback").catch(() => {});
      throw new Error(`${name}: ${error.message}`);
    }
    log(`ĐẠT  migration ${name}`);
    count++;
  }
  return count;
}

/** Xóa sạch schema của app (giữ role và database). */
export async function dropAppSchemas(client) {
  await client.query("drop schema if exists auth, meta, tap cascade");
  await client.query("drop schema if exists public cascade");
  await client.query("create schema public");
}

export function listSeedLessons() {
  const ajv = new Ajv({ allErrors: true, strict: true, allowUnionTypes: true });
  const validate = ajv.compile(JSON.parse(fs.readFileSync(path.join(ROOT, "packages/lesson-schema/lesson.schema.json"), "utf8")));
  const lessons = [];
  for (const slug of fs.readdirSync(SEED_DIR).sort()) {
    const slugDir = path.join(SEED_DIR, slug);
    if (!fs.statSync(slugDir).isDirectory()) continue;
    for (const entry of fs.readdirSync(slugDir).sort()) {
      if (!/^v[1-9][0-9]*$/.test(entry)) continue;
      const dir = path.join(slugDir, entry);
      if (!fs.statSync(dir).isDirectory()) continue;
      try {
        const lesson = JSON.parse(fs.readFileSync(path.join(dir, "lesson.json"), "utf8"));
        const errors = [];
        if (!validate(lesson)) {
          errors.push(...validate.errors.map((error) => `${error.instancePath} ${error.message}`));
        }
        if (lesson.id !== slug) errors.push("/id phải khớp tên thư mục");
        if (errors.length) throw new Error(errors.join("; "));
        if (!fs.statSync(path.join(dir, lesson.media.audio)).isFile()) {
          throw new Error("/media/audio phải là file có sẵn");
        }
        lessons.push({ slug, version: Number(entry.slice(1)), dir, lesson });
      } catch (error) {
        throw new Error(`${slug}/${entry}: ${error.message}`);
      }
    }
  }
  return lessons.sort((a, b) => a.slug.localeCompare(b.slug) || a.version - b.version);
}

export function listSeedFiles() {
  const files = [];
  const contentTypes = { ".m4a": "audio/mp4", ".mp4": "video/mp4", ".json": "application/json" };
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const localPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(localPath);
      } else {
        const objectPath = path.relative(SEED_DIR, localPath).split(path.sep).join("/");
        const contentType = contentTypes[path.extname(entry.name)];
        if (!contentType) throw new Error(`${objectPath}: đuôi file không được hỗ trợ`);
        files.push({ localPath, objectPath, contentType });
      }
    }
  }
  walk(SEED_DIR);
  return files;
}

export function storageDriver(value = process.env.STORAGE_DRIVER) {
  if (value === undefined || value === "" || value === "local") return "local";
  if (value === "s3") return "s3";
  throw new Error(`STORAGE_DRIVER không hợp lệ: "${value}" (chỉ hỗ trợ "local" hoặc "s3")`);
}

function assertObjectPath(objectPath) {
  if (!/^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/.test(objectPath) || objectPath.split("/").some((part) => part.startsWith("."))) {
    throw new Error(`${objectPath}: đường dẫn object không hợp lệ`);
  }
}

/** Ghi một object vào kho local, giống putObject() của src/lib/storage. */
export function putLocalObject(bucket, objectPath, data) {
  assertObjectPath(objectPath);
  const target = path.join(storageDir(), bucket, ...objectPath.split("/"));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, data);
  return target;
}

/** Ghi một object vào kho đang cấu hình (local hoặc S3-compatible). */
export async function putStorageObject(bucket, objectPath, data, contentType = "application/octet-stream") {
  assertObjectPath(objectPath);
  if (storageDriver() === "s3") {
    await s3PutObject(s3ConfigFromEnv(), `${bucket}/${objectPath}`, data, contentType, { overwrite: true });
    return;
  }
  putLocalObject(bucket, objectPath, data);
}

export async function main(fn) {
  try {
    await fn();
  } catch (error) {
    console.error(`LỖI  ${error.message}`);
    process.exit(1);
  }
}
