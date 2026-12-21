import { NextResponse } from "next/server";
export const runtime = "nodejs";
export async function GET(request: Request) {
  const url = new URL(request.url);
  const status = url.searchParams.get("status") ?? "pending";
  const txRef = url.searchParams.get("tx_ref") ?? "";
  const transactionId = url.searchParams.get("transaction_id") ?? "";
  const destination = new URL("/account?payment=" + encodeURIComponent(status) + "&reference=" + encodeURIComponent(txRef), url.origin);
  if (status === "successful" && txRef && transactionId) destination.searchParams.set("verification", "pending");
  return NextResponse.redirect(destination, 303);
}
