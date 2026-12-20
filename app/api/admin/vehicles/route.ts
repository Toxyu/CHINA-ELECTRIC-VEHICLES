import { NextResponse } from "next/server";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { vehicleSchema } from "@/lib/validation";
import { carToDb, mapCar } from "@/lib/vehicles";

const inventoryRoles = ["ADMIN", "SUPER_ADMIN", "INVENTORY_MANAGER", "SALES_MANAGER"];

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!hasRole(user.role, inventoryRoles)) return NextResponse.json({ error: "Inventory access required." }, { status: 403 });
  try {
    const { data, error } = await getSupabaseAdmin().from("cars").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ vehicles: (data ?? []).map((row) => mapCar(row, true)) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin inventory query failed:", error);
    return NextResponse.json({ error: "Inventory service is not configured or is temporarily unavailable." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!hasRole(user.role, inventoryRoles)) return NextResponse.json({ error: "Inventory access required." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid vehicle data." }, { status: 400 }); }
  const parsed = vehicleSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Check the vehicle details, price, currency and image URLs." }, { status: 400 });
  try {
    const { data, error } = await getSupabaseAdmin().from("cars").insert(carToDb(parsed.data)).select("*").single();
    if (error) throw error;
    return NextResponse.json({ vehicle: mapCar(data, true) }, { status: 201 });
  } catch (error) {
    console.error("Vehicle creation failed:", error);
    return NextResponse.json({ error: "Vehicle could not be saved. Check that the database schema is up to date." }, { status: 503 });
  }
}
