"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarDays, Megaphone, Pencil, Plus, RefreshCw, Trash2, Utensils } from "lucide-react";
import { supabase } from "@/lib/supabase";
import "../admin.css";

type MenuChoice = { id: string; name_en: string; name_ar: string };
type Offer = {
  id: string; menu_item_id: string | null; discount_scope: "announcement" | "menu_item" | "whole_menu"; discount_percent: number; title_en: string; title_ar: string; description_en: string;
  description_ar: string; discount_label: string; image_url: string | null;
  starts_at: string; ends_at: string | null; is_published: boolean;
  created_at: string; updated_at: string;
};
type Draft = {
  title_en: string; title_ar: string; description_en: string; description_ar: string;
  discount_label: string; image_url: string; starts_at: string; ends_at: string;
  is_published: boolean; menu_item_id: string;
  discount_scope: "menu_item" | "whole_menu"; discount_percent: string;
};
const blank = (): Draft => ({
  title_en: "", title_ar: "", description_en: "", description_ar: "",
  discount_label: "", image_url: "",
  starts_at: new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0,16),
  ends_at: "", is_published: false, menu_item_id: "",
  discount_scope: "whole_menu", discount_percent: "20"
});
const localDate = (value: string | null) => value ? new Date(value).toLocaleString() : "No expiry";

