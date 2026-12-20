import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const roles = ["ADMIN", "SUPER_ADMIN", "INVENTORY_MANAGER", "SALES_MANAGER"];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!hasRole(user.role, roles)) return NextResponse.json({ error: "Supplier access required." }, { status: 403 });
  try {
    const { data, error } = await getSupabaseAdmin().from("suppliers").select("*").order("name", { ascending: true });
    if (error) throw error;
    return NextResponse.json({ suppliers: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Supplier list failed:", error);
    return NextResponse.json({ error: "Supplier directory is not configured or is temporarily unavailable." }, { status: 503 });
  }
}

const schema = z.object({
  name: z.string().trim().min(1).max(160),
  country: z.string().trim().min(1).max(100),
  contactName: z.string().trim().max(120).optional().default(""),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  notes: z.string().trim().max(2000).optional().default(""),
});

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!hasRole(user.role, roles)) return NextResponse.json({ error: "Supplier access required." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid supplier details." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid supplier name and country." }, { status: 400 });
  try {
    const { data, error } = await getSupabaseAdmin().from("suppliers").insert({
      name: parsed.data.name,
      country: parsed.data.country,
      contact_name: parsed.data.contactName || null,
      email: parsed.data.email || null,
      phone: parsed.data.phone || null,
      notes: parsed.data.notes || null,
    }).select("*").single();
    if (error) throw error;
    return NextResponse.json({ supplier: data }, { status: 201 });
  } catch (error) {
    console.error("Supplier create failed:", error);
    return NextResponse.json({ error: "Supplier could not be saved." }, { status: 503 });
  }
}
