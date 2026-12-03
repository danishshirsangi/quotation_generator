import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import QuotationStudio from "./quotation-studio";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return <QuotationStudio userEmail={user.email ?? ""} />;
}
