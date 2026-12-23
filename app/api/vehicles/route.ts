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
  const optionalNumber = (key: string) => {
    const raw = params.get(key);
    if (raw === null || raw.trim() === "") return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  };
  const minPrice = optionalNumber("minPrice");
  const maxPrice = optionalNumber("maxPrice");
  const minYear = optionalNumber("minYear");
  const maxYear = optionalNumber("maxYear");
  const minRange = optionalNumber("minRange");
  const maxRange = optionalNumber("maxRange");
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
    if (minPrice !== null && minPrice >= 0) builder = builder.gte("export_price", minPrice);
    if (maxPrice !== null && maxPrice > 0) builder = builder.lte("export_price", maxPrice);
    if (minYear !== null && minYear >= 1990) builder = builder.gte("year", minYear);
    if (maxYear !== null && maxYear >= 1990) builder = builder.lte("year", maxYear);
    if (minRange !== null && minRange >= 0) builder = builder.gte("range_km", minRange);
    if (maxRange !== null && maxRange > 0) builder = builder.lte("range_km", maxRange);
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
