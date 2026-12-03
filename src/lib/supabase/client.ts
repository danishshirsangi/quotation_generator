import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    throw new Error("Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or the legacy anon key).");
  }

  // This application is a static, browser-only export hosted on GitHub Pages.
  // Implicit flow allows an email confirmation link to complete in a mail
  // app/webview even when the original tab's PKCE verifier is unavailable.
  // The callback page explicitly processes the returned URL tokens.
  return createBrowserClient(url, key, {
    auth: {
      flowType: "implicit",
      detectSessionInUrl: false,
    },
  });
}
