import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { loginSchema } from "@/lib/validation";
import { isStaff } from "@/lib/auth";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid email or password." }, { status: 400 });
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error || !data.user) return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
    const { data: profile, error: profileError } = await getSupabaseAdmin()
      .from("profiles").select("id,email,name:full_name,role,is_active").eq("id", data.user.id).maybeSingle();
    if (profileError) {
      await supabase.auth.signOut();
      console.error("Staff profile lookup failed:", profileError.message);
      return NextResponse.json({ error: "Staff access could not be verified." }, { status: 503 });
    }
    if (!profile || profile.is_active === false || !isStaff(profile.role)) {
      await supabase.auth.signOut();
      return NextResponse.json({ error: "Staff access is not enabled for this account." }, { status: 403 });
    }
    return NextResponse.json({ success: true, user: profile }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Staff sign-in failed:", error);
    return NextResponse.json({ error: "Staff sign-in is temporarily unavailable." }, { status: 503 });
  }
}
