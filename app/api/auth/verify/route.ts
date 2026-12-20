import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

const schema = z.object({ token: z.string().trim().min(1).max(512) });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Verification link is invalid or expired." }, { status: 400 });
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ token_hash: parsed.data.token, type: "email" });
    if (error) return NextResponse.json({ error: "Verification link is invalid or expired. Request a new email." }, { status: 400 });
    return NextResponse.json({ success: true, message: "Email verified. You can now continue to your account." });
  } catch (error) {
    console.error("Email verification failed:", error);
    return NextResponse.json({ error: "Email verification is temporarily unavailable." }, { status: 503 });
  }
}
