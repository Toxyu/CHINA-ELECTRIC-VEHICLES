"use client";
import { useEffect, useState } from "react";\nimport Link from "next/link";
type Quote = { id: string; quote_number: string; customer_id: string; currency: string; total: number; status: string; created_at: string };
const currencies = ["USD","KES","EUR","GBP","CNY","AED"];
export default function QuoteDesk() {
  const [quotes,setQuotes] = useState<Quote[]>([]);
  const [customerEmail,setCustomerEmail] = useState("");
  const [currency,setCurrency] = useState("USD");
  const [description,setDescription] = useState("Electric vehicle");
  const [quantity,setQuantity] = useState("1");
  const [unitPrice,setUnitPrice] = useState("");
  const [tax,setTax] = useState("0");
  const [shipping,setShipping] = useState("0");
  const [validUntil,setValidUntil] = useState("");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  async function load() {
    const response = await fetch("/api/documents/quotes",{cache:"no-store"});
    const result = await response.json();
    if(!response.ok) throw new Error(result.error || "Could not load quotations.");
    setQuotes(result.quotes || []);
  }
  useEffect(()=>{\n    let active = true;\n    fetch("/api/documents/quotes",{cache:"no-store"})\n      .then(async response=>{const result=await response.json(); if(!response.ok) throw new Error(result.error || "Could not load quotations."); if(active) setQuotes(result.quotes || []);})\n      .catch(e=>{if(active) setMessage(e instanceof Error ? e.message : "Could not load quotations.");});\n    return ()=>{active=false;};\n  },[]);
  async function createQuote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if(busy) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/documents/quotes",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
        customerEmail,currency,items:[{description,quantity:Number(quantity),unitPrice:Number(unitPrice)}],
        tax:Number(tax),shipping:Number(shipping),validUntil:validUntil || undefined
      })});
      const result = await response.json();
      if(!response.ok) throw new Error(result.error || "Quotation could not be created.");
      setMessage("Quotation " + result.quote.quote_number + " issued to " + customerEmail + ".");
      setCustomerEmail(""); setUnitPrice(""); setTax("0"); setShipping("0"); await load();
    } catch(e) { setMessage(e instanceof Error ? e.message : "Quotation failed."); }
    finally { setBusy(false); }
  }
  async function issueInvoice(quoteId:string) {
    setBusy(true); setMessage("");
    try {
      const response=await fetch("/api/documents/invoices",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({quoteId})});
      const result=await response.json();
      if(!response.ok) throw new Error(result.error || "Invoice could not be issued.");
      setMessage("Invoice " + result.invoice.invoice_number + " issued.");
      await load();
    } catch(e) { setMessage(e instanceof Error ? e.message : "Invoice failed."); }
    finally { setBusy(false); }
  }
  return <main className="catalog-page"><header className="catalog-nav"><Link className="brand" href="/admin">E.V <b>CHINA</b></Link><Link className="back-link" href="/account">Customer portal</Link></header>
    <section className="catalog-hero"><div className="section-kicker">SALES & FINANCE</div><h1>Quotation<br/><em>desk.</em></h1><p>Create itemised quotations for registered customers. Customers can review and accept them in their portal; finance can then issue an invoice.</p></section>
    <section className="catalog-body">
      <form className="enquiry-form" onSubmit={e=>void createQuote(e)}>
        <h2>Create quotation</h2>
        <label>Registered customer email<input type="email" required value={customerEmail} onChange={e=>setCustomerEmail(e.target.value)} /></label>
        <label>Currency<select value={currency} onChange={e=>setCurrency(e.target.value)}>{currencies.map(c=><option key={c}>{c}</option>)}</select></label>
        <label>Line item description<input required maxLength={180} value={description} onChange={e=>setDescription(e.target.value)} /></label>
        <label>Quantity<input type="number" min="1" max="10000" required value={quantity} onChange={e=>setQuantity(e.target.value)} /></label>
        <label>Unit price<input type="number" min="0" step="0.01" required value={unitPrice} onChange={e=>setUnitPrice(e.target.value)} /></label>
        <label>Tax<input type="number" min="0" step="0.01" value={tax} onChange={e=>setTax(e.target.value)} /></label>
        <label>Shipping<input type="number" min="0" step="0.01" value={shipping} onChange={e=>setShipping(e.target.value)} /></label>
        <label>Valid until<input type="date" value={validUntil} onChange={e=>setValidUntil(e.target.value)} /></label>
        <button className="button button-dark" disabled={busy || !unitPrice}>{busy ? "Processing…" : "Issue quotation"}</button>
      </form>
      {message && <p role="status" aria-live="polite">{message}</p>}
      <h2>Recent quotations</h2>
      {quotes.length ? <div className="account-grid">{quotes.map(q=><article className="account-card" key={q.id}><b>{q.quote_number}</b><p>{q.currency} {Number(q.total).toFixed(2)} · {q.status}</p><small>{new Date(q.created_at).toLocaleString()}</small><p><a href={`/api/documents/quotes/${q.id}/pdf`}>Download PDF</a></p>{q.status==="ACCEPTED" && <button className="button button-lime" disabled={busy} onClick={()=>void issueInvoice(q.id)}>Issue invoice</button>}</article>)}</div> : <p className="muted">No quotations yet.</p>}
    </section>
  </main>;
}
