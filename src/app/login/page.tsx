"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Leaf, LoaderCircle, LockKeyhole, Mail } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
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
          email, password, options: { emailRedirectTo: window.location.origin + (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/auth/callback/" },
        });
        if (authError) throw authError;
        if (data.session) { router.replace("/dashboard/"); router.refresh(); }
        else setMessage("Account created. Check your email to confirm your address, then sign in.");
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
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
      <button className="primary-button auth-submit" disabled={busy}>{busy ? <LoaderCircle className="spin" size={18}/> : null}{busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}</button>
    </form>
    <p className="auth-footnote">Your quotations and customer information are private to your account.</p>
  </section></main>;
}
