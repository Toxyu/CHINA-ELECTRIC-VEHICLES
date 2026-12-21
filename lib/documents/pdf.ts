import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

type DocumentRecord = {
  quote_number?: string;
  invoice_number?: string;
  currency: string;
  subtotal: number;
  tax: number;
  shipping: number;
  total: number;
  amount_paid?: number;
  status: string;
  valid_until?: string | null;
  due_date?: string | null;
  terms?: string;
  line_items: Array<{ description: string; quantity: number; unit_price: number; total: number }>;
};

const money = (value: number, currency: string) => Number(value).toFixed(2) + " " + currency;

export async function renderCommercialPdf(
  kind: "quote" | "invoice",
  record: DocumentRecord,
  customer: { name: string; email: string }
) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const dark = rgb(0.08, 0.12, 0.18);
  const muted = rgb(0.38, 0.42, 0.47);
  const draw = (text: string, x: number, y: number, size = 10, font = regular, color = dark) => {
    const safe = String(text).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\x20-\x7E]/g, "?").slice(0, 110);
    page.drawText(safe, { x, y, size, font, color });
  };
  const number = kind === "quote" ? record.quote_number : record.invoice_number;
  draw("EV CHINA", 44, 790, 24, bold);
  draw(kind === "quote" ? "QUOTATION" : "COMMERCIAL INVOICE", 44, 752, 18, bold);
  draw(number ?? "", 44, 730, 11, bold);
  draw("CUSTOMER", 44, 690, 9, bold, muted);
  draw(customer.name, 44, 672, 11, bold);
  draw(customer.email, 44, 656, 10);
  draw("STATUS: " + record.status, 370, 690, 9, bold);
  if (record.valid_until) draw("Valid until: " + record.valid_until, 370, 672, 9, regular, muted);
  if (record.due_date) draw("Due date: " + record.due_date, 370, 672, 9, regular, muted);
  page.drawLine({ start: { x: 44, y: 628 }, end: { x: 551, y: 628 }, thickness: 1, color: muted });
  draw("DESCRIPTION", 44, 608, 9, bold, muted);
  draw("QTY", 355, 608, 9, bold, muted);
  draw("UNIT PRICE", 405, 608, 9, bold, muted);
  draw("TOTAL", 500, 608, 9, bold, muted);
  let y = 584;
  for (const item of record.line_items.slice(0, 22)) {
    draw(item.description, 44, y, 9);
    draw(String(item.quantity), 355, y, 9);
    draw(money(item.unit_price, record.currency), 405, y, 8);
    draw(money(item.total, record.currency), 500, y, 8);
    y -= 22;
  }
  const totalsY = Math.max(y - 14, 110);
  page.drawLine({ start: { x: 350, y: totalsY + 18 }, end: { x: 551, y: totalsY + 18 }, thickness: 0.7, color: muted });
  draw("Subtotal", 365, totalsY, 9, regular, muted);
  draw(money(Number(record.subtotal), record.currency), 470, totalsY, 9, bold);
  draw("Tax", 365, totalsY - 18, 9, regular, muted);
  draw(money(Number(record.tax), record.currency), 470, totalsY - 18, 9);
  draw("Shipping", 365, totalsY - 36, 9, regular, muted);
  draw(money(Number(record.shipping), record.currency), 470, totalsY - 36, 9);
  draw("TOTAL", 365, totalsY - 62, 11, bold);
  draw(money(Number(record.total), record.currency), 460, totalsY - 62, 11, bold);
  if (kind === "invoice") {
    draw("Amount paid", 365, totalsY - 84, 9, regular, muted);
    draw(money(Number(record.amount_paid ?? 0), record.currency), 470, totalsY - 84, 9);
    draw("Balance due", 365, totalsY - 102, 10, bold);
    draw(money(Number(record.total) - Number(record.amount_paid ?? 0), record.currency), 460, totalsY - 102, 10, bold);
  }
  if (record.terms) draw("Terms: " + record.terms, 44, 76, 8, regular, muted);
  draw("Generated electronically by EV CHINA. Contact sales for assistance.", 44, 48, 8, regular, muted);
  return Buffer.from(await pdf.save());
}
