import { resolveAppOrigin } from "../../../../lib/auth/origin";
import { getCurrentUser } from "../../../../lib/auth/session";
import { withUser } from "../../../../lib/db";
import { parseFitFeedback } from "../../../../features/placement/config";

const HEADERS = { "Cache-Control": "no-store" };

export async function POST(request: Request): Promise<Response> {
  const expected = resolveAppOrigin(new URL(request.url).origin);
  if (expected === null || request.headers.get("origin") !== expected) {
    return new Response(null, { status: 403, headers: HEADERS });
  }

  const user = await getCurrentUser();
  if (!user) {
    return new Response(null, { status: 401, headers: HEADERS });
  }

  let body: Record<string, unknown>;
  try {
    const raw = await request.json();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return Response.json(
        { error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400, headers: HEADERS },
      );
    }
    body = raw as Record<string, unknown>;
  } catch {
    return Response.json(
      { error: "Dữ liệu gửi lên không phải JSON hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }

  const feedback = parseFitFeedback(body.feedback);
  if (!feedback) {
    return Response.json(
      { error: "Phản hồi không hợp lệ." },
      { status: 400, headers: HEADERS },
    );
  }

  await withUser(user, (db) =>
    db.query(
      `insert into public.profile (user_id, onboarding_fit_feedback)
       values ($1, $2)
       on conflict (user_id) do update set
         onboarding_fit_feedback = excluded.onboarding_fit_feedback`,
      [user.id, feedback],
    ),
  );

  return Response.json({ ok: true, feedback }, { status: 200, headers: HEADERS });
}
