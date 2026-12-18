// Chép media seed (db/seed/lessons) vào kho `lessons` (local STORAGE_DIR hoặc S3 khi STORAGE_DRIVER=s3).
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { s3ConfigFromEnv } from "../../src/lib/storage/s3.mjs";
import { listSeedFiles, listSeedLessons, main, putStorageObject, storageDir, storageDriver } from "./lib.mjs";

export async function seedStorage() {
  const driver = storageDriver();
  const files = listSeedFiles();
  for (const { localPath, objectPath, contentType } of files) {
    await putStorageObject("lessons", objectPath, fs.readFileSync(localPath), contentType);
  }
  if (driver === "local") {
    for (const { slug, version, lesson } of listSeedLessons()) {
      const file = path.join(storageDir(), "lessons", slug, `v${version}`, lesson.media.audio);
      if (!fs.existsSync(file) || !fs.statSync(file).size) throw new Error(`${slug}/v${version}: thiếu audio trong kho`);
    }
    console.log(`ĐẠT  chép ${files.length} file vào kho lessons (${path.relative(process.cwd(), storageDir()) || "."})`);
  } else {
    const { bucket } = s3ConfigFromEnv();
    console.log(`ĐẠT  tải ${files.length} file lên kho lessons (s3://${bucket})`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main(seedStorage);
