// Chép media seed (db/seed/lessons) vào kho local `lessons` (STORAGE_DIR, mặc định .storage/).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { listSeedFiles, listSeedLessons, main, putLocalObject, storageDir } from "./lib.mjs";

export function seedStorage() {
  const files = listSeedFiles();
  for (const { localPath, objectPath } of files) putLocalObject("lessons", objectPath, fs.readFileSync(localPath));
  for (const { slug, version, lesson } of listSeedLessons()) {
    const file = path.join(storageDir(), "lessons", slug, `v${version}`, lesson.media.audio);
    if (!fs.existsSync(file) || !fs.statSync(file).size) throw new Error(`${slug}/v${version}: thiếu audio trong kho`);
  }
  console.log(`ĐẠT  chép ${files.length} file vào kho lessons (${path.relative(process.cwd(), storageDir()) || "."})`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main(seedStorage);
