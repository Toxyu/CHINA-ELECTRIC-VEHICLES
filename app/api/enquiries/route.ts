import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, isStaff } from "@/lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase/admin";

const enquiryPayload = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  phone: z.string().trim().max(40).optional().default(""),
  country: z.string().trim().min(1).max(100),
  cityOrPort: z.string().trim().max(120).optional().default(""),
  vehicle: z.string().trim().min(1).max(240),
  vehicleId: z.string().uuid().optional(),
  quantity: z.number().int().min(1).max(100).optional().default(1),
  budget: z.string().trim().max(80).optional().default(""),
  notes: z.string().trim().max(2000).optional().default(""),
});

function validOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin;
}

export async function POST(request: Request) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Please submit a valid enquiry." }, { status: 400 }); }

  const input = typeof body === "object" && body !== null
    ? { ...body, vehicle: "vehicle" in body ? body.vehicle : "vehicleBrief" in body ? body.vehicleBrief : undefined }
    : body;
  const parsed = enquiryPayload.safeParse(input);
  if (!parsed.success) return NextResponse.json({ error: "Check your name, email, destination country and vehicle details, then try again." }, { status: 400 });

  try {
    const account = await getCurrentUser();
    const { name, email, phone, country, cityOrPort, vehicle, vehicleId, quantity, budget, notes } = parsed.data;
    const message = [
      "Vehicle: " + vehicle,
      "Destination country: " + country,
      cityOrPort ? "City / port: " + cityOrPort : "",
      "Quantity: " + quantity,
      budget ? "Budget: " + budget : "",
      notes ? "Additional notes: " + notes : "",
    ].filter(Boolean).join("\n");
    const { data, error } = await getSupabaseAdmin().from("enquiries").insert({
      customer_id: account?.id ?? null,
      name,
      email: account?.email || email,
      phone: account?.phone || phone || null,
      message,
      car_id: vehicleId ?? null,
      status: "NEW",
    }).select("id, created_at").single();
    if (error) {
      console.error("Enquiry insert failed:", error.message);
      return NextResponse.json({ error: "We could not save your enquiry right now. Please try again shortly." }, { status: 500, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ success: true, enquiry: data, message: "Your enquiry has been received. Our team will follow up using the email address you provided." }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Enquiry submission failed:", error);
    return NextResponse.json({ error: "Enquiry service is temporarily unavailable. Please try again shortly." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  if (!isStaff(user.role)) return NextResponse.json({ error: "You do not have permission to view enquiries." }, { status: 403 });
  try {
    const { data, error } = await getSupabaseAdmin().from("enquiries")
      .select("id, name, email, phone, message, car_id, customer_id, status, admin_reply, created_at")
      .order("created_at", { ascending: false });
    if (error) {
      console.error("Enquiry list failed:", error.message);
      return NextResponse.json({ error: "Unable to load enquiries." }, { status: 500 });
    }
    return NextResponse.json({ enquiries: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Enquiry list request failed:", error);
    return NextResponse.json({ error: "Unable to load enquiries." }, { status: 503 });
  }
}
