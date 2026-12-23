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

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isStaff(user.role)) return NextResponse.json({ error: "Finance staff access required." }, { status: 403 });

  const parsed = z.object({ quoteId: z.string().uuid(), dueDate: z.string().date().optional() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "A valid accepted quotation is required." }, { status: 400 });

  const invoiceNumber = "EVI-" + new Date().toISOString().slice(0, 10).replaceAll("-", "") + "-" + crypto.randomUUID().slice(0, 8).toUpperCase();
  const { data, error } = await getSupabaseAdmin().rpc("issue_invoice_from_accepted_quote", {
    p_quote_id: parsed.data.quoteId,
    p_due_date: parsed.data.dueDate ?? null,
    p_invoice_number: invoiceNumber,
    p_created_by: user.id,
  });
  if (error || !data) {
    console.error("Atomic invoice issuance failed:", error?.message ?? "No invoice returned");
    const message = error?.message?.includes("not accepted")
      ? "Customer must accept the quotation before an invoice is issued."
      : error?.message?.includes("not found")
        ? "Quotation not found."
        : "Invoice could not be issued. Retry safely; duplicate invoices are prevented.";
    return NextResponse.json({ error: message }, { status: error?.message?.includes("not accepted") ? 409 : error?.message?.includes("not found") ? 404 : 503 });
  }
  return NextResponse.json({ invoice: data }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
