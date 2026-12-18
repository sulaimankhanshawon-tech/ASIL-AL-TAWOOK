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
type OrderItem = { id: string; order_id: string; item_name_en: string; item_name_ar: string; quantity: number };
type KitchenOrder = Order & { items: OrderItem[] };

const lanes = [
  { key: "received", title: "New orders", next: "accepted", action: "Accept order" },
  { key: "accepted", title: "Accepted", next: "preparing", action: "Start preparing" },
  { key: "preparing", title: "Preparing", next: "ready", action: "Mark ready" },
  { key: "ready", title: "Ready for collection", next: "completed", action: "Complete order" },
];

export default function KitchenDisplayPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const loadOrders = useCallback(async () => {
    if (!supabase) { setError("Supabase environment variables are missing."); setLoading(false); return; }
    const [orderResult, itemResult] = await Promise.all([
      supabase.from("restaurant_orders").select("id,order_number,order_type,table_number,customer_name,customer_phone,notes,status,total_sar,created_at").not("status", "in", '("completed","cancelled")').order("created_at", { ascending: true }),
      supabase.from("restaurant_order_items").select("id,order_id,item_name_en,item_name_ar,quantity")
    ]);
    if (orderResult.error || itemResult.error) {
      setError(orderResult.error?.message || itemResult.error?.message || "Could not load kitchen orders.");
      setLoading(false); return;
    }
    const items = (itemResult.data || []) as OrderItem[];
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

  return <main className="kitchen-page">
    <header className="admin-topbar"><a className="admin-logo" href="/">A<span>.</span></a><div><b>ASIL AL TAWOOK</b><small>Kitchen display · شاشة المطبخ</small></div><a className="admin-outline admin-link-button" href="/admin">Admin dashboard</a></header>
    <section className="kitchen-toolbar"><div><p className="admin-kicker">LIVE ORDER CONTROL</p><h1>Kitchen display</h1><p>Incoming orders update automatically. Keep this screen open in the kitchen.</p></div><div className="kitchen-actions"><button className="admin-outline" onClick={() => void loadOrders()}>Refresh</button><span className="admin-muted">Live · 12 sec backup refresh</span></div></section>
    {error && <p className="kitchen-error">{error}</p>}
    {loading ? <p className="kitchen-loading">Loading kitchen orders…</p> : <section className="kitchen-board">
      {lanes.map(lane => {
        const laneOrders = orders.filter(order => order.status === lane.key);
        return <section className="kitchen-lane" key={lane.key}>
          <header className="kitchen-lane-head"><h2>{lane.title}</h2><span>{laneOrders.length}</span></header>
          {laneOrders.length === 0 ? <p className="kitchen-empty">No orders here</p> : laneOrders.map(order => <article className="kitchen-order" key={order.id}>
            <div className="kitchen-order-top"><div><div className="kitchen-order-number">#{order.order_number}</div><div className="kitchen-order-type">{order.order_type === "dine_in" ? `Dine in · Table ${order.table_number || "—"}` : "Pickup"}</div></div><time className="kitchen-order-time">{new Date(order.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></div>
            <p className="kitchen-customer">{order.customer_name || "Customer"} · {order.customer_phone}</p>
            <div className="kitchen-items">{order.items.map(item => <div className="kitchen-item" key={item.id}><span className="kitchen-qty">×{item.quantity}</span><span className="kitchen-item-names"><b>{item.item_name_en}</b><small dir="rtl">{item.item_name_ar}</small></span></div>)}</div>
            {order.notes && <p className="kitchen-note">Note: {order.notes}</p>}
            <footer className="kitchen-order-footer"><span className="kitchen-total">{Number(order.total_sar).toFixed(2)} SAR</span><button className="admin-primary" disabled={busyId === order.id} onClick={() => void updateStatus(order, lane.next)}>{busyId === order.id ? "Updating…" : lane.action}</button></footer>
          </article>)}
        </section>;
      })}
    </section>}
  </main>;
}
