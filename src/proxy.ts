import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/auth/proxy-session";

export async function proxy(request: NextRequest) {
  // /login reads the session too (signed-in users skip the form), so refresh its cookie here as well.
  return updateSession(request, { requireSession: request.nextUrl.pathname !== "/login" });
}

export const config = { matcher: ["/login", "/today/:path*", "/library/:path*", "/vocab/:path*", "/lesson/:path*", "/progress/:path*", "/settings/:path*", "/admin/:path*"] };
