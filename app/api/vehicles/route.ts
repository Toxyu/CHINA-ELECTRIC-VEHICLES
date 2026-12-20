import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { mapCar } from "@/lib/vehicles";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const q = (params.get("q") || "").trim().replace(/[^\p{L}\p{N}\s-]/gu, "").slice(0, 60);
  const make = (params.get("make") || "").trim().slice(0, 80);
  const bodyType = (params.get("bodyType") || "").trim().slice(0, 60);
  const condition = params.get("condition");
  const minPrice = Number(params.get("minPrice"));
  const maxPrice = Number(params.get("maxPrice"));
  const minYear = Number(params.get("minYear"));
  const maxYear = Number(params.get("maxYear"));
  const minRange = Number(params.get("minRange"));
  const maxRange = Number(params.get("maxRange"));
  const page = Math.max(1, Math.min(1000, Number(params.get("page")) || 1));
  const limit = Math.max(1, Math.min(48, Number(params.get("limit")) || 12));

  try {
    let builder = getSupabaseAdmin().from("cars")
      .select("*", { count: "exact" })
      .eq("is_active", true)
      .eq("is_verified", true)
      .eq("availability", "AVAILABLE");

    if (make) builder = builder.ilike("make", make);
    if (bodyType) builder = builder.ilike("body_type", bodyType);
    if (condition === "NEW" || condition === "USED") builder = builder.eq("condition", condition);
    if (Number.isFinite(minPrice) && minPrice >= 0) builder = builder.gte("export_price", minPrice);
    if (Number.isFinite(maxPrice) && maxPrice > 0) builder = builder.lte("export_price", maxPrice);
    if (Number.isFinite(minYear) && minYear >= 1990) builder = builder.gte("year", minYear);
    if (Number.isFinite(maxYear) && maxYear >= 1990) builder = builder.lte("year", maxYear);
    if (Number.isFinite(minRange) && minRange >= 0) builder = builder.gte("range_km", minRange);
    if (Number.isFinite(maxRange) && maxRange > 0) builder = builder.lte("range_km", maxRange);
    if (q) builder = builder.or(`make.ilike.%${q}%,model.ilike.%${q}%,stock_reference.ilike.%${q}%`);

    const sort = params.get("sort");
    if (sort === "price-asc") builder = builder.order("export_price", { ascending: true });
    else if (sort === "year-desc") builder = builder.order("year", { ascending: false });
    else builder = builder.order("created_at", { ascending: false });

    const from = (page - 1) * limit;
    const { data, error, count } = await builder.range(from, from + limit - 1);
    if (error) throw error;
    const vehicles = (data ?? []).map((row) => mapCar(row));
    const total = count ?? 0;
    return NextResponse.json({
      vehicles,
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
      manufacturers: [...new Set(vehicles.map((item) => item.manufacturer.name))].sort(),
      bodyTypes: [...new Set(vehicles.map((item) => item.bodyType))].sort(),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Public vehicle search failed:", error);
    return NextResponse.json({ error: "Verified inventory is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
