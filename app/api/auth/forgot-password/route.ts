import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

const schema = z.object({ email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()), returnTo: z.enum(["customer", "admin"]).optional().default("customer") });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  try {
    const supabase = await createClient();
    const appUrl = process.env.APP_URL || new URL(request.url).origin;
    const redirectTo = new URL(`/auth/callback?next=${encodeURIComponent(parsed.data.returnTo === "admin" ? "/reset-password?returnTo=admin" : "/reset-password")}`, appUrl).toString();
    const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, { redirectTo });
    if (error) console.error("Password reset email request failed:", error.message);
    // Do not disclose whether an account exists.
    return NextResponse.json({ message: "If an account exists for that email, password reset instructions will be sent." });
  } catch (error) {
    console.error("Password reset request failed:", error);
    return NextResponse.json({ error: "Password reset is temporarily unavailable. Please try again." }, { status: 503 });
  }
}
