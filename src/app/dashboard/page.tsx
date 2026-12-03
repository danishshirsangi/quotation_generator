"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Leaf } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import QuotationStudio from "./quotation-studio";

export default function DashboardPage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    let active = true;

    supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      if (error || !data.user) {
        router.replace("/login/");
      } else {
        setEmail(data.user.email ?? "");
        setChecking(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session?.user) router.replace("/login/");
      else {
        setEmail(session.user.email ?? "");
        setChecking(false);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [router]);

  if (checking || email === null) {
    return <main className="auth-shell"><section className="auth-card" style={{ textAlign: "center" }}>
      <div className="brand-mark" style={{ margin: "0 auto 18px" }}><Leaf size={22} /></div>
      <h1>Loading workspace</h1><p className="muted auth-intro">Checking your secure sign-in…</p>
      <LoaderCircle className="spin" size={20} />
    </section></main>;
  }

  return <QuotationStudio userEmail={email} />;
}
