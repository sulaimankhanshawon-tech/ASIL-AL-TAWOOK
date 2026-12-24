"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, RefreshCw, Send, Users, Megaphone } from "lucide-react";
import { supabase } from "@/lib/supabase";
import "../admin.css";

type Customer = { phone_digits:string; phone_display:string; customer_name:string|null; whatsapp_marketing_opt_in:boolean };
type Offer = { id:string; title_en:string; title_ar:string; discount_label:string; discount_percent:number; discount_scope:string; is_published:boolean; starts_at:string; ends_at:string|null };
type Campaign = { id:string; name:string; message_en:string; message_ar:string; status:string; recipient_count:number; created_at:string; offer_id:string|null };
type Recipient = { id:string; phone_digits:string; phone_display:string; customer_name:string|null; status:string };
function waNumber(value:string) { let d=String(value||"").replace(/\D/g,""); if(d.startsWith("00")) d=d.slice(2); if(d.startsWith("0")&&d.length===10)d="966"+d.slice(1); else if(d.startsWith("5")&&d.length===9)d="966"+d; return d; }

export default function WhatsAppCampaignCentre() {
 const router=useRouter();
 const [rtl,setRtl]=useState(false), [customers,setCustomers]=useState<Customer[]>([]), [offers,setOffers]=useState<Offer[]>([]), [campaigns,setCampaigns]=useState<Campaign[]>([]);
 const [selected,setSelected]=useState<string[]>([]), [name,setName]=useState(""), [en,setEn]=useState(""), [ar,setAr]=useState(""), [offerId,setOfferId]=useState("");
 const [loading,setLoading]=useState(true), [busy,setBusy]=useState(false), [error,setError]=useState(""), [notice,setNotice]=useState("");
 const [activeCampaign,setActiveCampaign]=useState<string|null>(null), [recipients,setRecipients]=useState<Recipient[]>([]);
 useEffect(()=>{setRtl(window.localStorage.getItem("asil-admin-language")==="ar");},[]);
 const toggleLanguage=()=>setRtl(v=>{const n=!v;window.localStorage.setItem("asil-admin-language",n?"ar":"en");return n;});
 const load=useCallback(async()=>{
  if(!supabase){setError("Supabase environment variables are missing.");setLoading(false);return;}
  setLoading(true);
  const [c,o,h]=await Promise.all([
   supabase.from("customer_marketing_contacts").select("phone_digits,phone_display,customer_name,whatsapp_marketing_opt_in").eq("whatsapp_marketing_opt_in",true).order("customer_name"),
   supabase.from("restaurant_marketing_offers").select("id,title_en,title_ar,discount_label,discount_percent,discount_scope,is_published,starts_at,ends_at").eq("is_published",true).order("created_at",{ascending:false}),
   supabase.from("whatsapp_marketing_campaigns").select("*").order("created_at",{ascending:false}).limit(50)
  ]);
  const failure=c.error||o.error||h.error;
  if(failure)setError(failure.message); else {setCustomers((c.data||[]) as Customer[]);setOffers((o.data||[]) as Offer[]);setCampaigns((h.data||[]) as Campaign[]);setSelected((c.data||[]).map(x=>x.phone_digits));setError("");}
  setLoading(false);
 },[]);
 useEffect(()=>{
  let alive=true;
  async function init(){if(!supabase){setLoading(false);return;} const {data:{session}}=await supabase.auth.getSession();if(!session){router.replace("/admin/login");return;}const {data:admin,error:e}=await supabase.rpc("is_restaurant_admin");if(e||admin!==true){await supabase.auth.signOut();router.replace("/admin/login");return;}if(alive)await load();}
  void init();const {data:listener}=supabase?.auth.onAuthStateChange((_e,s)=>{if(!s)router.replace("/admin/login");})||{data:{subscription:{unsubscribe:()=>{}}}};
  return()=>{alive=false;listener.subscription.unsubscribe();};
 },[router,load]);
 const activeOffers=useMemo(()=>offers.filter(o=>new Date(o.starts_at)<=new Date()&&(!o.ends_at||new Date(o.ends_at)>=new Date())),[offers]);
 const chosen=useMemo(()=>customers.filter(c=>selected.includes(c.phone_digits)),[customers,selected]);
 const renderMessage=(message:string,language:"en"|"ar")=>{const offer=offers.find(o=>o.id===offerId);return message.replace(/\{offer\}/g,language==="ar"?(offer?.title_ar||""):(offer?.title_en||"")).replace(/\{discount\}/g,offer?.discount_label||((offer?.discount_percent||0)+"%"));};
 const preview=(message:string)=>renderMessage(message,rtl?"ar":"en");
 async function saveCampaign(e:FormEvent){e.preventDefault();if(!supabase)return;if(!name.trim()||!en.trim()||!ar.trim()){setError("Enter campaign name and both English and Arabic messages.");return;}if(!chosen.length){setError("Select at least one opted-in customer.");return;}
  setBusy(true);setError("");setNotice("");
  const {data:{user}}=await supabase.auth.getUser();
  const {data:campaign,error:insertError}=await supabase.from("whatsapp_marketing_campaigns").insert({name:name.trim(),message_en:renderMessage(en.trim(),"en"),message_ar:renderMessage(ar.trim(),"ar"),offer_id:offerId||null,status:"ready",recipient_count:chosen.length,created_by:user?.id||null}).select("*").single();
  if(insertError||!campaign){setBusy(false);setError(insertError?.message||"Could not save campaign.");return;}
  const rows=chosen.map(c=>({campaign_id:campaign.id,phone_digits:c.phone_digits,phone_display:c.phone_display,customer_name:c.customer_name,status:"queued"}));
  const {error:recipientError}=await supabase.from("whatsapp_marketing_campaign_recipients").insert(rows);
  if(recipientError){await supabase.from("whatsapp_marketing_campaigns").delete().eq("id",campaign.id);setBusy(false);setError(recipientError.message);return;}
  setBusy(false);setNotice("Campaign saved. No WhatsApp messages have been sent.");setActiveCampaign(campaign.id);setName("");setEn("");setAr("");await load();await loadRecipients(campaign.id);
 }
 async function loadRecipients(id:string){if(!supabase)return;const {data:campaign}=await supabase.from("whatsapp_marketing_campaigns").select("*").eq("id",id).maybeSingle();if(campaign){setName(campaign.name);setEn(campaign.message_en);setAr(campaign.message_ar);setOfferId(campaign.offer_id||"");}const {data,error:e}=await supabase.from("whatsapp_marketing_campaign_recipients").select("*").eq("campaign_id",id).order("created_at");if(e)setError(e.message);else setRecipients((data||[]) as Recipient[]);setActiveCampaign(id);}
 async function openChat(r:Recipient){if(!supabase)return;const {data:consent,error:consentError}=await supabase.from("customer_marketing_contacts").select("whatsapp_marketing_opt_in").eq("phone_digits",r.phone_digits).maybeSingle();if(consentError){setError(consentError.message);return;}if(!consent?.whatsapp_marketing_opt_in){await supabase.from("whatsapp_marketing_campaign_recipients").update({status:"excluded"}).eq("id",r.id);setNotice("This customer has withdrawn WhatsApp marketing consent and was excluded.");await loadRecipients(activeCampaign||"");return;}const msg=rtl?ar:en;const rendered=msg;const url="https://wa.me/"+waNumber(r.phone_digits)+"?text="+encodeURIComponent(rendered);window.open(url,"_blank","noopener,noreferrer");await supabase.from("whatsapp_marketing_campaign_recipients").update({status:"opened",opened_at:new Date().toISOString()}).eq("id",r.id);await loadRecipients(activeCampaign||"");}
 async function updateStatus(r:Recipient,status:"sent"|"failed"){if(!supabase)return;const {error:e}=await supabase.from("whatsapp_marketing_campaign_recipients").update({status,sent_at:status==="sent"?new Date().toISOString():null}).eq("id",r.id);if(e)setError(e.message);else await loadRecipients(activeCampaign||"");}
 return <main className="admin-dashboard campaign-page" dir={rtl?"rtl":"ltr"}>
  <header className="admin-topbar"><a className="admin-logo" href="/">A<span>.</span></a><div><b>ASIL AL TAWOOK</b><small>WhatsApp Campaign Centre · مركز حملات واتساب</small></div><button className="admin-outline admin-link-button" onClick={toggleLanguage}>{rtl?"English":"العربية"}</button><a className="admin-outline admin-link-button" href="/admin">Dashboard</a></header>
  <section className="admin-welcome"><div><p className="admin-kicker">CUSTOMER MARKETING</p><h1>{rtl?"مركز حملات واتساب":"WhatsApp Campaign Centre"}</h1><p>{rtl?"أنشئ رسائل ترويجية للعملاء الذين وافقوا صراحةً على التسويق عبر واتساب.":"Prepare promotional messages only for customers with recorded WhatsApp marketing consent."}</p></div><button className="admin-outline" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> {rtl?"تحديث":"Refresh"}</button></section>
  <section className="admin-stats campaign-stats"><article><span>{rtl?"العملاء الموافقون":"Consented customers"}</span><b>{customers.length}</b><small>{rtl?"موافقون حاليًا فقط":"Currently opted in only"}</small></article><article><span>{rtl?"المحددون":"Selected recipients"}</span><b>{chosen.length}</b><small>{rtl?"قائمة الحملة":"Campaign audience"}</small></article><article><span>{rtl?"الحملات المحفوظة":"Saved campaigns"}</span><b>{campaigns.length}</b><small>{rtl?"آخر ٥٠ حملة":"Latest 50"}</small></article></section>
  {error&&<p className="campaign-alert">{error}</p>}{notice&&<p className="campaign-notice">{notice}</p>}
  <section className="campaign-layout">
   <form className="campaign-panel campaign-compose" onSubmit={saveCampaign}>
    <p className="admin-kicker">{rtl?"إنشاء حملة":"NEW CAMPAIGN"}</p><h2>{rtl?"إنشاء رسالة ترويجية":"Compose a campaign"}</h2>
    <label>{rtl?"اسم الحملة":"Campaign name"}<input value={name} onChange={e=>setName(e.target.value)} required placeholder="Weekend special"/></label>
    <label>{rtl?"العرض المرتبط (اختياري)":"Attach active offer (optional)"}<select value={offerId} onChange={e=>setOfferId(e.target.value)}><option value="">No offer attached</option>{activeOffers.map(o=><option key={o.id} value={o.id}>{o.title_en} · {o.discount_label||o.discount_percent+"%"}</option>)}</select></label>
    <label>English message<textarea rows={5} value={en} onChange={e=>setEn(e.target.value)} placeholder="Hello! We have a special offer for you: {offer} {discount}"/></label>
    <label>الرسالة العربية<textarea rows={5} value={ar} onChange={e=>setAr(e.target.value)} placeholder="مرحباً! لدينا عرض خاص لكم."/></label>
    <small>Use { "{offer}" } and { "{discount}" } in the English message to insert the attached offer details. Preview before opening WhatsApp.</small>
    <div className="campaign-preview"><b>{rtl?"معاينة الرسالة":"Message preview"}</b><p>{preview(rtl?ar:en)||"Your message preview will appear here."}</p></div>
    <button className="admin-primary" disabled={busy||loading||chosen.length===0}><Send size={15}/> {busy?"Saving…":rtl?"حفظ الحملة":"Save campaign"}</button>
    <small>Saving creates a recipient list only. WhatsApp opens one chat at a time; you must review and press Send in WhatsApp.</small>
   </form>
   <section className="campaign-panel">
    <div className="campaign-heading"><div><p className="admin-kicker">CONSENTED AUDIENCE</p><h2>{rtl?"اختيار العملاء":"Choose recipients"}</h2></div><button className="admin-outline" onClick={()=>setSelected(chosen.length===customers.length?[]:customers.map(c=>c.phone_digits))}>{chosen.length===customers.length?"Clear all":"Select all opted in"}</button></div>
    <input className="admin-search" placeholder="Search opted-in customers…" onChange={e=>{const v=e.target.value.toLowerCase();setSelected(current=>{const valid=customers.filter(c=>(c.customer_name||"").toLowerCase().includes(v)||c.phone_display.includes(v)).map(c=>c.phone_digits);return v?valid:customers.map(c=>c.phone_digits);});}}/>
    <div className="campaign-audience">{customers.map(c=><label key={c.phone_digits}><input type="checkbox" checked={selected.includes(c.phone_digits)} onChange={e=>setSelected(s=>e.target.checked?[...s,c.phone_digits]:s.filter(x=>x!==c.phone_digits))}/><span><b>{c.customer_name||"Customer"}</b><small dir="ltr">{c.phone_display}</small></span></label>)}</div>
    <p className="campaign-privacy"><Users size={14}/> Customers are re-read from the opted-in list when this page loads. Only currently opted-in customers are selectable.</p>
   </section>
  </section>
  <section className="campaign-panel campaign-history"><div className="campaign-heading"><div><p className="admin-kicker">CAMPAIGN LOG</p><h2>{rtl?"سجل الحملات":"Campaign history"}</h2></div></div>
   {campaigns.map(c=><div className="campaign-history-row" key={c.id}><div><b>{c.name}</b><small>{new Date(c.created_at).toLocaleString()} · {c.recipient_count} recipients · {c.status}</small></div><button className="admin-outline" onClick={()=>void loadRecipients(c.id)}>View recipients</button></div>)}
   {campaigns.length===0&&!loading&&<p className="campaign-empty">No campaigns saved yet.</p>}
  </section>
  {activeCampaign&&<section className="campaign-panel campaign-history"><div className="campaign-heading"><h2>Recipients · {recipients.length}</h2><button className="admin-outline" onClick={()=>setActiveCampaign(null)}>Close</button></div>
   {recipients.map(r=><div className="campaign-recipient" key={r.id}><div><b>{r.customer_name||"Customer"}</b><small>{r.phone_display} · {r.status}</small></div><div className="campaign-recipient-actions"><button className="admin-primary" onClick={()=>void openChat(r)}><MessageCircle size={14}/> Open WhatsApp</button><button className="admin-outline" onClick={()=>void updateStatus(r,"sent")}>Mark sent</button><button className="admin-outline" onClick={()=>void updateStatus(r,"failed")}>Mark failed</button></div></div>)}
  </section>}
 </main>;
}
