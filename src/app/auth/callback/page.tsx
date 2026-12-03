"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Leaf, LoaderCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    let active = true;
    // Capture the redirect values before creating the client. Session URL
    // detection is disabled centrally so this callback owns the token exchange.
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const code = params.get("code");
    const tokenHash = params.get("token_hash");
    const type = params.get("type");
    const accessToken = hash.get("access_token");
    const refreshToken = hash.get("refresh_token");
    const providerError = params.get("error_description") || hash.get("error_description");

    async function completeAuth() {
      if (providerError) throw new Error(providerError);

      const supabase = createClient();
      let userProvider = "email";
      let emailConfirmation = false;

      if (tokenHash && type) {
        const { data, error: verifyError } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: type as "signup" | "email" | "recovery" | "invite" | "magiclink" | "email_change",
        });
        if (verifyError) throw verifyError;
        userProvider = String(data.user?.app_metadata?.provider ?? "email");
        // Hosted Supabase confirmation links commonly use type=email.
        // Treat both supported signup verification labels as "confirm, then sign in".
        emailConfirmation = type === "signup" || type === "email";
      } else if (code) {
        const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
        userProvider = String(data.user?.app_metadata?.provider ?? "email");
        // Email/password confirmation callbacks use the email provider.
        // OAuth callbacks keep the new provider session and go to the dashboard.
        emailConfirmation = userProvider === "email";
      } else if (accessToken && refreshToken) {
        const { data, error: sessionError } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
        if (sessionError) throw sessionError;
        userProvider = String(data.user?.app_metadata?.provider ?? "email");
        emailConfirmation = hash.get("type") === "signup" || userProvider === "email";
      } else {
        throw new Error("This confirmation link is invalid or has expired. Request a new email and try again.");
      }

      // Remove one-time tokens/codes from the address bar after processing.
      window.history.replaceState({}, document.title, window.location.pathname);

      if (emailConfirmation) {
        // Verification is complete; ask the user to sign in from the app.
        // Local scope avoids signing out sessions on their other devices.
        const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
        if (signOutError) throw signOutError;
        if (active) setConfirmed(true);
      } else if (active) {
        router.replace("/dashboard/");
        router.refresh();
      }
    }

    void completeAuth().catch((reason: unknown) => {
      if (active) {
        window.history.replaceState({}, document.title, window.location.pathname);
        setError(reason instanceof Error ? reason.message : "Could not complete authentication.");
      }
    });

    return () => { active = false; };
  }, [router]);

  return (
    <main className="auth-shell">
      <section className="auth-card auth-result-card">
        <div className="brand-mark" style={{ margin: "0 auto 18px" }}><Leaf size={22} /></div>
        {confirmed ? (
          <>
            <div className="auth-result-icon success"><CheckCircle2 size={25} /></div>
            <p className="eyebrow">EMAIL VERIFIED</p>
            <h1>Email confirmed</h1>
            <p className="muted auth-intro">Your email address has been verified successfully. Please sign in with your email and password to continue.</p>
            <button className="primary-button auth-submit" onClick={() => router.replace("/login/")}>Go to sign in</button>
          </>
        ) : error ? (
          <>
            <p className="eyebrow">SIGN-IN CHECK</p>
            <h1>We couldn't complete this link</h1>
            <p className="form-error">{error}</p>
            <p className="muted auth-intro">Return to the app and sign in, or request a fresh confirmation email.</p>
            <button className="primary-button auth-submit" onClick={() => router.replace("/login/")}>Back to sign in</button>
          </>
        ) : (
          <>
            <h1>Completing confirmation</h1>
            <p className="muted auth-intro">Please wait while we verify your account…</p>
            <LoaderCircle className="spin" size={20} />
          </>
        )}
      </section>
    </main>
  );
}
