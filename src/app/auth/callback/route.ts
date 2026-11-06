import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/next-path";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const failure = () => NextResponse.redirect(new URL("/login?error=google", request.url));
  if (!code || params.has("error")) return failure();
  try {
    const client = await createServerSupabaseClient();
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (error) return failure();
  } catch {
    return failure();
  }
  return NextResponse.redirect(new URL(safeNextPath(params.get("next")), request.url));
}
