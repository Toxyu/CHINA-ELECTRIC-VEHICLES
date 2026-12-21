import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const db = getSupabaseAdmin();
  let query = db.from("invoices").select("id,invoice_number,quote_id,customer_id,currency,line_items,subtotal,tax,shipping,total,amount_paid,status,due_date,issued_at,created_at").order("created_at", { ascending: false }).limit(100);
  if (!isStaff(user.role)) query = query.eq("customer_id", user.id);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Unable to load invoices." }, { status: 503 });
  return NextResponse.json({ invoices: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: Request) {\n  const origin = request.headers.get("origin");\n  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isStaff(user.role)) return NextResponse.json({ error: "Finance staff access required." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const parsed = z.object({ quoteId: z.string().uuid(), dueDate: z.string().date().optional() }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "A valid accepted quotation is required." }, { status: 400 });
  const db = getSupabaseAdmin();
  const { data: quote, error: quoteError } = await db.from("quotes").select("*").eq("id", parsed.data.quoteId).maybeSingle();
  if (quoteError || !quote) return NextResponse.json({ error: "Quotation not found." }, { status: 404 });
  if (quote.status !== "ACCEPTED") return NextResponse.json({ error: "Customer must accept the quotation before an invoice is issued." }, { status: 409 });
  const invoiceNumber = "EVI-" + new Date().toISOString().slice(0, 10).replaceAll("-", "") + "-" + crypto.randomUUID().slice(0, 8).toUpperCase();
  const { data, error } = await db.from("invoices").insert({
    invoice_number: invoiceNumber, quote_id: quote.id, customer_id: quote.customer_id,
    currency: quote.currency, line_items: quote.line_items, subtotal: quote.subtotal, tax: quote.tax,
    shipping: quote.shipping, total: quote.total, status: "ISSUED", due_date: parsed.data.dueDate ?? null, created_by: user.id
  }).select("id,invoice_number,quote_id,customer_id,currency,total,amount_paid,status,due_date,issued_at").single();
  if (error) { console.error("Invoice creation failed:", error.message); return NextResponse.json({ error: "Could not issue invoice." }, { status: 503 }); }
  await db.from("quotes").update({ status: "CONVERTED", updated_at: new Date().toISOString() }).eq("id", quote.id);
  return NextResponse.json({ invoice: data }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
