import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const schema = z.object({ vehicleId: z.string().uuid() });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to save vehicles." }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Select a valid vehicle." }, { status: 400 });

  try {
    const db = getSupabaseAdmin();
    const { data: car, error: carError } = await db.from("cars").select("id,is_active").eq("id", parsed.data.vehicleId).maybeSingle();
    if (carError) throw carError;
    if (!car || !car.is_active) return NextResponse.json({ error: "This vehicle is not available to save." }, { status: 404 });

    const { data: existing, error: lookupError } = await db.from("saved_vehicles").select("user_id").eq("user_id", user.id).eq("car_id", car.id).maybeSingle();
    if (lookupError) throw lookupError;
    if (existing) {
      const { error } = await db.from("saved_vehicles").delete().eq("user_id", user.id).eq("car_id", car.id);
      if (error) throw error;
      return NextResponse.json({ saved: false });
    }
    const { error } = await db.from("saved_vehicles").insert({ user_id: user.id, car_id: car.id });
    if (error) throw error;
    return NextResponse.json({ saved: true }, { status: 201 });
  } catch (error) {
    console.error("Saved vehicle update failed:", error);
    return NextResponse.json({ error: "Saved vehicles are temporarily unavailable." }, { status: 503 });
  }
}
