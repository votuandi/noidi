import { objectResponse } from "@/lib/storage/objects";

// File bài học công khai (thay URL public của Supabase Storage). Đường dẫn có phiên bản (<slug>/v<n>/…) nên cache lâu được.
export async function GET(request: Request, context: RouteContext<"/media/lessons/[...path]">) {
  const { path } = await context.params;
  return objectResponse("lessons", path.join("/"), request.headers.get("range"), "public, max-age=31536000, immutable");
}
