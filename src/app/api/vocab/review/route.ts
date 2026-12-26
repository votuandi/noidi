import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { getCurrentUser } from "../../../../lib/auth/session";
import { withUser } from "../../../../lib/db";
import { readLimited } from "../../../../lib/http/read-limited";
import { computeSm2Review, isSm2Rating } from "../../../../features/vocab/sm2";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Card = { id: string; ease: string; interval_days: number };

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== resolveAppOrigin(new URL(request.url).origin)) return new Response(null, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const raw = await readLimited(request, 512);
  if (raw === null) return new Response(null, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return new Response(null, { status: 400 });
  }
  if (!body || typeof body !== "object" || Object.keys(body).length !== 2 ||
      !("id" in body) || typeof body.id !== "string" || !uuid.test(body.id) ||
      !("rating" in body) || !isSm2Rating(body.rating)) return new Response(null, { status: 400 });

  const { id, rating } = body;
  try {
    const updated = await withUser(user, async db => {
      const row = await db.one<Card>(
        "select id, ease, interval_days from public.vocab_item where id = $1 and user_id = $2 for update",
        [id, user.id],
      );
      if (!row) return null;
      const next = computeSm2Review({ ease: Number(row.ease), intervalDays: row.interval_days }, rating);
      return db.one<Card & { due_at: Date }>(
        `update public.vocab_item set ease = $1, interval_days = $2, due_at = $3
         where id = $4 and user_id = $5 returning id, ease, interval_days, due_at`,
        [next.ease, next.intervalDays, next.dueAt, id, user.id],
      );
    });
    if (!updated) return new Response(null, { status: 404 });
    return Response.json({
      id: updated.id, ease: Number(updated.ease), intervalDays: updated.interval_days,
      dueAt: new Date(updated.due_at).toISOString(),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 500 });
  }
}
