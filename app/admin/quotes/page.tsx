import { redirect } from "next/navigation";
import { getCurrentUser, isStaff } from "@/lib/auth";
import QuoteDesk from "./quote-desk";
export const dynamic = "force-dynamic";
export default async function AdminQuotesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (!isStaff(user.role)) redirect("/account");
  return <QuoteDesk />;
}
