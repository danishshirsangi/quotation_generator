"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Leaf } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const tokenHash = params.get("token_hash");
    const type = params.get("type");

    async function completeAuth() {
      // Token-hash links work even when the confirmation link opens in another browser
      // or email-client webview, where the original PKCE verifier is not available.
      if (tokenHash && type) {
        const { error: verifyError } = await supabase.auth.verifyOtp({
          token_hash: tokenHash,
          type: type as "signup" | "email" | "recovery" | "invite" | "magiclink" | "email_change",
        });
        if (verifyError) throw verifyError;
      } else if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) throw exchangeError;
      } else {
        throw new Error("The confirmation link is invalid or has expired.");
      }
      if (active) router.replace("/dashboard/");
    }

    void completeAuth().catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : "Could not confirm your account.");
    });

    return () => { active = false; };
  }, [router]);

  return <main className="auth-shell"><section className="auth-card" style={{ textAlign: "center" }}>
    <div className="brand-mark" style={{ margin: "0 auto 18px" }}><Leaf size={22} /></div>
    <h1>Confirming your account</h1>
    {error
      ? <><p className="form-error">{error}</p><button className="primary-button" style={{ marginTop: 16 }} onClick={() => router.replace("/login/")}>Back to sign in</button></>
      : <><p className="muted auth-intro">Please wait while we complete sign-in…</p><LoaderCircle className="spin" size={20} /></>}
  </section></main>;
}
