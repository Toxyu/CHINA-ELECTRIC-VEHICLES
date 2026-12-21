import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { renderCommercialPdf } from "@/lib/documents/pdf";
export const runtime = "nodejs";
export async function GET(_request: Request, context: { params: Promise<{ kind: string; id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  const { kind, id } = await context.params;
  if (!["quotes","invoices"].includes(kind) || !z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  const db = getSupabaseAdmin();
  const isQuote = kind === "quotes";
  const table = isQuote ? "quotes" : "invoices";
  const { data, error } = await db.from(table).select("*").eq("id", id).maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  if (!isStaff(user.role) && data.customer_id !== user.id) return NextResponse.json({ error: "Document not found." }, { status: 404 });
  const { data: profile } = await db.from("profiles").select("full_name,email").eq("id", data.customer_id).maybeSingle();
  const bytes = await renderCommercialPdf(isQuote ? "quote" : "invoice", data, { name: profile?.full_name ?? "Customer", email: profile?.email ?? "" });
  const fileName = (isQuote ? data.quote_number : data.invoice_number) + ".pdf";
  return new Response(bytes, { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${fileName}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
