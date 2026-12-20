import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { registerSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter a valid name and email. Passwords must be at least 12 characters." },
      { status: 400 },
    );
  }

  try {
    const { name, email, password, phone } = parsed.data;
    const supabase = await createClient();
    const appUrl = process.env.APP_URL || new URL(request.url).origin;
    const redirectTo = new URL("/auth/callback?next=/account", appUrl).toString();

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectTo,
        data: { full_name: name, phone: phone || "" },
      },
    });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("already") || msg.includes("registered")) {
        return NextResponse.json(
          { error: "If this email is already registered, sign in or reset your password." },
          { status: 409 },
        );
      }
      console.error("Supabase registration failed:", error.message);
      return NextResponse.json(
        { error: "Account could not be created. Check your details and try again." },
        { status: 400 },
      );
    }

    // The database trigger creates the CUSTOMER profile atomically with auth.users.
    // This avoids a privileged service key in the public registration path.
    if (!data.user) {
      console.error("Supabase registration returned no user.");
      return NextResponse.json(
        { error: "Account could not be created. Please try again." },
        { status: 503 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        requiresEmailConfirmation: !data.session,
        message: data.session
          ? "Your account is ready. You can now sign in."
          : "If this address can be registered, confirmation instructions will be sent. If you already have an account, sign in or reset your password.",
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Registration request failed:", error);
    return NextResponse.json(
      { error: "Registration is temporarily unavailable. Please try again." },
      { status: 503 },
    );
  }
}
