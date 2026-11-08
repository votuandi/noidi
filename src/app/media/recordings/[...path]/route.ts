import { objectResponse, verifyObjectSignature } from "@/lib/storage/objects";

// Bản ghi giọng riêng tư: chỉ đọc bằng URL ký còn hạn (createRecordingSignedUrl, ≤ 1 giờ).
export async function GET(request: Request, context: RouteContext<"/media/recordings/[...path]">) {
  const { path } = await context.params;
  const objectPath = path.join("/");
  const params = new URL(request.url).searchParams;
  let valid = false;
  try {
    valid = verifyObjectSignature("recordings", objectPath, params.get("expires"), params.get("sig"));
  } catch {
    // Thiếu AUTH_SECRET: coi như chữ ký sai.
  }
  if (!valid) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  return objectResponse("recordings", objectPath, request.headers.get("range"), "private, no-store");
}
