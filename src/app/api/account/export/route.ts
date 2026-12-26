import { getCurrentUser } from "../../../../lib/auth/session";
import { buildUserDataExportZip } from "../../../../lib/privacy/export";

const HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status, headers: HEADERS });

export async function GET(): Promise<Response> {
  const user = await getCurrentUser();
  if (!user) return fail(401, "unauthorized");
  try {
    const { filename, bytes } = await buildUserDataExportZip(user);
    return new Response(bytes as BodyInit, {
      headers: {
        ...HEADERS,
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch {
    return fail(500, "server_error");
  }
}
