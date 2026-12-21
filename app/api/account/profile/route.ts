import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const schema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(40).optional().default(""),
});

export async function PATCH(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid name and phone number." }, { status: 400 });
  try {
    const { data, error } = await getSupabaseAdmin().from("profiles")
      .update({ full_name: parsed.data.name, phone: parsed.data.phone })
      .eq("id", user.id)
      .select("id,name:full_name,email,phone")
      .single();
    if (error || !data) {
      console.error("Profile update failed:", error?.message);
      return NextResponse.json({ error: "Profile could not be updated. Please try again." }, { status: 503 });
    }
    return NextResponse.json({ user: { id: data.id, name: data.name, email: data.email, phone: data.phone ?? "" } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Profile update service failed:", error);
    return NextResponse.json({ error: "Profile service is temporarily unavailable." }, { status: 503 });
  }
}
