import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
const schema = z.object({ decision: z.enum(["ACCEPTED","REJECTED"]) });
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Invalid quotation." }, { status: 400 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid quotation decision." }, { status: 400 });
  const db = getSupabaseAdmin();
  let query = db.from("quotes").update({ status: parsed.data.decision, updated_at: new Date().toISOString() }).eq("id", id).eq("status", "ISSUED");
  if (!isStaff(user.role)) query = query.eq("customer_id", user.id);
  const { data, error } = await query.select("id,quote_number,status").maybeSingle();
  if (error) return NextResponse.json({ error: "Could not update quotation." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "Quotation not found or no longer awaiting a decision." }, { status: 404 });
  return NextResponse.json({ quote: data }, { headers: { "Cache-Control": "no-store" } });
}
