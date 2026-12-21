import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const itemSchema = z.object({ description: z.string().trim().min(1).max(180), quantity: z.number().int().min(1).max(10000), unitPrice: z.number().finite().min(0).max(100000000) });
const schema = z.object({
  customerId: z.string().uuid().optional(), customerEmail: z.string().email().max(254).transform(v => v.toLowerCase()).optional(), enquiryId: z.string().uuid().optional(),
  currency: z.string().regex(/^[A-Za-z]{3}$/).transform(v => v.toUpperCase()),
  items: z.array(itemSchema).min(1).max(50), tax: z.number().min(0).max(100000000).default(0),
  shipping: z.number().min(0).max(100000000).default(0), validUntil: z.string().date().optional(),
  terms: z.string().max(3000).default(""), notes: z.string().max(3000).default("")
});
const round = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const db = getSupabaseAdmin();
  let query = db.from("quotes").select("id,quote_number,customer_id,enquiry_id,currency,line_items,subtotal,tax,shipping,total,status,valid_until,terms,created_at").order("created_at", { ascending: false }).limit(100);
  if (!isStaff(user.role)) query = query.eq("customer_id", user.id);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Unable to load quotations." }, { status: 503 });
  return NextResponse.json({ quotes: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: Request) {\n  const origin = request.headers.get("origin");\n  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isStaff(user.role)) return NextResponse.json({ error: "Sales or finance staff access required." }, { status: 403 });
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid quotation details." }, { status: 400 });
  const input = parsed.data;
  const items = input.items.map(i => ({ description: i.description, quantity: i.quantity, unit_price: round(i.unitPrice), total: round(i.quantity * i.unitPrice) }));
  const subtotal = round(items.reduce((sum, i) => sum + i.total, 0));
  const total = round(subtotal + input.tax + input.shipping);
  const quoteNumber = "EVQ-" + new Date().toISOString().slice(0, 10).replaceAll("-", "") + "-" + crypto.randomUUID().slice(0, 8).toUpperCase();
  const db = getSupabaseAdmin();
  const { data: customer, error: customerError } = await db.from("profiles").select("id").eq("id", input.customerId).maybeSingle();
  if (customerError || !customer) return NextResponse.json({ error: "Customer account was not found." }, { status: 404 });
  const { data, error } = await db.from("quotes").insert({
    quote_number: quoteNumber, customer_id: customer.id, enquiry_id: input.enquiryId ?? null,
    currency: input.currency, line_items: items, subtotal, tax: input.tax, shipping: input.shipping, total,
    status: "ISSUED", valid_until: input.validUntil ?? null, terms: input.terms, notes: input.notes, created_by: user.id
  }).select("id,quote_number,customer_id,currency,line_items,subtotal,tax,shipping,total,status,valid_until,terms,created_at").single();
  if (error) { console.error("Quote creation failed:", error.message); return NextResponse.json({ error: "Could not create quotation." }, { status: 503 }); }
  return NextResponse.json({ quote: data }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
