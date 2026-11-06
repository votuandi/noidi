import { createReadStream } from "node:fs";
import { lstat } from "node:fs/promises";
import { Readable } from "node:stream";
import { adminGateRedirect } from "../../../../../../../lib/auth/current-user";
import { getCurrentUser } from "@/lib/auth/session";
import { parseRange, resolveAudioFile } from "../../../../../../../features/admin/audio-files";
import { contentRoot } from "../../../../../../../features/admin/pipeline/run";

export async function GET(request: Request, context: RouteContext<"/admin/lessons/[slug]/audio/file/[name]">) {
  const headers = { "Accept-Ranges": "bytes", "Cache-Control": "private, no-store" };
  if (adminGateRedirect(await getCurrentUser(), "/admin") !== null) return new Response(null, { status: 404, headers });
  const { slug, name } = await context.params;
  const resolved = resolveAudioFile(contentRoot(), slug, name);
  if (!resolved) return new Response(null, { status: 404, headers });
  const info = await lstat(resolved.file).catch(() => null);
  if (!info?.isFile()) return new Response(null, { status: 404, headers });
  const range = parseRange(request.headers.get("range"), info.size);
  if (range === "invalid") return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${info.size}` } });
  const start = range?.start ?? 0, end = range?.end ?? info.size - 1;
  const body = info.size ? Readable.toWeb(createReadStream(resolved.file, { start, end })) as ReadableStream<Uint8Array> : null;
  return new Response(body, { status: range ? 206 : 200, headers: {
    ...headers, "Content-Type": resolved.type, "Content-Length": String(range ? end - start + 1 : info.size),
    ...(range ? { "Content-Range": `bytes ${start}-${end}/${info.size}` } : {}),
  } });
}
