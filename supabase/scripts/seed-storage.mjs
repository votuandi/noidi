import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { listSeedFiles, listSeedLessons, supabaseStatus } from "./lib.mjs";

try {
  const { apiUrl, secretKey } = supabaseStatus();
  const client = createClient(apiUrl, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const files = listSeedFiles();
  for (const { localPath, objectPath, contentType } of files) {
    const { error } = await client.storage.from("lessons").upload(objectPath, fs.readFileSync(localPath), { contentType, upsert: true });
    if (error) throw new Error(`${objectPath}: ${error.message}`);
  }
  for (const { slug, version, lesson } of listSeedLessons()) {
    const objectPath = `${slug}/v${version}/${lesson.media.audio}`;
    const { data } = client.storage.from("lessons").getPublicUrl(objectPath);
    const response = await fetch(data.publicUrl);
    if (response.status !== 200 || !response.headers.get("content-type")?.startsWith("audio/mp4")) {
      throw new Error(`${objectPath}: audio public không đọc được (HTTP ${response.status}, ${response.headers.get("content-type")})`);
    }
    await response.body?.cancel();
  }
  console.log(`ĐẠT  tải ${files.length} file lên bucket lessons; audio public đọc được`);
} catch (error) {
  console.error(`LỖI  ${error.message}`);
  process.exit(1);
}
