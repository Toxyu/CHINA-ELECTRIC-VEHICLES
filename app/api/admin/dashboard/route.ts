import { NextResponse } from "next/server";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isStaff(user.role)) return NextResponse.json({ error: "Staff access required." }, { status: 403 });
  try {
    const db = getSupabaseAdmin();
    const [cars, enquiries, customers] = await Promise.all([
      db.from("cars").select("id", { count: "exact", head: true }),
      db.from("enquiries").select("id", { count: "exact", head: true }),
      db.from("profiles").select("id", { count: "exact", head: true }).eq("role", "CUSTOMER"),
    ]);
    const failure = [cars.error, enquiries.error, customers.error].find(Boolean);
    if (failure) throw failure;
    return NextResponse.json({
      metrics: {
        totalVehicles: cars.count ?? 0,
        totalEnquiries: enquiries.count ?? 0,
        totalCustomers: customers.count ?? 0,
        revenueByCurrency: [],
      },
      recentActivity: [],
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin dashboard query failed:", error);
    return NextResponse.json({ error: "Dashboard data is not configured or is temporarily unavailable." }, { status: 503 });
  }
}
