import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import Ajv from "ajv";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const SEED_DIR = path.join(ROOT, "supabase/seed/lessons");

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

export function supabaseStatus() {
  const envUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (envUrl && process.env.SUPABASE_SECRET_KEY) {
    return {
      apiUrl: envUrl,
      secretKey: process.env.SUPABASE_SECRET_KEY,
      publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    };
  }
  try {
    const status = JSON.parse(execFileSync(process.execPath, [path.join(ROOT, "node_modules/supabase/dist/supabase.js"), "status", "-o", "json"], {
      cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    }));
    if (!status.API_URL || !status.SECRET_KEY || !status.PUBLISHABLE_KEY) throw new Error("Thiếu cấu hình Supabase");
    return { apiUrl: status.API_URL, secretKey: status.SECRET_KEY, publishableKey: status.PUBLISHABLE_KEY };
  } catch {
    throw new Error("Supabase local chưa chạy — chạy npm run db:start");
  }
}
