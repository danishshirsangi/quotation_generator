import type { Quotation, QuotationItem } from "./types";

export function lineCalculation(item: QuotationItem) {
  if (item.quantity === null || item.rate === null) return null;
  return Math.round((item.quantity * item.rate + Number.EPSILON) * 100) / 100;
}

export function itemHasDiscrepancy(item: QuotationItem) {
  if (item.discrepancyAcknowledged) return false;
  const calculated = lineCalculation(item);
  return calculated !== null && item.amount !== null && Math.abs(calculated - item.amount) > 0.009;
}

export function plantSubtotal(items: QuotationItem[]) {
  return items.reduce((sum, item) => sum + (item.amount ?? 0), 0);
}

export function grandTotal(quotation: Quotation) {
  return plantSubtotal(quotation.items) + quotation.transport;
}

export function formatINR(value: number | null | undefined) {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(value);
}

const ones = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
function underThousand(n: number): string {
  if (n < 20) return ones[n];
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? " " + ones[n % 10] : "");
  return ones[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + underThousand(n % 100) : "");
}
export function amountInWords(value: number) {
  const n = Math.round(value);
  if (!n) return "Zero Rupees Only";
  const parts: string[] = [];
  let rest = n;
  for (const [size, label] of [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"], [1, ""]] as [number, string][]) {
    const chunk = Math.floor(rest / size);
    if (chunk) {
      parts.push(underThousand(chunk) + (label ? " " + label : ""));
      rest %= size;
    }
  }
  return "Rupees " + parts.join(" ") + " Only";
}
