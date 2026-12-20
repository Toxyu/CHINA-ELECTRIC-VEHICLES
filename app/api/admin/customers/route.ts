import { NextResponse } from "next/server";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isAdmin(user.role)) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  try {
    const { data, error } = await getSupabaseAdmin()
      .from("profiles")
      .select("id,email,name,role,created_at")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Customer list failed:", error.message);
      return NextResponse.json({ error: "Unable to load customers." }, { status: 500 });
    }
    return NextResponse.json({ customers: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Customer list service unavailable:", error);
    return NextResponse.json({ error: "Customer service is temporarily unavailable." }, { status: 503 });
  }
}
