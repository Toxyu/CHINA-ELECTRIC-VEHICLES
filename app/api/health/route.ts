import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const hasUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const hasPublishableKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const hasServerKey = Boolean(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  const configured = hasUrl && hasPublishableKey && hasServerKey;
  if (!configured) {
    return NextResponse.json({
      status: "degraded",
      services: { supabaseUrl: hasUrl, publishableKey: hasPublishableKey, serverKey: hasServerKey, database: false },
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const { error } = await getSupabaseAdmin().from("cars").select("id").limit(1);
    if (error) throw error;
    return NextResponse.json({
      status: "ok",
      services: { supabaseUrl: true, publishableKey: true, serverKey: true, database: true },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Health database check failed:", error);
    return NextResponse.json({
      status: "degraded",
      services: { supabaseUrl: true, publishableKey: true, serverKey: true, database: false },
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
