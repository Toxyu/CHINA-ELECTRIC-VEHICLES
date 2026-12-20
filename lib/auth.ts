import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

export async function getCurrentUser() {
  try {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return null;
    let profile: { email: string | null; name: string | null; phone: string | null; is_active?: boolean; role: string } | null = null;
    try {
      const { data, error: profileError } = await getSupabaseAdmin()
        .from("profiles").select("email,name,phone,role,is_active").eq("id", user.id).maybeSingle();
      if (profileError) console.error("Profile lookup failed:", profileError.message);
      else if (data?.is_active === false) return null;
      else profile = data;
    } catch (profileError) { console.error("Profile service unavailable:", profileError); }
    return {
      id: user.id,
      email: profile?.email ?? user.email ?? "",
      name: profile?.name ?? user.user_metadata?.full_name ?? user.email ?? "",
      phone: profile?.phone ?? "",
      role: profile?.role ?? "CUSTOMER",
    };
  } catch (error) {
    console.error("Session verification failed:", error);
    return null;
  }
}

export function hasRole(role: string, allowed: string[]) { return allowed.includes(role); }
export function isAdmin(role?: string) { return role === "ADMIN" || role === "SUPER_ADMIN"; }
export function isStaff(role?: string) { return isAdmin(role) || role === "STAFF" || role === "INVENTORY_MANAGER" || role === "SALES_MANAGER" || role === "FINANCE_OFFICER" || role === "LOGISTICS_MANAGER"; }
export function hashToken(token: string) { return createHash("sha256").update(token).digest("hex"); }
export async function createSession(_userId: string) { return true; }
export async function destroySession() { const supabase = await createClient(); await supabase.auth.signOut(); }
