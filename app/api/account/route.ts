import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view your account." }, { status: 401, headers: { "Cache-Control": "no-store" } });

  try {
    const db = getSupabaseAdmin();
    const [enquiriesResult, savedResult, notificationsResult] = await Promise.all([
      db.from("enquiries").select("id,vehicle,country,status,created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
      db.from("saved_vehicles").select("created_at,car:cars!inner(id,make,model,year)").eq("user_id", user.id).order("created_at", { ascending: false }),
      db.from("notifications").select("id,title,message,created_at,read_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
    ]);
    const failed = [enquiriesResult.error, savedResult.error, notificationsResult.error].find(Boolean);
    if (failed) {
      console.error("Account data query failed:", failed.message);
      return NextResponse.json({ error: "Account data is not ready. Please contact support if this continues." }, { status: 503 });
    }

    const savedVehicles = (savedResult.data ?? []).map((item) => {
      const car = Array.isArray(item.car) ? item.car[0] : item.car;
      return car ? { vehicle: { id: car.id, model: car.model, year: car.year, manufacturer: { name: car.make } } } : null;
    }).filter(Boolean);

    return NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role, phone: user.phone },
      enquiries: (enquiriesResult.data ?? []).map((item) => ({ id: item.id, vehicleBrief: item.vehicle ?? "", country: item.country ?? "", status: item.status, createdAt: item.created_at })),
      quotes: [],
      orders: [],
      savedVehicles,
      notifications: (notificationsResult.data ?? []).map((item) => ({ id: item.id, title: item.title, message: item.message, createdAt: item.created_at, readAt: item.read_at })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Account endpoint failed:", error);
    return NextResponse.json({ error: "Account service is temporarily unavailable." }, { status: 503 });
  }
}
