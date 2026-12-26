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
    const endpoint = new URL(request.url).searchParams.get("endpoint");
    if (endpoint !== null && !isSafePushEndpoint(endpoint)) return fail(400);
    const result = await withUser(user, async (db) => {
      if (method === "POST") {
        await db.query(
          "select pg_advisory_xact_lock(hashtextextended($1, 1))",
          [user.id],
        );
        const values = [
          user.id,
          data.endpoint,
          data.keys.p256dh,
          data.keys.auth,
          request.headers.get("user-agent")?.slice(0, 500) ?? null,
        ];
        const saved = await db.one(
          `insert into public.push_subscription(user_id,endpoint,p256dh,auth,user_agent)
          values($1,$2,$3,$4,$5) on conflict(endpoint) do nothing returning id`,
          values,
        );
        if (!saved) {
          const updated = await db.one(
            `update public.push_subscription set p256dh=$3,auth=$4,user_agent=$5
            where user_id=$1 and endpoint=$2 returning id`,
            values,
          );
          if (!updated) return null;
        }
        await db.query(
          `delete from public.push_subscription where user_id=$1 and id in
          (select id from public.push_subscription where user_id=$1 order by updated_at desc,id offset 10)`,
          [user.id],
        );
      }
      if (method === "DELETE") {
        const removed = await db.query(
          `delete from public.push_subscription where user_id=$1 and ($2::text is null or endpoint=$2) returning id`,
          [user.id, data.endpoint ?? null],
        );
        if (data.endpoint && !removed.length) return null;
      }
      return db.one<{ n: number; owned: boolean }>(
        `select count(*)::int n,coalesce(bool_or(endpoint=$2),false) owned
        from public.push_subscription where user_id=$1`,
        [user.id, endpoint],
      );
    });
    if (!result) return fail(400);
    const subscriptionCount = result.n;
    const publicKey = getVapidConfig()?.publicKey ?? null;
    return Response.json(
      method === "GET"
        ? {
            publicKey,
            pushEnabled: !!publicKey,
            subscriptionCount,
            currentDeviceSubscribed: !!endpoint && result.owned,
          }
        : { ok: true, subscriptionCount },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return fail(500);
  }
}
export { handle as GET, handle as POST, handle as DELETE };
