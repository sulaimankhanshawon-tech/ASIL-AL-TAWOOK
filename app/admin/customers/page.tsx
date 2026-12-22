"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Users, MessageCircle, ShoppingBag, RefreshCw } from "lucide-react";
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

export default function AdminCustomersPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "opted-in" | "not-opted-in">("all");\n  const [rtl, setRtl] = useState(false);\n  useEffect(() => { setRtl(typeof window !== "undefined" && window.localStorage.getItem("asil-admin-language") === "ar"); }, []);\n  const toggleLanguage = () => setRtl(current => { const next = !current; window.localStorage.setItem("asil-admin-language", next ? "ar" : "en"); return next; });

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

  const optedIn = customers.filter(c => c.whatsapp_marketing_opt_in).length;
  const totalOrders = customers.reduce((sum, c) => sum + Number(c.total_orders || 0), 0);

  return <main className="admin-dashboard customer-admin-page" className={rtl ? "admin-dashboard customer-admin-page admin-rtl" : "admin-dashboard customer-admin-page"} dir={rtl ? "rtl" : "ltr"}>
    <header className="admin-topbar">
      <a className="admin-logo" href="/">A<span>.</span></a>
      <div><b>ASIL AL TAWOOK</b><small>Customer database · قاعدة بيانات العملاء</small></div>
      <button className="admin-outline admin-link-button" onClick={toggleLanguage}>{rtl ? "English" : "العربية"}</button><a className="admin-outline admin-link-button" href="/admin">Admin dashboard</a>
    </header>

    <section className="admin-welcome customer-welcome">
      <div><p className="admin-kicker">CUSTOMER RELATIONSHIPS</p><h1>{rtl ? "قاعدة بيانات العملاء" : "Customer database"}</h1><p>Customer details are collected for order management. WhatsApp marketing is limited to customers who explicitly opted in.</p></div>
      <button className="admin-outline customer-refresh" onClick={() => void load()} disabled={loading}><RefreshCw size={14}/> {rtl ? "تحديث" : "Refresh"}</button>
    </section>

    <section className="admin-stats customer-stats">
      <article><span>Total customers</span><b>{customers.length}</b><small>Unique phone numbers</small></article>
      <article><span>WhatsApp opted in</span><b>{optedIn}</b><small>May receive promotional messages</small></article>
      <article><span>Not opted in</span><b>{customers.length - optedIn}</b><small>Do not send marketing messages</small></article>
      <article><span>Total orders</span><b>{totalOrders}</b><small>Orders linked to these customers</small></article>
    </section>

    <section className="customer-database-panel">
      <div className="customer-database-heading">
        <div><p className="admin-kicker">CUSTOMER DIRECTORY</p><h2>{rtl ? "كل العملاء" : "All customers"} <span>{filtered.length}</span></h2></div>
        <div className="customer-search-wrap"><Search size={16}/><input aria-label="Search customers" placeholder="Search name or phone number…" value={search} onChange={e => setSearch(e.target.value)}/></div>
      </div>
      <div className="customer-filter-tabs">
        <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>{rtl ? "كل العملاء" : "All customers"}</button>
        <button className={filter === "opted-in" ? "active" : ""} onClick={() => setFilter("opted-in")}>{rtl ? "موافقون على واتساب" : "WhatsApp opted in"}</button>
        <button className={filter === "not-opted-in" ? "active" : ""} onClick={() => setFilter("not-opted-in")}>{rtl ? "غير موافقين" : "Not opted in"}</button>
      </div>

      {error && <p className="customer-db-error">{error.includes("customer_marketing_contacts") || error.includes("permission") ? "Customer database access is not enabled yet. Run the customer database access SQL file in Supabase SQL Editor, then refresh this page." : error}</p>}
      {loading ? <div className="customer-db-empty">Loading customer records…</div> :
        filtered.length === 0 ? <div className="customer-db-empty"><Users size={25}/><b>No customers found</b><span>Customers appear here after placing an order with a phone number.</span></div> :
        <div className="customer-table-wrap"><table className="customer-table">
          <thead><tr><th>Customer</th><th>Phone</th><th>Orders</th><th>Last order</th><th>WhatsApp marketing</th><th>Contact</th></tr></thead>
          <tbody>{filtered.map(customer => <tr key={customer.phone_digits}>
            <td><b>{customer.customer_name || "Customer"}</b><small>Added {new Date(customer.created_at).toLocaleDateString()}</small></td>
            <td dir="ltr">{customer.phone_display}</td>
            <td><span className="customer-order-count">{customer.total_orders}</span></td>
            <td>{customer.last_order_at ? new Date(customer.last_order_at).toLocaleDateString() : "—"}</td>
            <td><span className={customer.whatsapp_marketing_opt_in ? "customer-consent yes" : "customer-consent no"}>{customer.whatsapp_marketing_opt_in ? "Opted in" : "Not opted in"}</span>{customer.whatsapp_marketing_opt_in && customer.whatsapp_consent_at && <small className="customer-consent-date">Since {new Date(customer.whatsapp_consent_at).toLocaleDateString()}</small>}</td>
            <td>{customer.whatsapp_marketing_opt_in ? <a className="customer-wa-link" href={`https://wa.me/${customer.phone_digits}`} target="_blank" rel="noreferrer"><MessageCircle size={14}/> WhatsApp</a> : <span className="customer-no-contact">No marketing</span>}</td>
          </tr>)}</tbody>
        </table></div>
      }
      <p className="customer-db-footnote"><ShoppingBag size={13}/> Only customers who have placed an order are listed. Transactional order updates are separate from marketing consent. This page does not send bulk WhatsApp campaigns.</p>
    </section>
  </main>;
}
