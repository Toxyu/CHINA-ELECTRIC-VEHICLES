import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { loginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email and password." }, { status: 400 });

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error || !data.user) {
      return NextResponse.json({ error: "Email or password is incorrect, or the email has not been verified." }, { status: 401 });
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id,email,name:full_name,role,is_active")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profile?.is_active === false) {
      await supabase.auth.signOut();
      return NextResponse.json({ error: "This account is inactive. Contact support." }, { status: 403 });
    }

    // Keep the valid Auth session even if profile hydration is temporarily
    // unavailable. Missing profile data never grants a staff role.
    if (profileError || !profile) {
      console.error("[auth] profile hydration unavailable after login", {
        userId: data.user.id, code: profileError?.code, message: profileError?.message ?? "Profile missing",
      });
    }

    return NextResponse.json({
      success: true,
      user: {
        id: data.user.id,
        email: profile?.email ?? data.user.email ?? "",
        name: profile?.name ?? data.user.user_metadata?.full_name ?? data.user.email ?? "Customer",
        role: profile?.role ?? "CUSTOMER",
      },
      profileReady: Boolean(profile && !profileError),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Customer sign-in failed:", error);
    return NextResponse.json({ error: "Sign-in is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
