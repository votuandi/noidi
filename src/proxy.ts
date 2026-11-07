import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy-session";

export async function proxy(request: NextRequest) {
  // /login reads the session too (signed-in users skip the form), so refresh its cookie here as well.
  return updateSession(request, { requireSession: request.nextUrl.pathname !== "/login" });
}

export const config = { matcher: ["/login", "/library/:path*", "/lesson/:path*", "/settings/:path*", "/admin/:path*"] };
