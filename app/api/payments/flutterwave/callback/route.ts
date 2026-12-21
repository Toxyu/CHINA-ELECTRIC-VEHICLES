import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "pending";
  const txRef = url.searchParams.get("tx_ref") ?? "";
  const transactionId = url.searchParams.get("transaction_id") ?? "";
  let result = "pending";
  if (status === "successful" && txRef && transactionId && process.env.FLW_SECRET_KEY) {
    try {
      const db = getSupabaseAdmin();
      const { data: payment } = await db.from("payment_transactions")
        .select("tx_ref,currency,amount,status").eq("tx_ref", txRef).maybeSingle();
      if (payment?.status === "SUCCESSFUL") result = "successful";
      else if (payment?.status === "PENDING") {
        const response = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(transactionId)}/verify`, {
          headers: { Authorization: `Bearer ${process.env.FLW_SECRET_KEY}` }, cache: "no-store"
        });
        const payload = await response.json().catch(() => null);
        const tx = payload?.data;
        const valid = response.ok && payload?.status === "success" && tx?.status === "successful"
          && String(tx.tx_ref) === payment.tx_ref && String(tx.currency).toUpperCase() === payment.currency
          && Number(tx.amount) === Number(payment.amount) && String(tx.id) === transactionId;
        if (valid) {
          const { error } = await db.rpc("apply_verified_invoice_payment", {
            p_tx_ref: payment.tx_ref, p_provider_transaction_id: transactionId, p_provider_payload: payload
          });
          if (!error) result = "successful";
          else console.error("Payment callback reconciliation failed:", error.message);
        } else if (tx?.status === "failed" || tx?.status === "cancelled") {
          await db.from("payment_transactions").update({ status: tx.status === "failed" ? "FAILED" : "CANCELLED", provider_payload: payload, updated_at: new Date().toISOString() }).eq("tx_ref", payment.tx_ref).eq("status", "PENDING");
          result = "failed";
        }
      }
    } catch (error) { console.error("Payment callback verification failed:", error); }
  }
  const destination = new URL("/account", url.origin);
  destination.searchParams.set("payment", result);
  if (txRef) destination.searchParams.set("reference", txRef);
  return NextResponse.redirect(destination, 303);
}
