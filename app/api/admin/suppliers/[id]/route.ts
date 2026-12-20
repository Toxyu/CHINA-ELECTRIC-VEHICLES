import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const idSchema = z.string().uuid();

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!hasRole(user.role, ["ADMIN", "SUPER_ADMIN", "INVENTORY_MANAGER", "SALES_MANAGER"])) return NextResponse.json({ error: "Supplier access required." }, { status: 403 });
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid supplier identifier." }, { status: 400 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = z.object({ active: z.boolean() }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid supplier status." }, { status: 400 });
  try {
    const { data, error } = await getSupabaseAdmin().from("suppliers")
      .update({ active: parsed.data.active, updated_at: new Date().toISOString() })
      .eq("id", id).select("id,active").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Supplier not found." }, { status: 404 });
    return NextResponse.json({ supplier: data });
  } catch (error) {
    console.error("Supplier status update failed:", error);
    return NextResponse.json({ error: "Supplier status could not be updated." }, { status: 503 });
  }
}
