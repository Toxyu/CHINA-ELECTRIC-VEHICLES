import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!["ADMIN", "SUPER_ADMIN", "SALES_MANAGER"].includes(user.role)) {
    return NextResponse.json({ error: "You do not have permission to view customers." }, { status: 403 });
  }

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("profiles")
      .select("id,email,name:full_name,phone,role,is_active,email_verified_at,created_at")
      .order("created_at", { ascending: false });
    if (error) throw error;

    return NextResponse.json({
      customers: (data ?? []).map((item) => ({
        id: item.id,
        email: item.email,
        name: item.name,
        phone: item.phone,
        role: item.role,
        isActive: item.is_active,
        emailVerifiedAt: item.email_verified_at,
        createdAt: item.created_at,
      })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Customer list failed:", error);
    return NextResponse.json({ error: "Unable to load customers." }, { status: 503 });
  }
}

const updateSchema = z.object({ id: z.string().uuid(), isActive: z.boolean() });

export async function PATCH(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isAdmin(user.role)) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid customer update." }, { status: 400 });
  if (parsed.data.id === user.id) {
    return NextResponse.json({ error: "You cannot deactivate your own administrator account." }, { status: 400 });
  }

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("profiles")
      .update({ is_active: parsed.data.isActive })
      .eq("id", parsed.data.id)
      .select("id,is_active")
      .maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Customer not found." }, { status: 404 });

    return NextResponse.json({ customer: { id: data.id, isActive: data.is_active } }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Customer status update failed:", error);
    return NextResponse.json({ error: "Customer status could not be updated." }, { status: 503 });
  }
}
