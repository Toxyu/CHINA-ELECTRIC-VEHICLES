import { NextResponse } from "next/server";
import { getCurrentUser, hasRole } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
const roles = ["ADMIN", "SUPER_ADMIN", "FINANCE_OFFICER"];
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!hasRole(user.role, roles)) return NextResponse.json({ error: "Finance access required." }, { status: 403 });
  const { data, error } = await getSupabaseAdmin().from("payment_transactions")
    .select("id,invoice_id,customer_id,provider,tx_ref,provider_transaction_id,currency,amount,status,verified_at,created_at,invoice:invoices(invoice_number)")
    .order("created_at", { ascending: false }).limit(200);
  if (error) { console.error("Payment ledger query failed:", error.message); return NextResponse.json({ error: "Payment ledger is unavailable." }, { status: 503 }); }
  return NextResponse.json({ payments: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST() { return NextResponse.json({ error: "Payments must be initiated from an issued customer invoice." }, { status: 405 }); }
export async function PATCH() { return NextResponse.json({ error: "Payment status can only be changed by verified provider reconciliation." }, { status: 405 }); }
