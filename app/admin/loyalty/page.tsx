"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import "../admin.css";

export default function LoyaltySettingsPage() {
  const router=useRouter();
  const [ready,setReady]=useState(false);
  const [en,setEn]=useState("Free restaurant reward");
  const [ar,setAr]=useState("مكافأة مجانية من المطعم");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [error,setError]=useState("");

  useEffect(()=>{
    let active=true;
    async function init(){
      if(!supabase){router.replace("/admin/login");return;}
      const {data:{session}}=await supabase.auth.getSession();
      if(!session){router.replace("/admin/login");return;}
      const {data, error:roleError}=await supabase.rpc("is_restaurant_admin");
      if(roleError||data!==true){await supabase.auth.signOut();router.replace("/admin/login");return;}
      if(active)setReady(true);
    }
    void init();
    return()=>{active=false;};
  },[router]);

  async function save(event:FormEvent){
    event.preventDefault();if(!supabase)return;
    setBusy(true);setMessage("");setError("");
    const {error:saveError}=await supabase.rpc("admin_update_loyalty_reward",{p_title_en:en,p_title_ar:ar});
    setBusy(false);
    if(saveError){setError(saveError.message);return;}
    setMessage("Reward details saved.");
  }

  if(!ready)return <main className="admin-shell"><p className="admin-muted">Checking administrator access…</p></main>;
  return <main className="admin-dashboard"><header className="admin-topbar"><a className="admin-logo" href="/">A<span>.</span></a><div><b>ASIL AL TAWOOK</b><small>Loyalty programme · برنامج الولاء</small></div><a className="admin-outline admin-link-button" href="/admin">Dashboard</a></header>
    <section className="admin-welcome"><div><p className="admin-kicker">CUSTOMER RETENTION</p><h1>Loyalty programme</h1><p>Customers earn 3 stamps on their first completed order, then 1 stamp per completed order.</p></div></section>
    <section className="loyalty-admin-panel"><div className="admin-section-heading"><div><p className="admin-kicker">12-STAMP CARD</p><h2>Configure the reward</h2></div></div><p>When a customer reaches 12 stamps, this reward is marked available on their card.</p>
      <form className="admin-form" onSubmit={save}><label>Reward name (English)<input value={en} onChange={e=>setEn(e.target.value)} required minLength={2}/></label><label>اسم المكافأة (العربية)<input dir="rtl" value={ar} onChange={e=>setAr(e.target.value)} required minLength={2}/></label><button className="admin-primary" disabled={busy}>{busy?"Saving…":"Save reward"}</button></form>
      {message&&<p className="admin-success">{message}</p>}{error&&<p className="admin-error">{error}</p>}
    </section>
  </main>;
}
