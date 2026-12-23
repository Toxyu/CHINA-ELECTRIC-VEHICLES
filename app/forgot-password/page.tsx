"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthForm } from "@/components/auth-form";

function ForgotPasswordForm() {
  const returnTo = useSearchParams().get("returnTo") === "admin" ? "admin" : "customer";
  return <AuthForm mode="forgot" returnTo={returnTo}/>;
}

export default function ForgotPasswordPage() {
  return <Suspense fallback={<main className="auth-page">Loading secure recovery…</main>}><ForgotPasswordForm/></Suspense>;
}
