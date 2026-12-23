import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
export const runtime = "nodejs";
function safeEqual(a: string, b: string) {
  const left = Buffer.from(a); const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
export async function POST(request: Request) {
  const configuredHash = process.env.FLW_WEBHOOK_SECRET_HASH;
  const suppliedHash = request.headers.get("verif-hash") ?? "";
  if (!configuredHash || !suppliedHash || !safeEqual(configuredHash, suppliedHash)) return NextResponse.json({ error: "Unauthorized webhook." }, { status: 401 });
  const body = await request.json().catch(() => null);
  const transactionId = body?.data?.id;
  const txRef = body?.data?.tx_ref;
  if (!transactionId || !txRef || !process.env.FLW_SECRET_KEY) return NextResponse.json({ error: "Invalid webhook." }, { status: 400 });
  const db = getSupabaseAdmin();
  const { data: payment } = await db.from("payment_transactions").select("tx_ref,currency,amount,status").eq("tx_ref", String(txRef)).maybeSingle();
  if (!payment) return NextResponse.json({ received: true });
  if (payment.status === "SUCCESSFUL") return NextResponse.json({ received: true });
  const verifyResponse = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(String(transactionId))}/verify`, {
    headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}` }, cache: "no-store"
  });
  const verified = await verifyResponse.json().catch(() => null);
  const tx = verified?.data;
  const valid = verifyResponse.ok && verified?.status === "success" && tx?.status === "successful"
    && String(tx.tx_ref) === payment.tx_ref && String(tx.currency).toUpperCase() === payment.currency
    && Number(tx.amount) === Number(payment.amount) && String(tx.id) === String(transactionId);
  if (!valid) {
    if (tx?.status === "failed" || tx?.status === "cancelled") await db.from("payment_transactions").update({ status: tx.status === "failed" ? "FAILED" : "CANCELLED", provider_payload: verified, updated_at: new Date().toISOString() }).eq("tx_ref", payment.tx_ref).eq("status", "PENDING");
    return NextResponse.json({ received: true, verified: false });
  }
  const { error } = await db.rpc("apply_verified_invoice_payment", {
    p_tx_ref: payment.tx_ref, p_provider_transaction_id: String(tx.id), p_provider_payload: verified
  });
  if (error) { console.error("Verified payment ledger update failed:", error.message); return NextResponse.json({ error: "Payment reconciliation failed." }, { status: 500 }); }
  return NextResponse.json({ received: true, verified: true });
}
