import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const roles = ["ADMIN", "SUPER_ADMIN", "STAFF", "SALES_MANAGER"];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!hasRole(user.role, roles)) return NextResponse.json({ error: "Enquiry access required." }, { status: 403 });
  try {
    const { data, error } = await getSupabaseAdmin().from("enquiries")
      .select("id,name,email,country,city_or_port,vehicle,vehicle_id,quantity,budget,notes,status,created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({
      enquiries: (data ?? []).map((item) => ({
        id: item.id, name: item.name, email: item.email, country: item.country,
        cityOrPort: item.city_or_port ?? "", vehicleBrief: item.vehicle,
        vehicleId: item.vehicle_id, quantity: item.quantity, budget: item.budget,
        notes: item.notes, status: item.status, createdAt: item.created_at,
      })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin enquiries query failed:", error);
    return NextResponse.json({ error: "Enquiry service is not configured or is temporarily unavailable." }, { status: 503 });
  }
}

export async function PATCH(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!hasRole(user.role, roles)) return NextResponse.json({ error: "Enquiry access required." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = z.object({
    id: z.string().uuid(),
    status: z.enum(["RECEIVED", "SOURCING", "QUOTED", "CLOSED"]),
  }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Choose a valid enquiry status." }, { status: 400 });
  try {
    const { data, error } = await getSupabaseAdmin().from("enquiries")
      .update({ status: parsed.data.status })
      .eq("id", parsed.data.id)
      .select("id,status")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
    return NextResponse.json({ enquiry: data });
  } catch (error) {
    console.error("Enquiry status update failed:", error);
    return NextResponse.json({ error: "Enquiry status could not be updated." }, { status: 503 });
  }
}
