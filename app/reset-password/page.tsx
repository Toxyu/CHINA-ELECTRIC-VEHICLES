"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthForm } from "@/components/auth-form";

function ResetPasswordForm() {
  const token = useSearchParams().get("token") || "";
  const returnTo = useSearchParams().get("returnTo") === "admin" ? "admin" : "customer";
  return <AuthForm mode="reset" token={token} returnTo={returnTo}/>;
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<main className="auth-page">Loading reset form…</main>}><ResetPasswordForm/></Suspense>;
}
