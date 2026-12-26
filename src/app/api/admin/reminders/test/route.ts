import { resolveAppOrigin } from "../../../../../lib/auth/origin";
import { getCurrentUser } from "../../../../../lib/auth/session";
import { sendAdminTestReminder } from "../../../../../features/habits/dispatch";
const fail = (status: number) => Response.json({ ok: false }, { status });
export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");
    if (!origin || origin !== resolveAppOrigin(request.url)) return fail(403);
    const user = await getCurrentUser();
    if (!user) return fail(401);
    if (!user.isAdmin) return fail(403);
    return Response.json(await sendAdminTestReminder(user));
  } catch {
    return fail(500);
  }
}
