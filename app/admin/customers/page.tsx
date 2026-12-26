"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Users, MessageCircle, ShoppingBag, RefreshCw, UserPlus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import "../admin.css";

type Customer = {
  phone_digits: string;
  phone_display: string;
  customer_name: string | null;
  total_orders: number;
  last_order_at: string | null;
  whatsapp_marketing_opt_in: boolean;
  whatsapp_consent_at: string | null;
  whatsapp_opt_out_at: string | null;
  created_at: string;
};

function toWhatsAppNumber(value: string) {
  let digits = String(value || "").replace(/\\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  // Convert Saudi local mobile formats (05XXXXXXXX or 5XXXXXXXX) to 9665XXXXXXXX.
  if (digits.startsWith("0") && digits.length === 10) digits = "966" + digits.slice(1);
  else if (digits.startsWith("5") && digits.length === 9) digits = "966" + digits;
  return digits;
}

export default function AdminCustomersPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "opted-in" | "not-opted-in">("all");
  const [rtl, setRtl] = useState(false);
  const [manualPhone, setManualPhone] = useState("");
  const [manualName, setManualName] = useState("");
  const [manualConsent, setManualConsent] = useState(false);
  const [manualSaving, setManualSaving] = useState(false);
  const [manualMessage, setManualMessage] = useState("");
  useEffect(() => { setRtl(typeof window !== "undefined" && window.localStorage.getItem("asil-admin-language") === "ar"); }, []);
  const toggleLanguage = () => setRtl(current => { const next = !current; window.localStorage.setItem("asil-admin-language", next ? "ar" : "en"); return next; });

  const load = useCallback(async () => {
    if (!supabase) { setError("Supabase environment variables are missing."); setLoading(false); return; }
    setLoading(true);
    const { data, error: queryError } = await supabase
      .from("customer_marketing_contacts")
      .select("phone_digits,phone_display,customer_name,total_orders,last_order_at,whatsapp_marketing_opt_in,whatsapp_consent_at,whatsapp_opt_out_at,created_at")
      .order("last_order_at", { ascending: false, nullsFirst: false })
      .limit(2000);
    if (queryError) setError(queryError.message);
    else { setCustomers((data || []) as Customer[]); setError(""); }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!supabase) { setLoading(false); setError("Supabase environment variables are missing."); return; }
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.replace("/admin/login"); return; }
      const { data: isAdmin, error: roleError } = await supabase.rpc("is_restaurant_admin");
      if (roleError || isAdmin !== true) { await supabase.auth.signOut(); router.replace("/admin/login"); return; }
      if (active) await load();
    }
    void init();
    const { data: listener } = supabase?.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace("/admin/login");
    }) || { data: { subscription: { unsubscribe: () => {} } } };
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [router, load]);

  const filtered = useMemo(() => customers.filter(customer => {
    const matchesFilter = filter === "all" ||
      (filter === "opted-in" && customer.whatsapp_marketing_opt_in) ||
      (filter === "not-opted-in" && !customer.whatsapp_marketing_opt_in);
    const needle = search.trim().toLowerCase();
    const matchesSearch = !needle ||
      (customer.customer_name || "").toLowerCase().includes(needle) ||
      customer.phone_display.toLowerCase().includes(needle) ||
      customer.phone_digits.includes(needle.replace(/[^0-9]/g, ""));
    return matchesFilter && matchesSearch;
  }), [customers, filter, search]);

  async function addManualCustomer(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || manualSaving) return;
    setManualSaving(true);
    setManualMessage("");
    const { error: addError } = await supabase.rpc("admin_add_customer_marketing_contact", {
      p_phone: manualPhone,
      p_customer_name: manualName.trim() || null,
      p_whatsapp_consent: manualConsent,
    });
    if (addError) {
      setManualMessage(addError.message);
    } else {
      setManualMessage(rtl ? "تمت إضافة جهة الاتصال بنجاح." : "Customer contact added successfully.");
      setManualPhone("");
      setManualName("");
      setManualConsent(false);
      await load();
    }
    setManualSaving(false);
  }

  const optedIn = customers.filter(c => c.whatsapp_marketing_opt_in).length;
  const totalOrders = customers.reduce((sum, c) => sum + Number(c.total_orders || 0), 0);

  return <main className={rtl ? "admin-dashboard customer-admin-page admin-rtl" : "admin-dashboard customer-admin-page"} dir={rtl ? "rtl" : "ltr"}>
    <header className="admin-topbar">
      <a className="admin-logo" href="/">A<span>.</span></a>
      <div><b>ASIL AL TAWOOK</b><small>Customer database · قاعدة بيانات العملاء</small></div>
      <button className="admin-outline admin-link-button" onClick={toggleLanguage}>{rtl ? "English" : "العربية"}</button><a className="admin-outline admin-link-button" href="/admin">Admin dashboard</a>
    </header>

    <section className="admin-welcome customer-welcome">
      <div><p className="admin-kicker">{rtl ? "علاقات العملاء" : "CUSTOMER RELATIONSHIPS"}</p><h1>{rtl ? "قاعدة بيانات العملاء" : "Customer database"}</h1><p>{rtl ? "تُجمع بيانات العملاء لإدارة الطلبات. تقتصر رسائل واتساب التسويقية على العملاء الذين وافقوا صراحةً." : "Customer details are collected for order management. WhatsApp marketing is limited to customers who explicitly opted in."}</p></div>
      <button className="admin-outline customer-refresh" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> {rtl ? "تحديث" : "Refresh"}</button>
    </section>

    <section className="admin-stats customer-stats">
      <article><span>{rtl ? "إجمالي العملاء" : "Total customers"}</span><b>{customers.length}</b><small>{rtl ? "أرقام هواتف غير مكررة" : "Unique phone numbers"}</small></article>
      <article><span>{rtl ? "الموافقون على واتساب" : "WhatsApp opted in"}</span><b>{optedIn}</b><small>{rtl ? "يمكنهم استقبال الرسائل الترويجية" : "May receive promotional messages"}</small></article>
      <article><span>{rtl ? "غير الموافقين" : "Not opted in"}</span><b>{customers.length - optedIn}</b><small>{rtl ? "لا ترسل لهم رسائل تسويقية" : "Do not send marketing messages"}</small></article>
      <article><span>{rtl ? "إجمالي الطلبات" : "Total orders"}</span><b>{totalOrders}</b><small>{rtl ? "الطلبات المرتبطة بهؤلاء العملاء" : "Orders linked to these customers"}</small></article>
    </section>

    <section className="customer-manual-entry">
      <div className="customer-manual-title"><div><p className="admin-kicker">{rtl ? "إضافة يدوية" : "MANUAL ENTRY"}</p><h2>{rtl ? "إضافة عميل" : "Add customer contact"}</h2></div><UserPlus size={22}/></div>
      <form onSubmit={addManualCustomer} className="customer-manual-form">
        <label>{rtl ? "رقم الهاتف" : "Phone number"}<input type="tel" inputMode="tel" autoComplete="tel" required value={manualPhone} onChange={e=>setManualPhone(e.target.value)} placeholder="05XXXXXXXX or +9665XXXXXXXX"/></label>
        <label>{rtl ? "اسم العميل (اختياري)" : "Customer name (optional)"}<input type="text" value={manualName} onChange={e=>setManualName(e.target.value)} placeholder={rtl ? "اسم العميل" : "Customer name"}/></label>
        <label className="customer-manual-consent"><input type="checkbox" checked={manualConsent} onChange={e=>setManualConsent(e.target.checked)}/><span>{rtl ? "أكد العميل موافقته الصريحة على رسائل واتساب التسويقية" : "Customer has explicitly agreed to receive WhatsApp marketing messages"}</span></label>
        <button type="submit" className="admin-primary" disabled={manualSaving || !manualPhone.trim()}><UserPlus size={15}/>{manualSaving ? (rtl ? "جارٍ الإضافة…" : "Adding…") : (rtl ? "إضافة جهة الاتصال" : "Add contact")}</button>
      </form>
      {manualMessage && <p className="customer-manual-message">{manualMessage}</p>}
      <small>{rtl ? "لن تتم إضافة العميل إلى التسويق عبر واتساب إلا عند تحديد الموافقة الصريحة." : "WhatsApp marketing stays disabled unless you confirm the customer's explicit consent. Existing order totals and consent are preserved when a number already exists."}</small>
    </section>

    <section className="customer-database-panel">
      <div className="customer-database-heading">
        <div><p className="admin-kicker">{rtl ? "دليل العملاء" : "CUSTOMER DIRECTORY"}</p><h2>{rtl ? "كل العملاء" : "All customers"} <span>{filtered.length}</span></h2></div>
        <div className="customer-search-wrap"><Search size={16}/><input aria-label={rtl ? "البحث عن العملاء" : "Search customers"} placeholder={rtl ? "ابحث بالاسم أو رقم الهاتف…" : "Search name or phone number…"} value={search} onChange={e => setSearch(e.target.value)}/></div>
      </div>
      <div className="customer-filter-tabs">
        <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>{rtl ? "كل العملاء" : "All customers"}</button>
        <button className={filter === "opted-in" ? "active" : ""} onClick={() => setFilter("opted-in")}>{rtl ? "موافقون على واتساب" : "WhatsApp opted in"}</button>
        <button className={filter === "not-opted-in" ? "active" : ""} onClick={() => setFilter("not-opted-in")}>{rtl ? "غير موافقين" : "Not opted in"}</button>
      </div>

      {error && <p className="customer-db-error">{error.includes("customer_marketing_contacts") || error.includes("permission") ? (rtl ? "لم يتم تفعيل الوصول إلى قاعدة بيانات العملاء. شغّل ملف SQL الخاص بصلاحيات قاعدة البيانات في محرر SQL في Supabase، ثم حدّث الصفحة." : "Customer database access is not enabled yet. Run the customer database access SQL file in Supabase SQL Editor, then refresh this page.") : error}</p>}
      {loading ? <div className="customer-db-empty">{rtl ? "جارٍ تحميل بيانات العملاء…" : "Loading customer records…"}</div> :
        filtered.length === 0 ? <div className="customer-db-empty"><Users size={25}/><b>{rtl ? "لم يتم العثور على عملاء" : "No customers found"}</b><span>{rtl ? "سيظهر العملاء هنا بعد تقديم طلب باستخدام رقم الهاتف." : "Customers appear here after placing an order with a phone number."}</span></div> :
        <div className="customer-table-wrap"><table className="customer-table">
          <thead><tr><th>{rtl ? "العميل" : "Customer"}</th><th>{rtl ? "الهاتف" : "Phone"}</th><th>{rtl ? "الطلبات" : "Orders"}</th><th>{rtl ? "آخر طلب" : "Last order"}</th><th>{rtl ? "التسويق عبر واتساب" : "WhatsApp marketing"}</th><th>{rtl ? "التواصل" : "Contact"}</th></tr></thead>
          <tbody>{filtered.map(customer => <tr key={customer.phone_digits}>
            <td><b>{customer.customer_name || (rtl ? "عميل" : "Customer")}</b><small>{rtl ? "تاريخ الإضافة" : "Added"} {new Date(customer.created_at).toLocaleDateString()}</small></td>
            <td dir="ltr">{customer.whatsapp_marketing_opt_in ? <a className="customer-phone-wa-link" href={`https://wa.me/${toWhatsAppNumber(customer.phone_digits)}`} target="_blank" rel="noopener noreferrer" aria-label={`Open WhatsApp chat with ${customer.phone_display}`}>{customer.phone_display}</a> : customer.phone_display}</td>
            <td><span className="customer-order-count">{customer.total_orders}</span></td>
            <td>{customer.last_order_at ? new Date(customer.last_order_at).toLocaleDateString() : "—"}</td>
            <td><span className={customer.whatsapp_marketing_opt_in ? "customer-consent yes" : "customer-consent no"}>{customer.whatsapp_marketing_opt_in ? (rtl ? "موافق" : "Opted in") : (rtl ? "غير موافق" : "Not opted in")}</span>{customer.whatsapp_marketing_opt_in && customer.whatsapp_consent_at && <small className="customer-consent-date">Since {new Date(customer.whatsapp_consent_at).toLocaleDateString()}</small>}</td>
            <td>{customer.whatsapp_marketing_opt_in ? <a className="customer-wa-link" href={`https://wa.me/${toWhatsAppNumber(customer.phone_digits)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={14}/> WhatsApp</a> : <span className="customer-no-contact">{rtl ? "لا توجد موافقة تسويقية" : "No marketing"}</span>}</td>
          </tr>)}</tbody>
        </table></div>
      }
      <p className="customer-db-footnote"><ShoppingBag size={13}/> {rtl ? "تظهر هنا فقط بيانات العملاء الذين قدموا طلبًا. إشعارات الطلبات منفصلة عن الموافقة التسويقية. لا ترسل هذه الصفحة حملات واتساب جماعية." : "Only customers who have placed an order are listed. Transactional order updates are separate from marketing consent. This page does not send bulk WhatsApp campaigns."}</p>
    </section>
  </main>;
}
