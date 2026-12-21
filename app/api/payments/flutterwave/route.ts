import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
export const runtime = "nodejs";
const supportedCurrencies = new Set(["KES", "USD", "GBP", "EUR", "CAD"]);
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in before paying an invoice." }, { status: 401 });
  const secret = process.env.FLW_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Online payments are not configured yet. Contact sales for a bank-transfer option." }, { status: 503 });
  const body = await request.json().catch(() => null);
  const parsed = z.object({ invoiceId: z.string().uuid() }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid invoice." }, { status: 400 });
  const db = getSupabaseAdmin();
  const { data: invoice, error } = await db.from("invoices").select("id,invoice_number,customer_id,currency,total,amount_paid,status").eq("id", parsed.data.invoiceId).eq("customer_id", user.id).maybeSingle();
  if (error || !invoice) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  if (!supportedCurrencies.has(String(invoice.currency).toUpperCase())) return NextResponse.json({ error: "This invoice currency is not supported for online checkout. Contact sales." }, { status: 409 });
  if (!["ISSUED","PARTIALLY_PAID","OVERDUE"].includes(invoice.status)) return NextResponse.json({ error: "This invoice cannot accept payment." }, { status: 409 });
  const amount = Math.round((Number(invoice.total) - Number(invoice.amount_paid)) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: "Invoice is already settled." }, { status: 409 });
  const appOrigin = new URL(request.url).origin;
  const txRef = "EVCH-" + randomUUID();
  const { data: payment, error: insertError } = await db.from("payment_transactions").insert({
    invoice_id: invoice.id, customer_id: user.id, provider: "FLUTTERWAVE", tx_ref: txRef,
    currency: invoice.currency, amount, status: "PENDING"
  }).select("id").single();
  if (insertError || !payment) return NextResponse.json({ error: "Unable to start payment." }, { status: 503 });
  try {
    const response = await fetch("https://api.flutterwave.com/v3/payments", {
      method: "POST", headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        tx_ref: txRef, amount: amount.toFixed(2), currency: invoice.currency,
        redirect_url: appOrigin + "/api/payments/flutterwave/callback",
        customer: { email: user.email, name: user.name },
        customizations: { title: "EV CHINA", description: "Invoice " + invoice.invoice_number }
      }), cache: "no-store"
    });
    const result = await response.json().catch(() => null);
    const checkoutUrl = result?.data?.link;
    if (!response.ok || result?.status !== "success" || typeof checkoutUrl !== "string" || !checkoutUrl.startsWith("https://checkout.flutterwave.com/")) {
      await db.from("payment_transactions").update({ status: "FAILED", updated_at: new Date().toISOString() }).eq("id", payment.id);
      console.error("Flutterwave checkout creation failed:", response.status);
      return NextResponse.json({ error: "Payment checkout could not be created. Please try again." }, { status: 502 });
    }
    const { error: checkoutSaveError } = await db.from("payment_transactions").update({ checkout_url: checkoutUrl, updated_at: new Date().toISOString() }).eq("id", payment.id);
    if (checkoutSaveError) {
      await db.from("payment_transactions").update({ status: "FAILED", updated_at: new Date().toISOString() }).eq("id", payment.id);
      console.error("Flutterwave checkout reference could not be saved:", checkoutSaveError.message);
      return NextResponse.json({ error: "Payment could not be safely prepared. Please retry." }, { status: 503 });
    }
    return NextResponse.json({ checkoutUrl, reference: txRef }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    await db.from("payment_transactions").update({ status: "FAILED", updated_at: new Date().toISOString() }).eq("id", payment.id);
    console.error("Flutterwave request failed:", err);
    return NextResponse.json({ error: "Payment provider is temporarily unavailable." }, { status: 502 });
  }
}
