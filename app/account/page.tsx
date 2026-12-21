"use client";
import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, Download, FileText, LogOut, Zap } from "lucide-react";

type AccountData = {
  user: { id: string; name: string; email: string; role: string; phone: string };
  enquiries: { id: string; vehicleBrief: string; country: string; status: string; createdAt: string }[];
  quotes: { id: string; number: string; status: string; currency: string; total: string; validUntil: string | null; invoice: { id: string; number: string } | null }[];
  invoices: { id: string; number: string; currency: string; total: number; amountPaid: number; balance: number; status: string; dueDate: string | null }[];
  orders: never[]; savedVehicles: never[]; notifications: never[];
  degraded?: boolean; unavailableSections?: string[];
};
const money = (amount: number, currency: string) => new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);

export default function AccountPage() {
  const router = useRouter();
  const [data, setData] = useState<AccountData | null>(null);
  const [error, setError] = useState("");
  const [profileStatus, setProfileStatus] = useState("");
  const [actionStatus, setActionStatus] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  async function refreshAccount() {
    const response = await fetch("/api/account", { cache: "no-store", credentials: "same-origin" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Account could not be loaded.");
    setError(""); setData(result);
  }
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get("payment");
    const reference = params.get("reference");
    if (!payment) return;
    if (payment === "successful") setActionStatus("Payment confirmed" + (reference ? " · " + reference : "") + ". Your invoice balance has been updated.");
    else if (payment === "pending") setActionStatus("Payment is being verified. Refresh your account shortly to see the confirmed status.");
    else setActionStatus("Payment was not completed" + (reference ? " · " + reference : "") + ". Your invoice remains available for another attempt.");
    params.delete("payment");
    params.delete("reference");
    const query = params.toString();
    window.history.replaceState({}, "", window.location.pathname + (query ? "?" + query : ""));
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/account", { cache: "no-store", credentials: "same-origin" })
      .then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error || "Account could not be loaded."); if (active) { setError(""); setData(result); } })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Account data could not be loaded."); });
    return () => { active = false; };
  }, []);

  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try { await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }); }
    finally { router.replace("/"); router.refresh(); }
  }
  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (savingProfile) return;
    setSavingProfile(true); setProfileStatus("");
    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/account/profile", { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: formData.get("name"), phone: formData.get("phone") }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Profile could not be updated.");
      setData(current => current ? { ...current, user: { ...current.user, name: result.user.name, phone: result.user.phone || "" } } : current);
      setProfileStatus("Profile updated.");
    } catch (reason) { setProfileStatus(reason instanceof Error ? reason.message : "Profile could not be updated."); }
    finally { setSavingProfile(false); }
  }
  async function decideQuote(id: string, decision: "ACCEPTED" | "REJECTED") {
    setBusyId(id); setActionStatus("");
    try {
      const response = await fetch("/api/documents/quotes/" + id, { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Quotation decision could not be saved.");
      await refreshAccount();
      setActionStatus(decision === "ACCEPTED" ? "Quotation accepted. Our team can now issue the invoice." : "Quotation declined.");
    } catch (reason) { setActionStatus(reason instanceof Error ? reason.message : "Quotation update failed."); }
    finally { setBusyId(""); }
  }
  async function payInvoice(id: string) {
    setBusyId(id); setActionStatus("");
    try {
      const response = await fetch("/api/payments/flutterwave", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ invoiceId: id }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.checkoutUrl) throw new Error(result.error || "Payment checkout could not be opened.");
      window.location.assign(result.checkoutUrl);
    } catch (reason) { setActionStatus(reason instanceof Error ? reason.message : "Payment could not be started."); setBusyId(""); }
  }

  return <main className="catalog-page">
    <header className="catalog-nav"><Link href="/" className="brand"><span className="brand-icon"><Zap/></span><span>E.V <b>CHINA</b><small>GLOBAL MOBILITY</small></span></Link><button className="back-link logout-button" onClick={() => void logout()} disabled={loggingOut}><LogOut size={15}/> Sign out</button></header>
    {error ? <section className="auth-card"><div className="section-kicker">CUSTOMER PORTAL</div><h1>We couldn’t load your account</h1><p>{error}</p><button className="button button-dark" onClick={() => { setError(""); void refreshAccount().catch(reason => setError(reason instanceof Error ? reason.message : "Please retry.")); }}>Retry account loading</button><p className="muted">Your session has not been intentionally ended. Sign in again only if your session has expired.</p></section>
    : !data ? <section className="catalog-body">Loading account…</section>
    : <section className="account-page">
      {data.degraded && <div className="form-hint" role="status" aria-live="polite">Your account is open, but {data.unavailableSections?.join(", ")} could not be loaded. Other services remain available. <button className="back-link" onClick={() => void refreshAccount().catch(reason => setError(reason instanceof Error ? reason.message : "Please retry."))}>Retry</button></div>}
      <div className="account-heading"><div><div className="section-kicker">CUSTOMER PORTAL</div><h1>Hello, <em>{data.user.name}</em></h1><p>{data.user.email}</p></div><Link className="button button-lime" href="/inventory">Browse vehicles</Link></div>
      {actionStatus && <p className="form-hint" role="status" aria-live="polite">{actionStatus}</p>}
      <h2>Enquiry history</h2>
      {data.enquiries.length ? <div className="account-grid">{data.enquiries.map(item => <article className="account-card" key={item.id}><b>{item.vehicleBrief}</b><p>{item.country} · {item.status}</p><small>{new Date(item.createdAt).toLocaleDateString()}</small></article>)}</div> : <p className="muted">No enquiries linked to this account yet. Submit an enquiry using your registered email address.</p>}
      <h2>Quotations</h2>
      {data.quotes.length ? <div className="quote-list">{data.quotes.map(quote => <article className="quote-card" key={quote.id}>
        <div className="quote-card-head"><div><span className="section-kicker">{quote.number}</span><h2>{money(Number(quote.total), quote.currency)}</h2><p>{quote.status.replaceAll("_", " ")}{quote.validUntil ? " · Valid until " + new Date(quote.validUntil).toLocaleDateString() : ""}</p></div></div>
        <div className="quote-card-foot"><a className="button button-dark" href={`/api/documents/quotes/${quote.id}/pdf`}><Download size={15}/> Download PDF</a>
          {quote.status === "ISSUED" && <><button className="button button-lime" disabled={busyId === quote.id} onClick={() => void decideQuote(quote.id, "ACCEPTED")}>{busyId === quote.id ? "Saving…" : "Accept quotation"}</button><button className="button button-glass" disabled={busyId === quote.id} onClick={() => void decideQuote(quote.id, "REJECTED")}>Decline</button></>}
        </div></article>)}</div> : <p className="muted">No quotations have been issued to this account.</p>}
      <h2>Invoices and payments</h2>
      {data.invoices.length ? <div className="account-grid">{data.invoices.map(invoice => <article className="account-card" key={invoice.id}>
        <span className="section-kicker">{invoice.number}</span><b>{money(invoice.total, invoice.currency)}</b><p>{invoice.status.replaceAll("_", " ")} · Paid {money(invoice.amountPaid, invoice.currency)}</p><p>Balance due: <strong>{money(invoice.balance, invoice.currency)}</strong></p>{invoice.dueDate && <small>Due {new Date(invoice.dueDate).toLocaleDateString()}</small>}
        <div className="quote-card-foot"><a className="button button-dark" href={`/api/documents/invoices/${invoice.id}/pdf`}><FileText size={15}/> Invoice PDF</a>{invoice.balance > 0 && ["ISSUED","PARTIALLY_PAID","OVERDUE"].includes(invoice.status) && <button className="button button-lime" disabled={busyId === invoice.id} onClick={() => void payInvoice(invoice.id)}><CreditCard size={15}/>{busyId === invoice.id ? "Opening…" : "Pay securely"}</button>}</div>
      </article>)}</div> : <p className="muted">No invoices have been issued to this account.</p>}
      <h2>Account settings</h2><form className="enquiry-form profile-form" onSubmit={event => void saveProfile(event)}><label>Name<input name="name" required maxLength={120} defaultValue={data.user.name}/></label><label>Email<input value={data.user.email} readOnly/></label><label>Phone<input name="phone" maxLength={40} defaultValue={data.user.phone}/></label><button className="button button-dark" disabled={savingProfile}>{savingProfile ? "Saving…" : "Save account settings"}</button><small className="form-hint" role="status" aria-live="polite">{profileStatus}</small></form>
    </section>}
  </main>;
}
