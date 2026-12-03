# SK Quotation Studio

A personal-use, multi-user quotation creator for landscaping quotations. Supports manual entry and AI-assisted extraction from handwritten notes, with mandatory human verification before PDF generation.

## Product requirements

- Public registration and login; application pages require authentication.
- Every user can access only their own quotations and customer data.
- Two creation paths: manual quotation builder, or upload handwritten image/PDF and extract details using a vision model.
- AI extraction must be reviewed and approved before PDF generation.
- Flag uncertain handwriting, missing values, and arithmetic mismatches. Never silently overwrite a handwritten amount with a calculated amount.
- Optional customer/project headline.
- Standard PDF template based on the supplied SK Instant Landscape Gardening quotation: company header/contact details, quotation heading, project/date row, item table, totals, note, and signature blocks.
- Default retention: latest 10 quotations per user; manual delete available.
- Handwritten source documents are temporary and should be deleted after review/extraction, with scheduled cleanup for abandoned uploads.

## Suggested stack

- Next.js App Router, TypeScript, Tailwind CSS
- Supabase Auth and Postgres with row-level security
- Private temporary object storage for uploads
- Configurable server-side vision-model adapter
- Server-side HTML-to-PDF rendering

## Security requirements

- Never expose service-role or AI API keys in browser code.
- Enable RLS on every user-owned table and scope reads/writes to the authenticated user.
- Validate requests server-side; restrict upload type and size.
- Keep uploads private and use short-lived signed URLs.
- Delete temporary uploads after review and clean up abandoned uploads on a schedule.
- Enforce the 10-record retention limit per user transactionally.
- Generate PDFs only from user-approved values.

## Calculation rules

Use decimal-safe arithmetic. Calculate expected line amounts from quantity and rate, but if an extracted handwritten amount differs, flag it and ask the user whether to accept the calculation, retain the handwritten amount, or enter a custom amount. Missing fields remain unresolved until the user confirms them. Calculate subtotal, additional charges, total, and amount-in-words from approved values.

## Setup status

The repository is being initialized in stages. Create a Supabase project, configure Auth, apply database migrations (to be added), copy `.env.example` to `.env.local`, install dependencies, and run the app locally. Set the deployed domain in Supabase Auth redirect URLs before public launch.
