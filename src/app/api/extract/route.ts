import { GoogleGenAI } from "@google/genai";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const EXTRACTION_PROMPT = `
Read this handwritten landscaping quotation or plant list. Return ONLY valid JSON with this exact structure:
{
  "headline": "",
  "project": "",
  "date": null,
  "customerName": "",
  "customerAddress": "",
  "transport": null,
  "notes": "",
  "items": [
    {
      "plantName": "",
      "quantity": null,
      "rate": null,
      "amount": null,
      "confidence": 0.0,
      "note": ""
    }
  ],
  "warnings": []
}
Rules:
- Transcribe exactly what is visibly written. Do not invent missing quantities, rates, dates, names, or amounts.
- Use JSON null when a value is absent or unreadable. Use a number for clearly readable numeric values.
- "confidence" must be between 0 and 1 and reflects confidence in the overall row transcription.
- Add a warning for any ambiguous, crossed-out, overwritten, or uncertain value. Explain which row/field needs human review.
- Keep original handwritten amounts in "amount". Do not correct arithmetic.
- If an amount does not equal quantity multiplied by rate, keep the handwritten amount and add a warning describing the mismatch.
- Treat crossed-out rows as excluded and mention them in warnings rather than including them as live items.
- Do not include decorative prose or markdown fences. Return JSON only.
`;

function parseModelJson(text: string) {
  const trimmed = text.trim().replace(/^\x60{3}(?:json)?\s*/i, "").replace(/\s*\x60{3}$/i, "");
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The AI response did not contain a JSON object.");
  return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Please sign in before extracting a document." }, { status: 401 });

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "Choose an image or PDF to upload." }, { status: 400 });

  const maxMb = Number(process.env.MAX_UPLOAD_MB ?? 12);
  if (file.size < 1 || file.size > maxMb * 1024 * 1024) {
    return NextResponse.json({ error: `File must be smaller than ${maxMb} MB.` }, { status: 413 });
  }
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  if (!allowedTypes.includes(file.type)) {
    return NextResponse.json({ error: "Supported files: JPG, PNG, WEBP, and PDF." }, { status: 415 });
  }

  const apiKey = process.env.GEMINI_API_KEY ?? process.env.AI_API_KEY;
  if (!apiKey) return NextResponse.json({ error: "AI extraction is not configured. Add GEMINI_API_KEY in your deployment environment." }, { status: 503 });

  try {
    const ai = new GoogleGenAI({ apiKey });
    const data = Buffer.from(await file.arrayBuffer()).toString("base64");
    const result = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL ?? process.env.AI_MODEL ?? "gemini-2.5-flash",
      contents: [{
        role: "user",
        parts: [
          { text: EXTRACTION_PROMPT },
          { inlineData: { mimeType: file.type, data } },
        ],
      }],
      config: { temperature: 0.1, responseMimeType: "application/json" },
    });
    const extracted = parseModelJson(result.text ?? "");
    if (!Array.isArray(extracted.items)) {
      return NextResponse.json({ error: "The AI could not identify a plant table. Try a clearer scan or enter the details manually." }, { status: 422 });
    }

    const items = extracted.items.map((raw: unknown, index: number) => {
      const row = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      const numberOrNull = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : null;
      return {
        id: `extract-${index + 1}`,
        plantName: typeof row.plantName === "string" ? row.plantName : "",
        quantity: numberOrNull(row.quantity),
        rate: numberOrNull(row.rate),
        amount: numberOrNull(row.amount),
        handwrittenAmount: numberOrNull(row.amount),
        confidence: numberOrNull(row.confidence),
        note: typeof row.note === "string" ? row.note : "",
        approved: false,
      };
    });

    return NextResponse.json({
      extracted: {
        headline: typeof extracted.headline === "string" ? extracted.headline : "",
        project: typeof extracted.project === "string" ? extracted.project : "",
        date: typeof extracted.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(extracted.date) ? extracted.date : new Date().toISOString().slice(0, 10),
        customerName: typeof extracted.customerName === "string" ? extracted.customerName : "",
        customerAddress: typeof extracted.customerAddress === "string" ? extracted.customerAddress : "",
        transport: numberOrNull(extracted.transport) ?? 0,
        notes: typeof extracted.notes === "string" ? extracted.notes : "",
        items,
      },
      warnings: Array.isArray(extracted.warnings) ? extracted.warnings.filter((x: unknown) => typeof x === "string").slice(0, 30) : [],
      sourceName: file.name,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI extraction failed.";
    return NextResponse.json({ error: `Could not extract this file: ${message}` }, { status: 502 });
  }
}
