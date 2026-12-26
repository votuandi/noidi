import { cookies } from "next/headers";
import { SESSION_COOKIE } from "../../../../lib/auth/cookie";
import { getCurrentUser } from "../../../../lib/auth/session";
import { readLimited } from "../../../../lib/http/read-limited";
import { isSameOriginRequest } from "../../../../lib/http/same-origin";
import { deleteUserAccount } from "../../../../lib/privacy/account";
import { isDeleteAccountConfirmValid } from "../../../../lib/privacy/retention";

const MAX_BYTES = 1024;
const HEADERS = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status, headers: HEADERS });

function isConfirmed(text: string): boolean {
  try {
    return isDeleteAccountConfirmValid((JSON.parse(text) as { confirm?: unknown } | null)?.confirm);
  } catch {
    return false;
  }
}

/** Xóa vĩnh viễn tài khoản đang đăng nhập (chỉ theo phiên, không nhận userId từ client). */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOriginRequest(request)) return fail(403, "forbidden");
  const user = await getCurrentUser();
  if (!user) return fail(401, "unauthorized");
  const text = await readLimited(request, MAX_BYTES);
  if (text === null) return fail(413, "too_large");
  if (!isConfirmed(text)) return fail(400, "invalid_confirm");
  try {
    await deleteUserAccount(user);
    (await cookies()).delete(SESSION_COOKIE);
    return Response.json({ ok: true }, { headers: HEADERS });
  } catch {
    return fail(500, "server_error");
  }
}
