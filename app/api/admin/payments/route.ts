import { NextResponse } from "next/server";
import { getCurrentUser, hasRole } from "@/lib/auth";

const roles = ["ADMIN", "SUPER_ADMIN", "FINANCE_OFFICER"];

async function unavailable() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!hasRole(user.role, roles)) return NextResponse.json({ error: "Finance access required." }, { status: 403 });
  return NextResponse.json({ error: "Payment ledger is not configured. No payment has been recorded or verified." }, { status: 503 });
}

export async function GET() { return unavailable(); }
export async function POST() { return unavailable(); }
export async function PATCH() { return unavailable(); }
