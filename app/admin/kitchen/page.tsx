"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import "../admin.css";

type Order = {
  id: string; order_number: number; order_type: "dine_in" | "pickup";
  table_number: string | null; customer_name: string | null; customer_phone: string;
  notes: string; status: string; total_sar: number; created_at: string;
};
type ExtraSnapshot = {id:string;order_item_id:string;extra_name_en:string;extra_name_ar:string;quantity:number;line_total_sar:number};
type OrderItem = { id: string; order_id: string; item_name_en: string; item_name_ar: string; quantity: number; extras:ExtraSnapshot[] };
type KitchenOrder = Order & { items: OrderItem[] };

const lanes = [
  { key: "received", title: "New orders", next: "accepted", action: "Accept order" },
  { key: "accepted", title: "Accepted", next: "preparing", action: "Start preparing" },
  { key: "preparing", title: "Preparing", next: "ready", action: "Mark ready" },
  { key: "ready", title: "Ready for collection", next: "completed", action: "Complete order" },
];

export default function KitchenDisplayPage() {
  const router = useRouter();
  const [rtl, setRtl] = useState(false);
  useEffect(() => { setRtl(window.localStorage.getItem("asil-admin-language") === "ar"); }, []);
  const tx = rtl ? { dashboard:"لوحة التحكم", live:"الطلبات المباشرة", title:"شاشة المطبخ", intro:"تظهر الطلبات الجديدة تلقائيًا. اترك هذه الشاشة مفتوحة في المطبخ.", refresh:"تحديث", backup:"تحديث احتياطي كل 12 ثانية", loading:"جارٍ تحميل طلبات المطبخ…", newOrders:"طلبات جديدة", accepted:"مقبول", preparing:"قيد التحضير", ready:"جاهز للاستلام", empty:"لا توجد طلبات هنا", accept:"قبول الطلب", start:"بدء التحضير", markReady:"تحديد كجاهز", complete:"إكمال الطلب", updating:"جارٍ التحديث…", dine:"داخل المطعم", pickup:"استلام", customer:"العميل", note:"ملاحظة" } : { dashboard:"Admin dashboard", live:"LIVE ORDER CONTROL", title:"Kitchen display", intro:"Incoming orders update automatically. Keep this screen open in the kitchen.", refresh:"Refresh", backup:"Backup refresh every 12 seconds", loading:"Loading kitchen orders…", newOrders:"New orders", accepted:"Accepted", preparing:"Preparing", ready:"Ready for collection", empty:"No orders here", accept:"Accept order", start:"Start preparing", markReady:"Mark ready", complete:"Complete order", updating:"Updating…", dine:"Dine in", pickup:"Pickup", customer:"Customer", note:"Note" };
  const lanes = [{ key:"received", title:tx.newOrders, next:"accepted", action:tx.accept }, { key:"accepted", title:tx.accepted, next:"preparing", action:tx.start }, { key:"preparing", title:tx.preparing, next:"ready", action:tx.markReady }, { key:"ready", title:tx.ready, next:"completed", action:tx.complete }];
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const loadOrders = useCallback(async () => {
    if (!supabase) { setError("Supabase environment variables are missing."); setLoading(false); return; }
    const [orderResult, itemResult, extrasResult] = await Promise.all([
      supabase.from("restaurant_orders").select("id,order_number,order_type,table_number,customer_name,customer_phone,notes,status,total_sar,created_at").not("status", "in", '("completed","cancelled")').order("created_at", { ascending: true }),
      supabase.from("restaurant_order_items").select("id,order_id,item_name_en,item_name_ar,quantity"),
      supabase.from("restaurant_order_item_extras").select("id,order_item_id,extra_name_en,extra_name_ar,quantity,line_total_sar")
    ]);
    if (orderResult.error || itemResult.error || extrasResult.error) {
      setError(orderResult.error?.message || itemResult.error?.message || extrasResult.error?.message || "Could not load kitchen orders.");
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
    const channel = supabase?.channel("asil-kitchen-orders")
      .on("postgres_changes", { event: "*", schema: "public", table: "restaurant_orders" }, () => { if (active) void loadOrders(); })
      .subscribe();
    const poll = window.setInterval(() => { if (active) void loadOrders(); }, 12000);
    const { data: listener } = supabase?.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace("/admin/login");
    }) || { data: { subscription: { unsubscribe: () => {} } } };
    return () => { active = false; window.clearInterval(poll); listener.subscription.unsubscribe(); if (channel) void supabase?.removeChannel(channel); };
  }, [router, loadOrders]);

  async function updateStatus(order: KitchenOrder, next: string) {
    if (!supabase) return;
    setBusyId(order.id); setError("");
    const { error: updateError } = await supabase.rpc("admin_update_order_status", { p_order_id: order.id, p_new_status: next });
    setBusyId("");
    if (updateError) { setError(updateError.message); return; }
    await loadOrders();
  }

  return <main className={`kitchen-page${rtl ? " admin-rtl" : ""}`} dir={rtl ? "rtl" : "ltr"}>
    <header className="admin-topbar"><a className="admin-logo" href="/">A<span>.</span></a><div><b>ASIL AL TAWOOK</b><small>Kitchen display · شاشة المطبخ</small></div><a className="admin-outline admin-link-button" href="/admin">{tx.dashboard}</a><button className="admin-outline admin-language-toggle" onClick={() => { const next = !rtl; setRtl(next); window.localStorage.setItem("asil-admin-language", next ? "ar" : "en"); }}>{rtl ? "English" : "العربية"}</button></header>
    <section className="kitchen-toolbar"><div><p className="admin-kicker">{tx.live}</p><h1>{tx.title}</h1><p>{tx.intro}</p></div><div className="kitchen-actions"><button className="admin-outline" onClick={() => void loadOrders()}>{tx.refresh}</button><span className="admin-muted">{tx.backup}</span></div></section>
    {error && <p className="kitchen-error">{error}</p>}
    {loading ? <p className="kitchen-loading">{tx.loading}</p> : <section className="kitchen-board">
      {lanes.map(lane => {
        const laneOrders = orders.filter(order => order.status === lane.key);
        return <section className="kitchen-lane" key={lane.key}>
          <header className="kitchen-lane-head"><h2>{lane.title}</h2><span>{laneOrders.length}</span></header>
          {laneOrders.length === 0 ? <p className="kitchen-empty">{tx.empty}</p> : laneOrders.map(order => <article className="kitchen-order" key={order.id}>
            <div className="kitchen-order-top"><div><div className="kitchen-order-number">#{order.order_number}</div><div className="kitchen-order-type">{order.order_type === "dine_in" ? `${tx.dine} · Table ${order.table_number || "—"}` : tx.pickup}</div></div><time className="kitchen-order-time">{new Date(order.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></div>
            <p className="kitchen-customer">{order.customer_name || tx.customer} · {order.customer_phone}</p>
            <div className="kitchen-items">{order.items.map(item => <div className="kitchen-item" key={item.id}><span className="kitchen-qty">×{item.quantity}</span><span className="kitchen-item-names"><b>{item.item_name_en}</b><small dir="rtl">{item.item_name_ar}</small>{item.extras.map(extra=><small className="kitchen-extra" key={extra.id}>↳ {extra.extra_name_en} ×{extra.quantity}</small>)}</span></div>)}</div>
            {order.notes && <p className="kitchen-note">{tx.note}: {order.notes}</p>}
            <footer className="kitchen-order-footer"><span className="kitchen-total">{Number(order.total_sar).toFixed(2)} SAR</span><button className="admin-primary" disabled={busyId === order.id} onClick={() => void updateStatus(order, lane.next)}>{busyId === order.id ? tx.updating : lane.action}</button></footer>
          </article>)}
        </section>;
      })}
    </section>}
  </main>;
}
