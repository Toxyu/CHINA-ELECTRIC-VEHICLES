import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { vehicleSchema } from "@/lib/validation";
import { carToDb, mapCar } from "@/lib/vehicles";

const roles = ["ADMIN", "SUPER_ADMIN", "INVENTORY_MANAGER", "SALES_MANAGER"];
const idSchema = z.string().uuid();

async function authorize() {
  const user = await getCurrentUser();
  if (!user) return { user: null, response: NextResponse.json({ error: "Authentication required." }, { status: 401 }) };
  if (!hasRole(user.role, roles)) return { user: null, response: NextResponse.json({ error: "Inventory access required." }, { status: 403 }) };
  return { user, response: null };
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const access = await authorize();
  if (access.response) return access.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid vehicle identifier." }, { status: 400 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid vehicle data." }, { status: 400 }); }
  const parsed = vehicleSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the vehicle details, price, currency and image URLs." }, { status: 400 });
  try {
    const { data, error } = await getSupabaseAdmin().from("cars").update(carToDb(parsed.data)).eq("id", id).select("*").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
    return NextResponse.json({ vehicle: mapCar(data, true) });
  } catch (error) {
    console.error("Vehicle update failed:", error);
    return NextResponse.json({ error: "Vehicle could not be updated. Check that the database schema is up to date." }, { status: 503 });
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const access = await authorize();
  if (access.response) return access.response;
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid vehicle identifier." }, { status: 400 });
  try {
    const { data, error } = await getSupabaseAdmin().from("cars")
      .update({ is_active: false, availability: "ARCHIVED" })
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Vehicle archive failed:", error);
    return NextResponse.json({ error: "Vehicle could not be archived." }, { status: 503 });
  }
}
