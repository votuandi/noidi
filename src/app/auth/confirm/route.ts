import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth/next-path";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const token_hash = params.get("token_hash");
  const type = params.get("type");
  const failure = () => NextResponse.redirect(new URL("/login?error=link", request.url));
  if (!token_hash || (type !== "email" && type !== "magiclink" && type !== "signup")) return failure();
  try {
    const client = await createServerSupabaseClient();
    const { error } = await client.auth.verifyOtp({ token_hash, type });
    if (error) return failure();
  } catch {
    return failure();
  }
  return NextResponse.redirect(new URL(safeNextPath(params.get("next")), request.url));
}
