import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { getCurrentUser } from "@/lib/auth/session";
import { readLimited } from "../../../../lib/http/read-limited";
import { parseLookupBody } from "../../../../features/vocab/save";
import { executeWordLookup } from "../../../../features/vocab/lookup-data";

const NO_STORE = { "Cache-Control": "no-store" };

function emptyReply(status: number): Response {
  return new Response(null, { status, headers: NO_STORE });
}

function jsonReply(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...NO_STORE },
  });
}

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) return emptyReply(403);

  const user = await getCurrentUser();
  if (!user) return emptyReply(401);

  const text = await readLimited(request, 1024);
  if (text === null) return emptyReply(413);

  const body = parseLookupBody(text);
  if (!body) return emptyReply(400);

  try {
    const outcome = await executeWordLookup(user, body);
    switch (outcome.kind) {
      case "ok":
        return jsonReply(200, outcome.data);
      case "not_found":
        return emptyReply(404);
      case "bad_selection":
        return emptyReply(400);
      case "rate_limited":
        return emptyReply(429);
      case "unavailable":
        return jsonReply(503, { error: "unavailable" });
      case "failed":
        return jsonReply(503, { error: "lookup_failed" });
    }
  } catch {
    return emptyReply(500);
  }
}
