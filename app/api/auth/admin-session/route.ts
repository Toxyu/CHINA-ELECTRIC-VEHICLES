import { NextResponse } from "next/server";
import { getCurrentUser, isStaff } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: { "Cache-Control": "no-store" } });
  if (!isStaff(user.role)) return NextResponse.json({ error: "Staff access required." }, { status: 403, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ user }, { headers: { "Cache-Control": "no-store" } });
}
