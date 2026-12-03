# SK Quotation Studio

A quotation creator for landscaping work. Anyone with the website link can register and sign in; every account is isolated to its own quotation history.

## Features

- Email/password registration, login, email confirmation, and sign-out.
- Create quotations manually or extract details from handwritten images/PDFs using Gemini.
- Mandatory AI review with confidence warnings, original-source preview, amount-mismatch checks, and explicit approval before PDF generation.
- Editable customer/project headline, customer details, plant rows, rates, quantities, notes, company information, and transportation charges.
- Live preview based on the supplied SK Instant Landscape Gardening quotation format.
- A4 PDF download with company header, project/date row, plant table, subtotal, transportation, total, amount in words, notes, and signature lines.
- “Download only” does not save a quotation. “Save & download” retains the latest 10 quotations per account.
- Manually delete saved quotations.
- Database row-level security and server-side save validation protect user data.
- Handwritten files are processed in memory and are not stored in Supabase Storage or the quotation table.
- AI extraction is limited to 15 attempts per account per UTC day.

## Architecture

- Next.js App Router and React, exported as a static site.
- GitHub Pages serves the public frontend.
- Supabase Auth handles registration and sessions.
- Supabase Postgres stores only explicitly saved quotations, protected by RLS.
- A Supabase Edge Function validates the signed-in user and uploaded file, checks the daily quota, and calls Gemini.
- The Gemini API key is stored as a Supabase Function secret and is never exposed in browser code.

GitHub Pages cannot run Next.js server routes or middleware. This project therefore uses a static export, browser-side Supabase auth/database calls, and a Supabase Edge Function for AI extraction.

## Local development

1. Install Node.js 22 or newer.
2. Create a Supabase project.
3. Run the SQL migrations in `supabase/migrations/` in filename order in Supabase SQL Editor.
4. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (recommended), or `NEXT_PUBLIC_SUPABASE_ANON_KEY` for older projects.
5. Run:

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Deploy the AI extraction function

Install and authenticate the Supabase CLI, link the Supabase project, set the Gemini key, and deploy the function:

```bash
supabase login
supabase link --project-ref YOUR_SUPABASE_PROJECT_REF
supabase secrets set GEMINI_API_KEY=YOUR_GEMINI_API_KEY
supabase secrets set GEMINI_MODEL=gemini-3.8-flash
supabase functions deploy extract
```

The function uses `verify_jwt = false` because this project uses a modern `sb_publishable_...` API key. The gateway's built-in JWT verification is not compatible with that key format. The handler itself requires an `Authorization: Bearer <user access token>` header and calls `auth.getUser()` before processing the file; requests without a valid signed-in user are rejected. Do not remove this handler-level authentication. The client sends the publishable key in `apikey` and the signed-in user's access token in `Authorization`. See [Supabase API key migration](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys), [Authorization headers](https://supabase.com/docs/guides/functions/auth-headers), and [Edge Function security](https://supabase.com/docs/guides/functions/auth).

The function accepts JPG, PNG, WEBP, and PDF files up to 12 MB. It verifies the file signature, enforces the daily account quota, and keeps the input in memory only. Gemini 3.8 Flash supports image and PDF inputs; model availability and pricing remain subject to Google's current API terms.

## Deploy the frontend on GitHub Pages

1. In the GitHub repository, open **Settings → Pages** and set **Build and deployment → Source** to **GitHub Actions**.
2. Open **Settings → Secrets and variables → Actions** and create:
   - `NEXT_PUBLIC_SUPABASE_URL`: your Supabase Project URL.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: your Supabase publishable key (recommended), or alternatively `NEXT_PUBLIC_SUPABASE_ANON_KEY` for an older project.
3. In Supabase **Authentication → URL Configuration**:
   - Set **Site URL** to `https://danishshirsangi.github.io/quotation_generator/`.
   - Add `https://danishshirsangi.github.io/quotation_generator/auth/callback/` under **Redirect URLs**.
   - For local development, also add `http://localhost:3000/auth/callback/`.
4. Push to `mybranch`. The workflow runs type-checking, builds the static export, and deploys the `out/` folder.
5. Once the workflow succeeds, visit:

```
https://danishshirsangi.github.io/quotation_generator/
```

The workflow sets `GITHUB_PAGES=true` and `NEXT_PUBLIC_BASE_PATH=/quotation_generator`.

## Data retention and privacy

- Only saved quotations are stored.
- A database function serializes saves per user and deletes older entries after the tenth newest.
- “Download only” creates a PDF in the browser but does not write any quotation data to the database.
- Source documents are sent directly to the Edge Function and processed in memory; they are not saved as files.
- Gemini receives the source document for extraction. Review Google's data-handling and pricing terms before sending sensitive customer documents.

## Free-tier notes

GitHub Pages and Supabase have free tiers subject to their provider limits and policies. Gemini API requests may require an enabled API project and can be subject to model, region, and account-specific quotas or billing. The 15-request daily allowance is an application-level limit, not a promise of unlimited free AI usage.

## Security

- Never place Gemini API keys or Supabase service-role keys in GitHub Actions frontend secrets or `.env.local`.
- The Supabase publishable/anon key is public by design; RLS is the data-protection boundary.
- The save RPC is the only permitted insert route for quotations; it validates row approval, amount reconciliation, totals, and the 10-record retention limit.
- Keep the extractor's handler-level user verification (`auth.getUser()`) in place. The gateway's `verify_jwt` is disabled solely for compatibility with the modern publishable-key header format.


## Rebuild after changing GitHub secrets

The GitHub Pages site is a static export. `NEXT_PUBLIC_*` values are embedded into the browser bundle at build time. After adding or changing `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, or the legacy anon-key secret, trigger the **Deploy quotation studio to GitHub Pages** workflow again from **Actions → Deploy quotation studio to GitHub Pages → Run workflow**, selecting `mybranch`. The previous static deployment will not pick up newly added secrets by itself.


## Fix email confirmation links for the static GitHub Pages app

The app supports Supabase PKCE confirmation through a `token_hash` callback. Because GitHub Pages is a static browser-only deployment, a confirmation link that requires the original browser's PKCE verifier can fail when opened from another browser or an email-client webview.

In **Supabase Dashboard → Authentication → Email Templates → Confirm signup**, keep the existing email copy but replace the `{{ .ConfirmationURL }}` link with this link:

```html
<p>
  <a href="{{ .RedirectTo }}?token_hash={{ .TokenHash }}&amp;type=email">
    Confirm email address
  </a>
</p>
```

The app passes its full GitHub Pages callback URL as `emailRedirectTo`, so `{{ .RedirectTo }}` points directly to `https://danishshirsangi.github.io/quotation_generator/auth/callback/`. The callback verifies the hash with `supabase.auth.verifyOtp()`, without needing the PKCE verifier from the browser that initiated registration. Keep that callback URL in the Supabase Auth redirect allow list.

After saving the template, return to the app's **Sign in** tab, enter the pending account's email, and select **Resend confirmation email**. Use the newest message; older confirmation links may still use the previous template.

References: [Supabase email template variables](https://supabase.com/docs/guides/auth/auth-email-templates), [PKCE signup flow](https://supabase.com/docs/guides/auth/passwords), and [resending signup confirmation](https://supabase.com/docs/reference/javascript/auth-resend).
