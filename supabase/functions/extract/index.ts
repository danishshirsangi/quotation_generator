import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const prompt = `
Read this handwritten landscaping quotation or plant list. Return only valid JSON in this structure:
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
- Transcribe exactly what is visible. Never invent missing or unreadable values.
- Use null for absent or unreadable quantities, rates, amounts, dates, and transport charges.
- Confidence must be between 0 and 1 for each row.
- Add a warning for every unclear, crossed-out, overwritten, or low-confidence field and identify its row/field.
- Preserve the handwritten amount even when it does not equal quantity multiplied by rate. Do not correct arithmetic.
- Exclude clearly crossed-out rows from items and explain their exclusion in warnings.
- Do not add explanatory prose or markdown fences. JSON only.
`;

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunkSize, bytes.length)));
  }
  return btoa(binary);
}

function validFileSignature(bytes: Uint8Array, mimeType: string): boolean {
  if (mimeType === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mimeType === "image/png") return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (mimeType === "image/webp") {
    return String.fromCharCode(...bytes.slice(0, 4)) === "RIFF"
      && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  if (mimeType === "application/pdf") return new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";
  return false;
}

function parseModelJson(value: string): Record<string, unknown> {
  const cleaned = value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("The model did not return a JSON object.");
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
}

const numberOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Only POST requests are supported." }, 405);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return jsonResponse({ error: "Sign in before extracting a document." }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const publishableKeysRaw = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
  let publishableKey: string | undefined;
  if (publishableKeysRaw) {
    try {
      const publishableKeys = JSON.parse(publishableKeysRaw) as Record<string, unknown>;
      if (typeof publishableKeys.default === "string") publishableKey = publishableKeys.default;
    } catch {
      console.error("Could not parse SUPABASE_PUBLISHABLE_KEYS.");
    }
  }
  // Legacy anon keys remain a compatibility fallback while projects migrate to publishable keys.
  const apiKey = publishableKey
    ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")
    ?? Deno.env.get("SUPABASE_ANON_KEY");
  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  if (!supabaseUrl || !apiKey) return jsonResponse({ error: "Supabase function environment is not configured." }, 500);
  if (!geminiKey) return jsonResponse({ error: "AI extraction is not configured. Add GEMINI_API_KEY to Supabase function secrets." }, 503);

  const supabase = createClient(supabaseUrl, apiKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return jsonResponse({ error: "Your login session is invalid or expired. Sign in again." }, 401);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonResponse({ error: "Could not read the uploaded document." }, 400);
  }

  const file = form.get("file");
  if (!(file instanceof File)) return jsonResponse({ error: "Choose an image or PDF to upload." }, 400);

  const maxMb = 12;
  if (file.size < 1 || file.size > maxMb * 1024 * 1024) {
    return jsonResponse({ error: `File must be smaller than ${maxMb} MB.` }, 413);
  }

  const supportedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
  if (!supportedTypes.includes(file.type)) {
    return jsonResponse({ error: "Supported files: JPG, PNG, WEBP, and PDF." }, 415);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!validFileSignature(bytes, file.type)) {
    return jsonResponse({ error: "The uploaded file does not match its declared file type." }, 415);
  }

  const { data: quotaAllowed, error: quotaError } = await supabase.rpc("consume_ai_extraction", {
    p_daily_limit: 15,
  });
  if (quotaError) return jsonResponse({ error: "Could not check your daily AI extraction allowance." }, 500);
  if (quotaAllowed !== true) {
    return jsonResponse({ error: "You have reached the limit of 15 AI extractions today. Please try again tomorrow." }, 429);
  }

  try {
    const model = Deno.env.get("GEMINI_MODEL") ?? "gemini-3.8-flash";
    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            role: "user",
            parts: [
              { text: prompt },
              { inline_data: { mime_type: file.type, data: toBase64(bytes) } },
            ],
          }],
          generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
        }),
      },
    );

    const modelPayload = await geminiResponse.json().catch(() => ({}));
    if (!geminiResponse.ok) {
      const apiMessage = modelPayload?.error?.message ?? "The AI provider rejected the request.";
      return jsonResponse({ error: apiMessage }, geminiResponse.status === 429 ? 429 : 502);
    }

    const modelText = (modelPayload?.candidates?.[0]?.content?.parts ?? [])
      .map((part: { text?: string }) => part.text ?? "")
      .join("");
    const extracted = parseModelJson(modelText);
    if (!Array.isArray(extracted.items)) {
      return jsonResponse({ error: "The AI could not identify a plant table. Try a clearer scan or enter the details manually." }, 422);
    }

    const warnings = Array.isArray(extracted.warnings)
      ? extracted.warnings.filter((item): item is string => typeof item === "string").slice(0, 30)
      : [];

    const rows = extracted.items.slice(0, 150);
    if (extracted.items.length > 150) warnings.push("Only the first 150 plant rows were extracted. Check the remaining source rows manually.");

    const items = rows.map((raw: unknown, index: number) => {
      const row = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
      const confidence = numberOrNull(row.confidence);
      if (confidence === null || confidence < 0.75) {
        warnings.push(`Row ${index + 1}: low or missing AI confidence. Check the handwriting carefully.`);
      }
      const quantity = numberOrNull(row.quantity);
      const rate = numberOrNull(row.rate);
      const amount = numberOrNull(row.amount);
      if (quantity !== null && rate !== null && amount !== null && Math.abs(quantity * rate - amount) > 0.009) {
        warnings.push(`Row ${index + 1} (${typeof row.plantName === "string" ? row.plantName : "unnamed plant"}): written amount differs from quantity × rate. Confirm which value to use.`);
      }
      return {
        id: crypto.randomUUID(),
        plantName: typeof row.plantName === "string" ? row.plantName.slice(0, 200) : "",
        quantity,
        rate,
        amount,
        handwrittenAmount: amount,
        confidence,
        note: typeof row.note === "string" ? row.note.slice(0, 1000) : "",
        approved: false,
      };
    });

    let quotationDate: string;
    if (typeof extracted.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(extracted.date)) {
      quotationDate = extracted.date;
    } else {
      quotationDate = new Date().toISOString().slice(0, 10);
      warnings.push("Quotation date was not confidently read. The date field has been set to today; verify it before generating the PDF.");
    }

    return jsonResponse({
      extracted: {
        headline: typeof extracted.headline === "string" ? extracted.headline.slice(0, 200) : "",
        project: typeof extracted.project === "string" ? extracted.project.slice(0, 200) : "",
        date: quotationDate,
        customerName: typeof extracted.customerName === "string" ? extracted.customerName.slice(0, 200) : "",
        customerAddress: typeof extracted.customerAddress === "string" ? extracted.customerAddress.slice(0, 500) : "",
        transport: numberOrNull(extracted.transport) ?? 0,
        notes: typeof extracted.notes === "string" ? extracted.notes.slice(0, 2000) : "",
        items,
      },
      warnings: warnings.slice(0, 40),
      sourceName: file.name.slice(0, 200),
    });
  } catch (error) {
    console.error("quotation-extract error", error);
    const message = error instanceof Error ? error.message : "AI extraction failed.";
    return jsonResponse({ error: `Could not extract this file: ${message}` }, 502);
  }
});
