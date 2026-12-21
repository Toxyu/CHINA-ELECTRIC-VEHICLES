import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
export const dynamic = "force-dynamic";
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in to view your account." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  try {
    const db = getSupabaseAdmin();
    const [enquiriesResult, quotesResult, invoicesResult] = await Promise.all([
      db.from("enquiries").select("id,name,email,phone,message,car_id,status,created_at").eq("email", user.email).order("created_at", { ascending: false }).limit(100),
      db.from("quotes").select("id,quote_number,customer_id,currency,total,status,valid_until,created_at").eq("customer_id", user.id).order("created_at", { ascending: false }).limit(100),
      db.from("invoices").select("id,invoice_number,quote_id,customer_id,currency,total,amount_paid,status,due_date,issued_at").eq("customer_id", user.id).order("created_at", { ascending: false }).limit(100)
    ]);
    const failed = [enquiriesResult.error, quotesResult.error, invoicesResult.error].find(Boolean);
    if (failed) { console.error("Account data query failed:", failed.message); return NextResponse.json({ error: "Account data is not ready. Please contact support if this continues." }, { status: 503 }); }
    const invoiceByQuote = new Map((invoicesResult.data ?? []).filter(i => i.quote_id).map(i => [i.quote_id!, { id: i.id, number: i.invoice_number }]));
    return NextResponse.json({
      user: { id: user.id, name: user.name, email: user.email, role: user.role, phone: user.phone },
      enquiries: (enquiriesResult.data ?? []).map(item => ({
        id: item.id, vehicleBrief: item.message?.split("\n").find((line: string) => line.startsWith("Vehicle: "))?.slice(9) ?? "Vehicle enquiry",
        country: item.message?.split("\n").find((line: string) => line.startsWith("Destination country: "))?.slice(20) ?? "",
        status: item.status ?? "NEW", createdAt: item.created_at
      })),
      quotes: (quotesResult.data ?? []).map(item => ({
        id: item.id, number: item.quote_number, status: item.status, currency: item.currency, total: String(item.total),
        validUntil: item.valid_until, invoice: invoiceByQuote.get(item.id) ?? null
      })),
      invoices: (invoicesResult.data ?? []).map(item => ({
        id: item.id, number: item.invoice_number, currency: item.currency, total: Number(item.total),
        amountPaid: Number(item.amount_paid), balance: Number(item.total) - Number(item.amount_paid),
        status: item.status, dueDate: item.due_date
      })),
      orders: [], savedVehicles: [], notifications: []
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Account endpoint failed:", error);
    return NextResponse.json({ error: "Account service is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
