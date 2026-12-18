"use client";

import { FormEvent, useState } from "react";
import { supabase } from "@/lib/supabase";
import "./loyalty.css";

type Card = { stamps:number; completed_orders:number; rewards_available:number; reward_title_en:string; reward_title_ar:string };

export default function LoyaltyPage() {
  const [phone,setPhone] = useState("");
  const [locale,setLocale] = useState<"en"|"ar">("en");
  const [card,setCard] = useState<Card|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const ar = locale === "ar";
  const copy = ar
    ? { title:"بطاقة الولاء", subtitle:"اجمع ١٢ ختمًا واحصل على مكافأتك.", phone:"رقم الجوال", view:"عرض بطاقتي", stamps:"الأختام", orders:"الطلبات المكتملة", reward:"المكافآت المتاحة", noReward:"واصل الطلب لجمع الأختام", note:"تُضاف الأختام بعد إكمال الطلب فقط.", error:"تعذر العثور على البطاقة. تحقق من رقم الجوال وحاول مرة أخرى.", home:"العودة للقائمة" }
    : { title:"Your loyalty card", subtitle:"Collect 12 stamps and unlock your reward.", phone:"Mobile number", view:"View my card", stamps:"Stamps", orders:"Completed orders", reward:"Rewards available", noReward:"Keep ordering to collect stamps", note:"Stamps are added only after an order is completed.", error:"Could not load your card. Check the mobile number and try again.", home:"Back to menu" };

  async function lookup(event:FormEvent) {
    event.preventDefault();
    if (!supabase || phone.replace(/\D/g,"").length < 9) { setError(copy.error); return; }
    setBusy(true); setError(""); setCard(null);
    const { data,error:rpcError } = await supabase.rpc("get_loyalty_card",{p_phone:phone});
    setBusy(false);
    if (rpcError || !data) { setError(copy.error); return; }
    setCard(data as Card);
  }

  return <main className="loyalty-page" dir={ar?"rtl":"ltr"}>
    <header className="loyalty-header"><a href="/" className="loyalty-brand">A. <span>ASIL AL TAWOOK</span></a><button onClick={()=>setLocale(ar?"en":"ar")}>{ar?"English":"العربية"}</button></header>
    <section className="loyalty-main">
      <p className="loyalty-kicker">ASIL AL TAWOOK · MEMBERS CLUB</p>
      <h1>{copy.title}</h1><p className="loyalty-subtitle">{copy.subtitle}</p>
      <form className="loyalty-lookup" onSubmit={lookup}><label>{copy.phone}<input value={phone} onChange={e=>setPhone(e.target.value)} inputMode="tel" placeholder="05XXXXXXXX" required/></label><button disabled={busy}>{busy?"…":copy.view}</button></form>
      {error && <p className="loyalty-error">{error}</p>}
      {card && <section className="loyalty-card">
        <div className="loyalty-card-head"><span>A.</span><div><b>ASIL AL TAWOOK</b><small>LOYALTY CLUB · نادي الولاء</small></div></div>
        <h2>{copy.title}</h2>
        <div className="loyalty-stamps">{Array.from({length:12},(_,i)=><div className={i<card.stamps?"filled":""} key={i}><span>{i<card.stamps?"✓":String(i+1).padStart(2,"0")}</span></div>)}</div>
        <div className="loyalty-progress"><b>{card.stamps}/12</b><span>{copy.stamps}</span></div>
        <div className="loyalty-card-stats"><div><b>{card.completed_orders}</b><small>{copy.orders}</small></div><div><b>{card.rewards_available}</b><small>{copy.reward}</small></div></div>
        {card.rewards_available>0 ? <div className="loyalty-reward"><b>{ar?card.reward_title_ar:card.reward_title_en}</b><small>{ar?"مكافأتك جاهزة — يرجى إظهار البطاقة للموظف.":"Your reward is ready — show this card to our staff."}</small></div> : <p className="loyalty-note">{copy.noReward}</p>}
      </section>}
      <p className="loyalty-footnote">{copy.note}</p><a className="loyalty-home" href="/menu">{copy.home}</a>
    </section>
  </main>;
}
