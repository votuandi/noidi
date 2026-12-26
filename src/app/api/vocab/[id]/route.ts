import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { getCurrentUser } from "../../../../lib/auth/session";
import { withUser } from "../../../../lib/db";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== resolveAppOrigin(new URL(request.url).origin)) return new Response(null, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return new Response(null, { status: 401 });
  const { id } = await context.params;
  if (!uuid.test(id)) return new Response(null, { status: 400 });
  try {
    const deleted = await withUser(user, db => db.one<{ id: string }>(
      "delete from public.vocab_item where id = $1 and user_id = $2 returning id", [id, user.id],
    ));
    if (!deleted) return new Response(null, { status: 404 });
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 500 });
  }
}
