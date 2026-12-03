"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Leaf, LoaderCircle } from "lucide-react";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/dashboard/");
  }, [router]);

  return <main className="auth-shell"><section className="auth-card" style={{textAlign:"center"}}>
    <div className="brand-mark" style={{margin:"0 auto 18px"}}><Leaf size={22}/></div>
    <h1>SK Quotation Studio</h1>
    <p className="muted auth-intro">Opening your workspace…</p>
    <LoaderCircle className="spin" size={20}/>
  </section></main>;
}