export default function AdminOffersPage() {
  const router = useRouter();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [menuItems, setMenuItems] = useState<MenuChoice[]>([]);
  const [draft, setDraft] = useState<Draft>(blank());
  const [editing, setEditing] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [rtl, setRtl] = useState(false);
  useEffect(() => { setRtl(typeof window !== "undefined" && window.localStorage.getItem("asil-admin-language") === "ar"); }, []);
  const toggleLanguage = () => setRtl(current => { const next = !current; window.localStorage.setItem("asil-admin-language", next ? "ar" : "en"); return next; });

  const load = useCallback(async () => {
    if (!supabase) { setError("Supabase environment variables are missing."); setLoading(false); return; }
    setLoading(true);
    const [{ data, error: queryError }, { data: menuData, error: menuError }] = await Promise.all([
      supabase.from("restaurant_marketing_offers").select("*").order("created_at", { ascending: false }),
      supabase.from("menu_items").select("id,name_en,name_ar").order("name_en")
    ]);
    if (queryError) setError(queryError.message);
    else if (menuError) setError(menuError.message);
    else { setOffers((data || []) as Offer[]); setMenuItems((menuData || []) as MenuChoice[]); setError(""); }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!supabase) { setLoading(false); setError("Supabase environment variables are missing."); return; }
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.replace("/admin/login"); return; }
      const { data: admin, error: roleError } = await supabase.rpc("is_restaurant_admin");
      if (roleError || admin !== true) { await supabase.auth.signOut(); router.replace("/admin/login"); return; }
      if (active) await load();
    }
    void init();
    const { data: listener } = supabase?.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace("/admin/login");
    }) || { data: { subscription: { unsubscribe: () => {} } } };
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [router, load]);

  function edit(offer: Offer) {
    setEditing(offer.id);
    setDraft({
      title_en: offer.title_en, title_ar: offer.title_ar,
      description_en: offer.description_en || "", description_ar: offer.description_ar || "",
      discount_label: offer.discount_label || "", image_url: offer.image_url || "",
      starts_at: new Date(new Date(offer.starts_at).getTime() - new Date(offer.starts_at).getTimezoneOffset() * 60000).toISOString().slice(0,16),
      ends_at: offer.ends_at ? new Date(new Date(offer.ends_at).getTime() - new Date(offer.ends_at).getTimezoneOffset() * 60000).toISOString().slice(0,16) : "",
      is_published: offer.is_published, menu_item_id: offer.menu_item_id || "",
      discount_scope: offer.discount_scope === "menu_item" ? "menu_item" : "whole_menu",
      discount_percent: String(offer.discount_percent || "")
    });
    setError(""); setMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function reset() { setEditing(null); setDraft(blank()); setError(""); setMessage(""); }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    if (!draft.title_en.trim() || !draft.title_ar.trim()) { setError("Enter the offer title in both languages."); return; }
    if (draft.discount_scope === "menu_item" && !draft.menu_item_id) { setError("Choose the menu item for this discount."); return; }
    const percent = Number(draft.discount_percent);
    if (!Number.isFinite(percent) || percent <= 0 || percent > 100) { setError("Enter a discount percentage greater than 0 and no more than 100."); return; }
    if (draft.ends_at && new Date(draft.ends_at) <= new Date(draft.starts_at)) { setError("Expiry must be later than the start date."); return; }
    setBusy(true); setError(""); setMessage("");
    const payload = {
      title_en: draft.title_en.trim(), title_ar: draft.title_ar.trim(),
      description_en: draft.description_en.trim(), description_ar: draft.description_ar.trim(),
      discount_label: draft.discount_label.trim(), image_url: draft.image_url.trim() || null,
      starts_at: new Date(draft.starts_at).toISOString(),
      ends_at: draft.ends_at ? new Date(draft.ends_at).toISOString() : null,
      is_published: draft.is_published,
      discount_scope: draft.discount_scope, discount_percent: percent,
      menu_item_id: draft.discount_scope === "menu_item" ? draft.menu_item_id : null,
      updated_at: new Date().toISOString()
    };
    const result = editing
      ? await supabase.from("restaurant_marketing_offers").update(payload).eq("id", editing)
      : await supabase.from("restaurant_marketing_offers").insert(payload);
    setBusy(false);
    if (result.error) { setError(result.error.message); return; }
    setMessage(editing ? "Offer updated." : "Offer created.");
    setEditing(null); setDraft(blank()); await load();
  }

  async function togglePublish(offer: Offer) {
    if (!supabase) return;
    setBusy(true); setError(""); setMessage("");
    const { error: updateError } = await supabase.from("restaurant_marketing_offers")
      .update({ is_published: !offer.is_published, updated_at: new Date().toISOString() }).eq("id", offer.id);
    setBusy(false);
    if (updateError) setError(updateError.message);
    else { setMessage(offer.is_published ? "Offer unpublished." : "Offer published."); await load(); }
  }

  async function remove(offer: Offer) {
    if (!supabase || !window.confirm(`Delete "${offer.title_en}"? This cannot be undone.`)) return;
    setBusy(true); setError(""); setMessage("");
    const { error: deleteError } = await supabase.from("restaurant_marketing_offers").delete().eq("id", offer.id);
    setBusy(false);
    if (deleteError) setError(deleteError.message);
    else { setMessage("Offer deleted."); if (editing === offer.id) reset(); await load(); }
  }

  return <main className={rtl ? "admin-dashboard admin-offers-page admin-rtl" : "admin-dashboard admin-offers-page"} dir={rtl ? "rtl" : "ltr"}>
    <header className="admin-topbar">
      <a className="admin-logo" href="/">A<span>.</span></a>
      <div><b>ASIL AL TAWOOK</b><small>Offers & promotions · العروض والخصومات</small></div>
      <button className="admin-outline admin-link-button" onClick={toggleLanguage}>{rtl ? "English" : "العربية"}</button><a className="admin-outline admin-link-button" href="/admin">Dashboard</a>
    </header>
    <section className="admin-welcome offers-welcome">
      <div><p className="admin-kicker">PROMOTIONS CONTROL</p><h1>{rtl ? "إدارة العروض" : "Offers manager"}</h1><p>{rtl ? "أنشئ عروضًا باللغتين، وحدد مدة العرض، وتحكم في ظهوره للعملاء." : "Create bilingual offers, choose when they run, and control whether customers can see them."}</p></div>
      <button className="admin-outline admin-link-button" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> {rtl ? "تحديث" : "Refresh"}</button>
    </section>
    <form className="offer-editor" onSubmit={save}>
      <div className="offer-editor-heading"><div><p className="admin-kicker">{rtl ? (editing ? "تعديل العرض" : "عرض جديد") : (editing ? "EDIT PROMOTION" : "NEW PROMOTION")}</p><h2>{rtl ? (editing ? "تحديث العرض" : "إنشاء عرض") : (editing ? "Update offer" : "Create an offer")}</h2></div><Megaphone size={23}/></div>
      <div className="offer-form-grid">
        <label>{rtl ? "عنوان العرض (بالإنجليزية)" : "Offer title (English)"}<input value={draft.title_en} onChange={e=>setDraft({...draft,title_en:e.target.value})} required maxLength={100} placeholder="Weekend special"/></label>
        <label>عنوان العرض (العربية)<input dir="rtl" value={draft.title_ar} onChange={e=>setDraft({...draft,title_ar:e.target.value})} required maxLength={100} placeholder="عرض نهاية الأسبوع"/></label>
        <label>{rtl ? "الوصف (بالإنجليزية)" : "Description (English)"}<textarea rows={3} value={draft.description_en} onChange={e=>setDraft({...draft,description_en:e.target.value})} maxLength={500}/></label>
        <label>الوصف (العربية)<textarea dir="rtl" rows={3} value={draft.description_ar} onChange={e=>setDraft({...draft,description_ar:e.target.value})} maxLength={500}/></label>
        <label>{rtl ? "تطبيق الخصم على" : "Apply discount to"}<select value={draft.discount_scope} onChange={e=>setDraft({...draft,discount_scope:e.target.value as "menu_item" | "whole_menu"})}><option value="whole_menu">{rtl ? "القائمة كاملة" : "Whole menu"}</option><option value="menu_item">{rtl ? "صنف واحد" : "One menu item"}</option></select></label>
        {draft.discount_scope === "menu_item" && <label>{rtl ? "اختر صنفًا من القائمة" : "Select menu item"}<select value={draft.menu_item_id} onChange={e=>setDraft({...draft,menu_item_id:e.target.value})} required><option value="">{rtl ? "اختر صنفًا…" : "Choose an item…"}</option>{menuItems.map(item=><option key={item.id} value={item.id}>{item.name_en} / {item.name_ar}</option>)}</select></label>}
        <label>{rtl ? "نسبة الخصم (%)" : "Discount percentage (%)"}<input type="number" min="0.01" max="100" step="0.01" required value={draft.discount_percent} onChange={e=>setDraft({...draft,discount_percent:e.target.value})} placeholder="20"/></label>
        <label>{rtl ? "عنوان العرض (اختياري)" : "Offer label (optional)"}<input value={draft.discount_label} onChange={e=>setDraft({...draft,discount_label:e.target.value})} maxLength={40} placeholder="20% OFF / خصم ٢٠٪"/></label>
        <label>{rtl ? "رابط صورة العرض (اختياري)" : "Offer image URL (optional)"}<input type="url" value={draft.image_url} onChange={e=>setDraft({...draft,image_url:e.target.value})} placeholder="https://…"/></label>
        <label>{rtl ? "يبدأ في" : "Starts at"}<input type="datetime-local" value={draft.starts_at} onChange={e=>setDraft({...draft,starts_at:e.target.value})} required/></label>
        <label>{rtl ? "ينتهي في (اختياري)" : "Expires at (optional)"}<input type="datetime-local" value={draft.ends_at} onChange={e=>setDraft({...draft,ends_at:e.target.value})}/></label>
      </div>
      <label className="offer-publish-toggle"><input type="checkbox" checked={draft.is_published} onChange={e=>setDraft({...draft,is_published:e.target.checked})}/> {rtl ? "نشر هذا العرض عند الحفظ" : "Publish this offer when saved"}</label>
      <p className="offer-editor-note"><CalendarDays size={14}/> {rtl ? "تُطبّق النسبة تلقائيًا على أسعار القائمة وإجمالي السلة والطلبات المحسوبة في قاعدة البيانات. يشمل خصم القائمة جميع الأصناف المتاحة، بينما يقتصر خصم الصنف على الصنف المحدد. لا تتراكم الخصومات، وإنشاء العرض لا يرسل رسائل واتساب." : "The percentage is applied automatically to customer menu prices, cart totals and database-calculated orders. Whole-menu discounts apply to every available item; item discounts apply only to the selected item. Discounts do not stack. Creating an offer does not send WhatsApp messages."}</p>
      {(error || message) && <p className={error ? "admin-error" : "admin-success"}>{error || message}</p>}
      <div className="offer-editor-actions"><button className="admin-primary" disabled={busy}>{busy ? (rtl ? "جارٍ الحفظ…" : "Saving…") : editing ? (rtl ? "حفظ التغييرات" : "Save changes") : <><Plus size={15}/> {rtl ? "إنشاء عرض" : "Create offer"}</>}</button>{editing && <button type="button" className="admin-outline" onClick={reset} disabled={busy}>{rtl ? "إلغاء التعديل" : "Cancel edit"}</button>}</div>
    </form>
    <section className="offer-list-section">
      <div className="offer-list-heading"><div><p className="admin-kicker">{rtl ? "مكتبة العروض" : "PROMOTION LIBRARY"}</p><h2>{rtl ? "كل العروض" : "All offers"} <span>{offers.length}</span></h2></div><small>{offers.filter(o=>o.is_published).length} {rtl ? "عرض منشور" : "marked as published"}</small></div>
      {loading ? <div className="offer-empty">{rtl ? "جارٍ تحميل العروض…" : "Loading offers…"}</div> : offers.length === 0 ? <div className="offer-empty"><Megaphone size={25}/><b>{rtl ? "لم يتم إنشاء عروض بعد" : "No offers created yet"}</b><span>{rtl ? "أنشئ أول عرض باللغتين من النموذج أعلاه." : "Create your first bilingual promotion above."}</span></div> :
        <div className="offer-list">{offers.map(offer=><article className="offer-card" key={offer.id}>
          {offer.image_url && <img src={offer.image_url} alt="" />}
          <div className="offer-card-content"><div className="offer-card-top"><span className={offer.is_published ? "offer-status published" : "offer-status draft"}>{offer.is_published ? (rtl ? "منشور" : "Published") : (rtl ? "غير منشور" : "Unpublished")}</span><b className="offer-discount">{offer.discount_label || `${Number(offer.discount_percent || 0)}% OFF`}</b></div>
            <h3>{offer.title_en}</h3><h4 dir="rtl">{offer.title_ar}</h4>
            <p>{offer.description_en || (rtl ? "لا يوجد وصف بالإنجليزية." : "No English description.")}</p><p dir="rtl">{offer.description_ar || "لا يوجد وصف."}</p>
            <small><Utensils size={12} style={{display:"inline",verticalAlign:"-2px"}}/> {offer.discount_scope === "whole_menu" ? (rtl ? "القائمة كاملة" : "Whole menu") : offer.discount_scope === "menu_item" ? (menuItems.find(item=>item.id===offer.menu_item_id)?.name_en || (rtl ? "الصنف المحدد" : "Selected item")) : (rtl ? "إعلان فقط" : "Announcement only")} · {Number(offer.discount_percent || 0)}% {rtl ? "خصم" : "off"} · {rtl ? "البداية:" : "Starts:"} {localDate(offer.starts_at)} · {rtl ? "النهاية:" : "Ends:"} {localDate(offer.ends_at)}</small>
          </div>
          <div className="offer-card-actions"><button className="admin-outline" onClick={()=>edit(offer)} disabled={busy}><Pencil size={14}/> {rtl ? "تعديل" : "Edit"}</button><button className="admin-outline" onClick={()=>void togglePublish(offer)} disabled={busy}>{offer.is_published ? (rtl ? "إلغاء النشر" : "Unpublish") : (rtl ? "نشر" : "Publish")}</button><button className="offer-delete" onClick={()=>void remove(offer)} disabled={busy} aria-label="Delete offer"><Trash2 size={15}/></button></div>
        </article>)}</div>}
    </section>
  </main>;
}
