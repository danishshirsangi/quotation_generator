import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const itemSchema = z.object({
  id: z.string().min(1),
  plantName: z.string().max(200),
  quantity: z.number().nonnegative().nullable(),
  rate: z.number().nonnegative().nullable(),
  amount: z.number().nonnegative().nullable(),
  handwrittenAmount: z.number().nonnegative().nullable().optional(),
  confidence: z.number().min(0).max(1).nullable().optional(),
  note: z.string().max(1000).optional(),
  approved: z.boolean().optional(),
  discrepancyAcknowledged: z.boolean().optional(),
});

const quotationSchema = z.object({
  headline: z.string().max(200).default(""),
  project: z.string().max(200).default(""),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  customerName: z.string().max(200).default(""),
  customerAddress: z.string().max(500).default(""),
  items: z.array(itemSchema).max(150),
  transport: z.number().nonnegative().max(100000000).default(0),
  notes: z.string().max(2000).default(""),
  company: z.object({
    name: z.string().min(1).max(200),
    address: z.string().max(300),
    phone: z.string().max(40),
    email: z.string().max(200),
  }),
});

export async function GET() {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { data, error } = await supabase
    .from("quotations")
    .select("id, headline, project, customer_name, quotation_date, total_amount, quotation_data, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ quotations: data ?? [] });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = quotationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid quotation data.", details: parsed.error.flatten() }, { status: 400 });
  }

  const quotation = parsed.data;
  const incomplete = quotation.items.some(item =>
    !item.plantName.trim() || item.quantity === null || item.rate === null || item.amount === null
  );
  const unreviewed = quotation.items.some(item => item.approved === false);
  const unresolvedDiscrepancy = quotation.items.some(item => {
    if (item.discrepancyAcknowledged) return false;
    return item.quantity !== null && item.rate !== null && item.amount !== null
      && Math.abs(item.quantity * item.rate - item.amount) > 0.009;
  });
  if (incomplete || unreviewed || unresolvedDiscrepancy) {
    return NextResponse.json({
      error: "Quotation has incomplete or unverified rows. Resolve every discrepancy and review all extracted values before saving."
    }, { status: 400 });
  }
  const plantSubtotal = quotation.items.reduce((sum, item) => sum + (item.amount ?? 0), 0);
  const total = Math.round((plantSubtotal + quotation.transport + Number.EPSILON) * 100) / 100;

  const { data: savedId, error } = await supabase.rpc("save_quotation_keep_latest_10", {
    p_headline: quotation.headline,
    p_project: quotation.project,
    p_customer_name: quotation.customerName,
    p_quotation_date: quotation.date,
    p_total_amount: total,
    p_quotation_data: quotation,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ id: savedId, total, message: "Quotation saved. Your 10 most recent quotations are retained." });
}
