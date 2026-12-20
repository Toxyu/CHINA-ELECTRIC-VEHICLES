import { NextResponse } from "next/server";
import { z } from "zod";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { mapCar } from "@/lib/vehicles";

const idSchema = z.string().uuid();

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  if (!idSchema.safeParse(id).success) return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
  try {
    const db = getSupabaseAdmin();
    const { data: vehicle, error } = await db.from("cars").select("*")
      .eq("id", id).eq("is_active", true).eq("is_verified", true).eq("availability", "AVAILABLE").maybeSingle();
    if (error) throw error;
    if (!vehicle) return NextResponse.json({ error: "Vehicle not found." }, { status: 404 });
    const { data: similar, error: similarError } = await db.from("cars").select("*")
      .eq("is_active", true).eq("is_verified", true).eq("availability", "AVAILABLE")
      .neq("id", id).eq("make", vehicle.make).limit(3);
    if (similarError) console.error("Similar vehicle query failed:", similarError.message);
    return NextResponse.json({ vehicle: mapCar(vehicle), similar: (similar ?? []).map((row) => mapCar(row)) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Vehicle detail lookup failed:", error);
    return NextResponse.json({ error: "Vehicle details are temporarily unavailable." }, { status: 503 });
  }
}
