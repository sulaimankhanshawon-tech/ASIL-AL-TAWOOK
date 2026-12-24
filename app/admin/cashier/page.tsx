"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import "../admin.css";

type Order = {
  id: string; order_number: number; order_type: "dine_in" | "pickup";
  table_number: string | null; customer_name: string | null; customer_phone: string;
  notes: string; status: string; payment_status: string; bill_requested_at: string | null; total_sar: number; created_at: string;
};
type ExtraSnapshot = {id:string;order_item_id:string;extra_name_en:string;extra_name_ar:string;quantity:number;line_total_sar:number};
type OrderItem = { id: string; order_id: string; item_name_en: string; item_name_ar: string; quantity: number; line_total_sar: number; original_unit_price_sar: number; discount_percent: number; discount_sar: number; extras:ExtraSnapshot[] };
type CashierOrder = Order & { items: OrderItem[] };
type Filter = "all" | "unpaid" | "paid";

export default function CashierPage() {
  const router = useRouter();
  const [rtl, setRtl] = useState(false);
  useEffect(() => { setRtl(window.localStorage.getItem("asil-admin-language") === "ar"); }, []);
  const tx = rtl ? { dashboard:"لوحة التحكم", title:"الكاشير / نقطة البيع", intro:"راجع الطلبات وأكد الدفع بعد استلام المبلغ فقط.", payment:"إدارة الدفع", kitchen:"شاشة المطبخ", awaiting:"بانتظار الدفع", paidShown:"الطلبات المدفوعة المعروضة", paidValue:"قيمة الطلبات المدفوعة · آخر 100", rewards:"مكافآت العملاء", redeemTitle:"استبدال مكافأة الولاء", redeemDesc:"أدخل رقم الهاتف المستخدم في بطاقة العميل ذات 12 ختمًا.", phone:"رقم هاتف العميل", redeem:"استبدال المكافأة", all:"كل الطلبات", paid:"مدفوع", unpaid:"غير مدفوع", refresh:"تحديث", loading:"جارٍ تحميل الطلبات…", empty:"لا توجد طلبات لعرضها", confirm:"تأكيد استلام الدفع", paidLabel:"تم الدفع", due:"الدفع مستحق", confirmed:"تم تأكيد الدفع", customer:"العميل", note:"ملاحظة", kitchenStatus:"حالة المطبخ", billRequested:"تم طلب الفاتورة" } : { dashboard:"Admin dashboard", title:"Cashier / POS", intro:"Review orders and confirm payment only after receiving it.", payment:"PAYMENT CONTROL", kitchen:"Kitchen display", awaiting:"Awaiting payment", paidShown:"Paid orders shown", paidValue:"Paid order value · latest 100", rewards:"CUSTOMER REWARDS", redeemTitle:"Redeem loyalty reward", redeemDesc:"Enter the same phone number used on the customer’s 12-stamp card.", phone:"Customer phone number", redeem:"Redeem reward", all:"All orders", paid:"Paid", unpaid:"Unpaid", refresh:"Refresh", loading:"Loading orders…", empty:"No orders to show", confirm:"Confirm payment received", paidLabel:"Paid", due:"Payment due", confirmed:"Payment confirmed", customer:"Customer", note:"Note", kitchenStatus:"Kitchen", billRequested:"Bill requested" };
  const [orders, setOrders] = useState<CashierOrder[]>([]);
  const [filter, setFilter] = useState<Filter>("unpaid");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [loyaltyPhone, setLoyaltyPhone] = useState("");
  const [loyaltyBusy, setLoyaltyBusy] = useState(false);
  const [loyaltyMessage, setLoyaltyMessage] = useState("");
  const [loyaltyError, setLoyaltyError] = useState("");
  const loadOrders = useCallback(async () => {
    if (!supabase) { setError("Supabase environment variables are missing."); setLoading(false); return; }
    const [orderResult, itemResult, extrasResult] = await Promise.all([
      supabase.from("restaurant_orders").select("id,order_number,order_type,table_number,customer_name,customer_phone,notes,status,payment_status,bill_requested_at,total_sar,created_at").neq("status", "cancelled").order("created_at", { ascending: false }).limit(100),
      supabase.from("restaurant_order_items").select("id,order_id,item_name_en,item_name_ar,quantity,line_total_sar,original_unit_price_sar,discount_percent,discount_sar"),
      supabase.from("restaurant_order_item_extras").select("id,order_item_id,extra_name_en,extra_name_ar,quantity,line_total_sar")
    ]);
    if (orderResult.error || itemResult.error || extrasResult.error) {
      setError(orderResult.error?.message || itemResult.error?.message || extrasResult.error?.message || "Could not load cashier orders.");
      setLoading(false); return;
    }
    const extras = (extrasResult.data || []) as ExtraSnapshot[];
    const items = ((itemResult.data || []) as Omit<OrderItem,"extras">[]).map(item=>({...item,extras:extras.filter(extra=>extra.order_item_id===item.id)}));
    setOrders(((orderResult.data || []) as Order[]).map(order => ({ ...order, items: items.filter(item => item.order_id === order.id) })));
    setError(""); setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      if (!supabase) { setError("Supabase environment variables are missing."); setLoading(false); return; }
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.replace("/admin/login"); return; }
      const { data, error: roleError } = await supabase.rpc("is_restaurant_admin");
      if (roleError || data !== true) { await supabase.auth.signOut(); router.replace("/admin/login"); return; }
      if (active) await loadOrders();
    }
    void init();
    const channel = supabase?.channel("asil-cashier-orders")
      .on("postgres_changes", { event: "*", schema: "public", table: "restaurant_orders" }, () => { if (active) void loadOrders(); })
      .subscribe();
    const poll = window.setInterval(() => { if (active) void loadOrders(); }, 12000);
    const { data: listener } = supabase?.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace("/admin/login");
    }) || { data: { subscription: { unsubscribe: () => {} } } };
    return () => { active = false; window.clearInterval(poll); listener.subscription.unsubscribe(); if (channel) void supabase?.removeChannel(channel); };
  }, [router, loadOrders]);

  const visible = useMemo(() => orders.filter(order => filter === "all" || order.payment_status === filter), [orders, filter]);
  const unpaidCount = orders.filter(order => order.payment_status === "unpaid").length;
  const paidTotal = orders.filter(order => order.payment_status === "paid").reduce((sum, order) => sum + Number(order.total_sar), 0);

  async function confirmPayment(order: CashierOrder) {
    if (!supabase || order.payment_status === "paid") return;
    const ok = window.confirm(`Confirm that ${Number(order.total_sar).toFixed(2)} SAR has been received for order #${order.order_number}?`);
    if (!ok) return;
    setBusyId(order.id); setError("");
    const { error: paymentError } = await supabase.rpc("cashier_confirm_payment", { p_order_id: order.id });
    setBusyId("");
    if (paymentError) { setError(paymentError.message); return; }
    await loadOrders();
  }

  async function redeemLoyaltyReward() {
    if (!supabase || loyaltyBusy) return;
    setLoyaltyBusy(true); setLoyaltyError(""); setLoyaltyMessage("");
    const { data, error: redeemError } = await supabase.rpc("cashier_redeem_loyalty_reward", { p_phone: loyaltyPhone });
    setLoyaltyBusy(false);
    if (redeemError) { setLoyaltyError(redeemError.message); return; }
    const result = data as { success?: boolean; reward_title_en?: string; reward_title_ar?: string; rewards_remaining?: number } | null;
    if (!result?.success && !result?.reward_title_en) { setLoyaltyError("The reward could not be redeemed."); return; }
    setLoyaltyMessage(`Redeemed: ${result.reward_title_en} / ${result.reward_title_ar}. Remaining rewards: ${result.rewards_remaining ?? 0}.`);
    setLoyaltyPhone("");
  }

  return <main className={`cashier-page${rtl ? " admin-rtl" : ""}`} dir={rtl ? "rtl" : "ltr"}>
    <header className="admin-topbar"><a className="admin-logo" href="/">A<span>.</span></a><div><b>ASIL AL TAWOOK</b><small>Cashier · الكاشير</small></div><a className="admin-outline admin-link-button" href="/admin">{tx.dashboard}</a><button className="admin-outline admin-language-toggle" onClick={() => { const next = !rtl; setRtl(next); window.localStorage.setItem("asil-admin-language", next ? "ar" : "en"); }}>{rtl ? "English" : "العربية"}</button></header>
    <section className="cashier-toolbar"><div><p className="admin-kicker">{tx.payment}</p><h1>{tx.title}</h1><p>{tx.intro}</p></div><a className="admin-outline admin-link-button" href="/admin/kitchen">{tx.kitchen} ↗</a></section>
    <section className="cashier-stats">
      <article><span>{tx.awaiting}</span><b>{unpaidCount}</b></article>
      <article><span>{tx.paidShown}</span><b>{orders.filter(order => order.payment_status === "paid").length}</b></article>
      <article><span>{tx.paidValue}</span><b>{paidTotal.toFixed(2)} SAR</b></article>
    </section>
    <section className="cashier-loyalty">
      <div><p className="admin-kicker">{tx.rewards}</p><h2>{tx.redeemTitle}</h2><p>{tx.redeemDesc}</p></div>
      <div className="cashier-loyalty-form"><input aria-label={tx.phone} value={loyaltyPhone} onChange={event => setLoyaltyPhone(event.target.value)} placeholder={tx.phone} inputMode="tel" /><button className="admin-primary" disabled={loyaltyBusy || loyaltyPhone.trim().length < 8} onClick={() => void redeemLoyaltyReward()}>{loyaltyBusy ? (rtl ? "جارٍ الاستبدال…" : "Redeeming…") : tx.redeem}</button></div>
      {loyaltyError && <p className="cashier-error">{loyaltyError}</p>}
      {loyaltyMessage && <p className="cashier-loyalty-success">✓ {loyaltyMessage}</p>}
    </section>
    {error && <p className="cashier-error">{error}</p>}
    <section className="cashier-controls"><div className="cashier-tabs">
      {(["unpaid","paid","all"] as Filter[]).map(value => <button key={value} className={filter === value ? "active" : ""} onClick={() => setFilter(value)}>{value === "all" ? tx.all : value === "paid" ? tx.paid : tx.unpaid}</button>)}
    </div><button className="admin-outline cashier-refresh" onClick={() => void loadOrders()}>{tx.refresh}</button></section>
    {loading ? <p className="kitchen-loading">{tx.loading}</p> : <section className="cashier-list">
      {visible.length === 0 ? <p className="cashier-empty">{tx.empty}</p> : visible.map(order => <article className="cashier-card" key={order.id}>
        <header className="cashier-card-top"><div><div className="cashier-order-num">#{order.order_number}</div><div className="cashier-meta">{order.order_type === "dine_in" ? `${rtl ? "داخل المطعم" : "Dine in"} · ${rtl ? "الطاولة" : "Table"} ${order.table_number || "—"}` : (rtl ? "استلام" : "Pickup")}</div></div><time className="cashier-time">{new Date(order.created_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</time></header>
        <div className="cashier-tags"><span className={`cashier-tag ${order.payment_status}`}>{order.payment_status === "paid" ? tx.confirmed : tx.due}</span><span className="cashier-tag">{tx.kitchenStatus}: {order.status}</span>{order.bill_requested_at && <span className="cashier-tag paid">{tx.billRequested}</span>}</div>
        <p className="cashier-customer">{order.customer_name || tx.customer}</p><p className="cashier-phone">{order.customer_phone === "WAITER" ? (rtl ? "طلب بواسطة النادل" : "Waiter order") : order.customer_phone}</p>
        <div className="cashier-items">{order.items.map(item => <div className="cashier-item" key={item.id}><span>{item.quantity} × {item.item_name_en} <small dir="rtl">{item.item_name_ar}</small>{item.extras.map(extra=><small className="cashier-extra" key={extra.id}>+ {extra.extra_name_en} ×{extra.quantity} · {Number(extra.line_total_sar).toFixed(2)} SAR</small>)}</span><b>{Number(item.discount_percent)>0 ? <><s>{(Number(item.original_unit_price_sar)*Number(item.quantity)).toFixed(2)}</s> {Number(item.line_total_sar).toFixed(2)}</> : Number(item.line_total_sar).toFixed(2)} SAR</b></div>)}</div>
        {order.notes && <p className="kitchen-note">{tx.note}: {order.notes}</p>}
        <footer className="cashier-card-bottom"><span className="cashier-total">{Number(order.total_sar).toFixed(2)} SAR</span>{order.payment_status === "paid" ? <span className="cashier-paid-label">✓ {tx.paidLabel}</span> : <button className="admin-primary" disabled={busyId === order.id} onClick={() => void confirmPayment(order)}>{busyId === order.id ? "Confirming…" : "Confirm payment received"}</button>}</footer>
      </article>)}
    </section>}
  </main>;
}
