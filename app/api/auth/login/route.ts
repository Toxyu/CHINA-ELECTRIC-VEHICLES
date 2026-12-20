import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { loginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error || !data.user) return NextResponse.json({ error: "Email or password is incorrect, or the email has not been verified." }, { status: 401 });

    let profile: { id: string; email: string | null; name: string | null; role: string } | null = null;
    try {
      const result = await getSupabaseAdmin().from("profiles").select("id,email,name,role,is_active").eq("id", data.user.id).maybeSingle();
      if (result.error) console.error("Profile lookup after sign-in failed:", result.error.message);
      else if (result.data?.is_active === false) {
        await supabase.auth.signOut();
        return NextResponse.json({ error: "This account is inactive. Contact support." }, { status: 403 });
      } else profile = result.data;
    } catch (error) { console.error("Profile service unavailable after sign-in:", error); }

    return NextResponse.json({ success: true, user: { id: data.user.id, email: profile?.email ?? data.user.email ?? "", name: profile?.name ?? data.user.user_metadata?.full_name ?? "", role: profile?.role ?? "CUSTOMER" } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Customer sign-in failed:", error);
    return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
