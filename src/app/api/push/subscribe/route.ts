import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { getCurrentUser } from "../../../../lib/auth/session";
import { readLimited } from "../../../../lib/http/read-limited";
import { withUser } from "../../../../lib/db";
import {
  getVapidConfig,
  isSafePushEndpoint,
  validPushKeys,
} from "../../../../lib/push/web-push";
const fail = (status: number) => Response.json({ ok: false }, { status });
async function handle(request: Request) {
  try {
    const method = request.method;
    const origin = request.headers.get("origin");
    if (
      method !== "GET" &&
      (!origin || origin !== resolveAppOrigin(request.url))
    )
      return fail(403);
    const user = await getCurrentUser();
    if (!user) return fail(401);
    let data: { endpoint: string; keys: { p256dh: string; auth: string } };
    if (method !== "GET") {
      const raw = await readLimited(request, 4096);
      if (raw === null) return fail(413);
      try {
        data = JSON.parse(raw || "{}");
      } catch {
        return fail(400);
      }
      if (!data || typeof data !== "object" || Array.isArray(data))
        return fail(400);
      if (
        method === "POST" &&
        (!isSafePushEndpoint(data.endpoint) || !validPushKeys(data.keys))
      )
        return fail(400);
      if (
        method === "DELETE" &&
        Object.keys(data).some(
          (k) => k !== "endpoint" || !isSafePushEndpoint(data.endpoint),
        )
      )
        return fail(400);
    }
    const subscriptionCount = await withUser(user, async (db) => {
      if (method === "POST")
        await db.query(
          `insert into public.push_subscription(user_id,endpoint,p256dh,auth,user_agent) values($1,$2,$3,$4,$5)
 on conflict(user_id,endpoint) do update set p256dh=excluded.p256dh,auth=excluded.auth,user_agent=excluded.user_agent`,
          [
            user.id,
            data.endpoint,
            data.keys.p256dh,
            data.keys.auth,
            request.headers.get("user-agent")?.slice(0, 500) ?? null,
          ],
        );
      if (method === "DELETE")
        await db.query(
          "delete from public.push_subscription where user_id=$1 and ($2::text is null or endpoint=$2)",
          [user.id, data.endpoint ?? null],
        );
      return (
        (
          await db.one<{ n: number }>(
            "select count(*)::int n from public.push_subscription where user_id=$1",
            [user.id],
          )
        )?.n ?? 0
      );
    });
    const publicKey = getVapidConfig()?.publicKey ?? null;
    return Response.json(
      method === "GET"
        ? { publicKey, pushEnabled: !!publicKey, subscriptionCount }
        : { ok: true, subscriptionCount },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return fail(500);
  }
}
export { handle as GET, handle as POST, handle as DELETE };
