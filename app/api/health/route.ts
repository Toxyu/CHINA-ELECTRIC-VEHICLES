import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const hasUrl = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const hasPublishableKey = Boolean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const hasServerKey = Boolean(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY);
  const paymentsConfigured = Boolean(process.env.FLW_SECRET_KEY && process.env.FLW_WEBHOOK_SECRET_HASH);
  const configured = hasUrl && hasPublishableKey && hasServerKey;
  if (!configured) {
    return NextResponse.json({
      status: "degraded",
      services: { supabaseUrl: hasUrl, publishableKey: hasPublishableKey, serverKey: hasServerKey, database: false, paymentsConfigured },
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const db = getSupabaseAdmin();
    const checks = await Promise.all([
      db.from("cars").select("id").limit(1),
      db.from("enquiries").select("id,customer_id").limit(1),
      db.from("quotes").select("id").limit(1),
      db.from("invoices").select("id").limit(1),
      db.from("payment_transactions").select("id").limit(1),
    ]);
    const failed = checks.find(result => result.error);
    if (failed?.error) throw failed.error;
    return NextResponse.json({
      status: "ok",
      services: {
        supabaseUrl: true, publishableKey: true, serverKey: true, database: true,
        catalogue: true, enquiries: true, quotations: true, invoices: true,
        paymentLedger: true, paymentsConfigured,
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Health database check failed:", error);
    return NextResponse.json({
      status: "degraded",
      services: { supabaseUrl: true, publishableKey: true, serverKey: true, database: false, paymentsConfigured },
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
