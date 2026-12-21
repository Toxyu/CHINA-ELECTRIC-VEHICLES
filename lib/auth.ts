import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";

export async function getCurrentUser() {
  try {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) return null;

    // Authentication is established by Supabase Auth. A profile lookup failure
    // must not turn a valid session into a false 401. Privileges fail closed:
    // without a readable profile the user is always treated as CUSTOMER.
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("email,name:full_name,phone,role,is_active")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("[auth] profile lookup failed", { userId: user.id, code: profileError.code, message: profileError.message });
    }
    if (profile?.is_active === false) return null;

    return {
      id: user.id,
      email: profile?.email ?? user.email ?? "",
      name: profile?.name ?? user.user_metadata?.full_name ?? user.email ?? "Customer",
      phone: profile?.phone ?? "",
      role: profile?.role ?? "CUSTOMER",
    };
  } catch (error) {
    console.error("[auth] session verification failed", error);
    return null;
  }
}

export function hasRole(role: string, allowed: string[]) { return allowed.includes(role); }
export function isAdmin(role?: string) { return role === "ADMIN" || role === "SUPER_ADMIN"; }
export function isStaff(role?: string) { return isAdmin(role) || role === "STAFF" || role === "INVENTORY_MANAGER" || role === "SALES_MANAGER" || role === "FINANCE_OFFICER" || role === "LOGISTICS_MANAGER"; }
export function hashToken(token: string) { return createHash("sha256").update(token).digest("hex"); }
export async function destroySession() { const supabase = await createClient(); await supabase.auth.signOut(); }
