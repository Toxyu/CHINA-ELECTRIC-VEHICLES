import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Your session has expired. Please sign in again.", code: "UNAUTHENTICATED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  try {
    const db = getSupabaseAdmin();
    const [enquiriesResult, quotesResult, invoicesResult] = await Promise.all([
      db.from("enquiries").select("id,name,email,phone,message,car_id,status,created_at").eq("email", user.email).order("created_at", { ascending: false }).limit(100),
      db.from("quotes").select("id,quote_number,customer_id,currency,total,status,valid_until,created_at").eq("customer_id", user.id).order("created_at", { ascending: false }).limit(100),
      db.from("invoices").select("id,invoice_number,quote_id,customer_id,currency,total,amount_paid,status,due_date,issued_at").eq("customer_id", user.id).order("created_at", { ascending: false }).limit(100)
    ]);
    const unavailableSections: string[] = [];
    if (enquiriesResult.error) { unavailableSections.push("submissions"); console.error("[account] submissions query failed", { userId: user.id, code: enquiriesResult.error.code, message: enquiriesResult.error.message }); }
    if (quotesResult.error) { unavailableSections.push("quotations"); console.error("[account] quotations query failed", { userId: user.id, code: quotesResult.error.code, message: quotesResult.error.message }); }
    if (invoicesResult.error) { unavailableSections.push("invoices"); console.error("[account] invoices query failed", { userId: user.id, code: invoicesResult.error.code, message: invoicesResult.error.message }); }
    const enquiries = enquiriesResult.error ? [] : (enquiriesResult.data ?? []);
    const quotes = quotesResult.error ? [] : (quotesResult.data ?? []);
    const invoices = invoicesResult.error ? [] : (invoicesResult.data ?? []);
    const invoiceByQuote = new Map(invoices.filter(i => i.quote_id).map(i => [i.quote_id!, { id: i.id, number: i.invoice_number }]));
    return NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role, phone: user.phone },
      enquiries: enquiries.map(item => ({ id: item.id, vehicleBrief: item.message?.split("\n").find((line: string) => line.startsWith("Vehicle: "))?.slice(9) ?? "Vehicle enquiry", country: item.message?.split("\n").find((line: string) => line.startsWith("Destination country: "))?.slice(20) ?? "", status: item.status ?? "NEW", createdAt: item.created_at })),
      quotes: quotes.map(item => ({ id: item.id, number: item.quote_number, status: item.status, currency: item.currency, total: String(item.total), validUntil: item.valid_until, invoice: invoiceByQuote.get(item.id) ?? null })),
      invoices: invoices.map(item => ({ id: item.id, number: item.invoice_number, currency: item.currency, total: Number(item.total), amountPaid: Number(item.amount_paid), balance: Number(item.total) - Number(item.amount_paid), status: item.status, dueDate: item.due_date })),
      orders: [], savedVehicles: [], notifications: [], degraded: unavailableSections.length > 0, unavailableSections
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[account] account service failed", { userId: user.id, message: error instanceof Error ? error.message : "Unknown error" });
    return NextResponse.json({ error: "Your account service is temporarily unavailable. Your session remains active. Please retry." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}