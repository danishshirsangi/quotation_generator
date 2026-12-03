"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Leaf, LoaderCircle, LockKeyhole, Mail } from "lucide-react";

function authCallbackUrl() {
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return `${window.location.origin}${basePath}/auth/callback/`;
}

export default function LoginPage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);
  const [mode, setMode] = useState<"login" | "register">("login");

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    // Do not show the login form to users who already have a valid session.
    supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      if (!error && data.user) {
        router.replace("/dashboard/");
      } else {
        setCheckingSession(false);
      }
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active && session?.user) {
        router.replace("/dashboard/");
      }
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [router]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setMessage(""); setError("");
    try {
      const supabase = createClient();
      if (mode === "login") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        router.replace("/dashboard/"); router.refresh();
      } else {
        const { data, error: authError } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: authCallbackUrl() },
        });
        if (authError) throw authError;
        if (data.session) {
          // Email confirmation is disabled in Supabase: the account is ready.
          // End this temporary signup session and ask the user to sign in.
          await supabase.auth.signOut({ scope: "local" });
          setMode("login");
          setPassword("");
          setMessage("Your account is ready. Please sign in with your new credentials.");
        } else {
          setMode("login");
          setPassword("");
          setMessage("Account created. Check your email to confirm your address, then return here and sign in.");
        }
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  }

  async function resendConfirmation() {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      setError("Enter your email address above first.");
      setMessage("");
      return;
    }

    setResending(true);
    setError("");
    setMessage("");
    try {
      const supabase = createClient();
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: normalizedEmail,
        options: { emailRedirectTo: authCallbackUrl() },
      });
      if (resendError) throw resendError;
      setMessage("A new confirmation email has been requested. Check your inbox and spam folder.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not resend the confirmation email.");
    } finally {
      setResending(false);
    }
  }

  if (checkingSession) {
    return <main className="auth-shell"><section className="auth-card" style={{ textAlign: "center" }}>
      <div className="brand-mark" style={{ margin: "0 auto 18px" }}><Leaf size={22} /></div>
      <h1>Checking your session</h1>
      <p className="muted auth-intro">Please wait while we securely check your sign-in…</p>
      <LoaderCircle className="spin" size={20} />
    </section></main>;
  }

  return <main className="auth-shell"><section className="auth-card">
    <div className="brand-mark"><Leaf size={22}/></div>
    <p className="eyebrow">SK INSTANT LANDSCAPE GARDENING</p>
    <h1>{mode === "login" ? "Welcome back" : "Create your account"}</h1>
    <p className="muted auth-intro">Create professional landscaping quotations in minutes.</p>
    <div className="auth-switch">
      <button type="button" className={mode === "login" ? "active" : ""} onClick={() => {setMode("login");setError("");setMessage("");}}>Sign in</button>
      <button type="button" className={mode === "register" ? "active" : ""} onClick={() => {setMode("register");setError("");setMessage("");}}>Register</button>
    </div>
    <form onSubmit={submit} className="auth-form">
      <label>Email address</label><div className="input-icon"><Mail size={17}/><input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/></div>
      <label>Password</label><div className="input-icon"><LockKeyhole size={17}/><input type="password" required minLength={6} autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="At least 6 characters"/></div>
      {error && <p className="form-error">{error}</p>}{message && <p className="form-success">{message}</p>}
      <button className="primary-button auth-submit" disabled={busy || resending}>{busy ? <LoaderCircle className="spin" size={18}/> : null}{busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}</button>
      {mode === "login" && <button
        type="button"
        className="secondary-button"
        style={{ width: "100%", marginTop: 8 }}
        onClick={resendConfirmation}
        disabled={busy || resending}
      >
        {resending ? <LoaderCircle className="spin" size={16}/> : null}
        {resending ? "Sending confirmation..." : "Resend confirmation email"}
      </button>}
    </form>
    <p className="auth-footnote">Your quotations and customer information are private to your account.</p>
  </section></main>;
}
