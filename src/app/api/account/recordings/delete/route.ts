import { getCurrentUser } from "../../../../../lib/auth/session";
import { isSameOriginRequest } from "../../../../../lib/http/same-origin";
import { deleteAllUserRecordings } from "../../../../../lib/privacy/account";

const HEADERS = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status, headers: HEADERS });

/** Xóa toàn bộ audio của chính người học; không đọc body nên không nhận userId từ client. */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return fail(403, "forbidden");
  const user = await getCurrentUser();
  if (!user) return fail(401, "unauthorized");
  try {
    return Response.json({ ok: true, ...(await deleteAllUserRecordings(user)) }, { headers: HEADERS });
  } catch {
    return fail(500, "server_error");
  }
}
