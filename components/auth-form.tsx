"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type AuthMode = "login" | "register" | "forgot" | "reset" | "verify" | "admin";

export function AuthForm({ mode, token = "", returnTo = "customer" }: { mode: AuthMode; token?: string; returnTo?: "customer" | "admin" }) {
  const router = useRouter();
  const [values, setValues] = useState({ name: "", email: "", password: "", confirmPassword: "", phone: "" });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [passwordUpdated, setPasswordUpdated] = useState(false);

  useEffect(() => {
    if (mode === "admin" && new URLSearchParams(window.location.search).get("password") === "updated") setPasswordUpdated(true);
  }, [mode]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setMessage("");
    if (mode === "reset" && values.password !== values.confirmPassword) { setMessage("Your passwords do not match."); return; }
    setBusy(true);
    const endpoint = mode === "register" ? "/api/auth/register"
      : mode === "admin" ? "/api/auth/admin-login"
        : mode === "login" ? "/api/auth/login"
          : mode === "forgot" ? "/api/auth/forgot-password"
            : mode === "reset" ? "/api/auth/reset-password" : "/api/auth/verify";

    const payload = mode === "register"
      ? { name: values.name, email: values.email, password: values.password, phone: values.phone }
      : mode === "forgot" ? { email: values.email, returnTo }
        : mode === "verify" ? { token }
          : mode === "reset" ? { password: values.password }
            : { email: values.email, password: values.password };

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({})) as { error?: string; message?: string; requiresEmailConfirmation?: boolean };
      if (!response.ok) throw new Error(data.error || "Request could not be completed. Please try again.");
      setMessage(data.message || "Request completed.");
      if (mode === "login") router.replace("/account");
      if (mode === "register" && !data.requiresEmailConfirmation) router.replace("/account");
      if (mode === "admin") router.replace("/admin");
      if (mode === "reset") {
        window.setTimeout(() => router.replace(returnTo === "admin" ? "/admin/login?password=updated" : "/login?password=updated"), 900);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "register" ? "Create your account"
    : mode === "forgot" ? "Reset your password"
      : mode === "reset" ? "Choose a new password"
        : mode === "verify" ? "Verify your email"
          : mode === "admin" ? "Administrator sign in" : "Welcome back";

  return <main className="auth-page">
    {mode !== "admin" && <header className="catalog-nav"><Link href="/" className="brand"><span className="brand-icon">E.V</span><span>E.V <b>CHINA</b><small>GLOBAL MOBILITY</small></span></Link><Link href="/" className="back-link">Back to home</Link></header>}
    <section className="auth-card"><div className="section-kicker">E.V CHINA GLOBAL {mode === "admin" ? "ADMINISTRATION" : "CUSTOMER PORTAL"}</div><h1>{title}</h1>
      <form onSubmit={(event) => void submit(event)}>
        {mode === "register" && <label>Full name<input required autoComplete="name" maxLength={120} value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })}/></label>}
        {(mode === "login" || mode === "register" || mode === "forgot" || mode === "admin") && <label>Email address<input required type="email" autoComplete="email" maxLength={254} value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })}/></label>}
        {mode === "register" && <label>Phone (optional)<input autoComplete="tel" maxLength={40} value={values.phone} onChange={(event) => setValues({ ...values, phone: event.target.value })}/></label>}
        {(mode === "login" || mode === "register" || mode === "reset" || mode === "admin") && <label>{mode === "reset" ? "New password" : "Password"}<input required type="password" autoComplete={mode === "register" || mode === "reset" ? "new-password" : "current-password"} minLength={mode === "register" || mode === "reset" ? 12 : 1} maxLength={128} value={values.password} onChange={(event) => setValues({ ...values, password: event.target.value })}/>{(mode === "register" || mode === "reset") && <small>Use at least 12 characters.</small>}</label>}{mode === "reset" && <label>Confirm new password<input required type="password" autoComplete="new-password" minLength={12} maxLength={128} value={values.confirmPassword} onChange={(event) => setValues({ ...values, confirmPassword: event.target.value })}/></label>}
        {mode === "verify" && <p>Use the secure verification link sent to your email address.</p>}
        <button className="button button-dark form-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : mode === "verify" ? "Verify email address" : title}</button>
      </form>
      {passwordUpdated && <p className="auth-message" role="status" aria-live="polite">Password updated successfully. Sign in with your new password.</p>}{message && <p className="auth-message" role="status" aria-live="polite">{message}</p>}
      <div className="auth-links">
        {mode === "login" && <><Link href="/register">Create account</Link><Link href="/forgot-password">Forgot password?</Link><Link href="/admin/login">Staff sign in</Link></>}{mode === "admin" && <Link href="/forgot-password?returnTo=admin">Forgot your administrator password?</Link>}
        {mode === "register" && <Link href="/login">Already have an account? Sign in</Link>}
        {(mode === "forgot" || mode === "reset" || mode === "verify") && <Link href="/login">Return to sign in</Link>}
      </div>
    </section>
  </main>;
}
