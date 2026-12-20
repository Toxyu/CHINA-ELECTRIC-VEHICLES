import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const enquiryPayload = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  country: z.string().trim().min(1).max(100),
  cityOrPort: z.string().trim().max(120).optional().default(""),
  vehicle: z.string().trim().min(1).max(240),
  vehicleId: z.string().uuid().optional(), 
  quantity: z.number().int().min(1).max(100).optional().default(1),
  budget: z.string().trim().max(80).optional().default(""),
  notes: z.string().trim().max(2000).optional().default(""),
});

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Please submit a valid enquiry." }, { status: 400 });
  }

  // Accept the current UI field (vehicleBrief) and the database field (vehicle).
  const input = typeof body === "object" && body !== null
    ? { ...body, vehicle: "vehicle" in body ? body.vehicle : "vehicleBrief" in body ? body.vehicleBrief : undefined }
    : body;
  const parsed = enquiryPayload.safeParse(input);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check your name, email, destination country and vehicle details, then try again." }, { status: 400 });
  }

  try {
    const { name, email, country, cityOrPort, vehicle, vehicleId, quantity, budget, notes } = parsed.data;
    const customer = await getCurrentUser();
    const { data, error } = await getSupabaseAdmin()
      .from("enquiries")
      .insert({ name, email, country, city_or_port: cityOrPort || null, vehicle, vehicle_id: vehicleId ?? null, quantity, budget: budget || null, notes: notes || null, status: "RECEIVED", user_id: customer?.id ?? null })
      .select("id, created_at")
      .single();

    if (error) {
      console.error("Enquiry insert failed:", error);
      return NextResponse.json({ error: "We couldn't save your enquiry right now. Please try again shortly." }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      enquiry: data,
      message: "Your enquiry has been received. Our team will follow up using the email address you provided.",
    }, { status: 201 });
  } catch (error) {
    console.error("Enquiry submission failed:", error);
    return NextResponse.json({ error: "Enquiry service is temporarily unavailable. Please try again shortly." }, { status: 503 });
  }
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isStaff(user.role)) return NextResponse.json({ error: "You do not have permission to view enquiries." }, { status: 403 });

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("enquiries")
      .select("id, name, email, country, vehicle, budget, notes, status, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Enquiry list failed:", error);
      return NextResponse.json({ error: "Unable to load enquiries." }, { status: 500 });
    }
    return NextResponse.json({ enquiries: data ?? [] });
  } catch {
    return NextResponse.json({ error: "Unable to load enquiries." }, { status: 503 });
  }
}
