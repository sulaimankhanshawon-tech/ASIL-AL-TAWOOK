"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import "../admin/admin.css";

type MenuItem = { id: string; name_en: string; name_ar: string; price_sar: number; image_url: string | null };
type CartLine = { item: MenuItem; quantity: number };
type ActiveOrder = {
  id: string; order_number: number; table_number: string; customer_name: string | null;
  notes: string; status: string; payment_status: string; bill_requested_at: string | null; total_sar: number;
  created_at: string; items: { id: string; item_name_en: string; item_name_ar: string; quantity: number; line_total_sar: number }[];
};

export default function WaiterDashboardPage() {
  const [rtl, setRtl] = useState(false);
  const [sessionToken, setSessionToken] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [checkingPin, setCheckingPin] = useState(false);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<ActiveOrder[]>([]);
  const [tableCount, setTableCount] = useState(4);
  const [table, setTable] = useState("1");
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [targetOrder, setTargetOrder] = useState<ActiveOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [busyOrder, setBusyOrder] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => { setRtl(window.localStorage.getItem("asil-admin-language") === "ar"); }, []);
  const tx = rtl ? {
    title:"لوحة النادل", intro:"إدارة جميع الطاولات والطلبات من جهازك.", tables:"الطاولات", available:"متاحة", occupied:"مشغولة", attention:"جاهزة للتقديم",
    newOrder:"طلب جديد", table:"رقم الطاولة", customer:"اسم العميل (اختياري)", notes:"ملاحظات للمطبخ (اختياري)", menu:"قائمة الطعام", add:"إضافة",
    cart:"الطلب الحالي", emptyCart:"أضف أصنافًا من القائمة", total:"الإجمالي", send:"إرسال الطلب إلى المطبخ", addToOrder:"إضافة الأصناف إلى الطلب",
    activeOrders:"الطلبات النشطة", refresh:"تحديث", loading:"جارٍ تحميل الطلبات…", noOrders:"لا توجد طلبات نشطة.", order:"الطلب", ready:"جاهز", preparing:"قيد التحضير",
    received:"مستلم", accepted:"مقبول", served:"تم التقديم", requestBill:"طلب الفاتورة", billRequested:"تم طلب الفاتورة", markServed:"تأكيد تقديم الطلب", addMore:"إضافة أصناف", paid:"مدفوع", unpaid:"بانتظار الدفع",
    allTables:"كل الطاولات", cancel:"إلغاء", sent:"تم إرسال الطلب بنجاح.", updated:"تم تحديث الطلب.", noMenu:"لا توجد أصناف متاحة حاليًا.", status:"الحالة", quantity:"الكمية",
    open:"فتح طلب", name:"النادل", dashboard:"تسجيل الخروج", phone:"الدخول محمي برمز PIN", kitchen:"المطبخ"
  } : {
    title:"Waiter Dashboard", intro:"Manage every table and order from your phone.", tables:"Tables", available:"Available", occupied:"Occupied", attention:"Ready to serve",
    newOrder:"New order", table:"Table number", customer:"Customer name (optional)", notes:"Kitchen notes (optional)", menu:"Menu", add:"Add",
    cart:"Current order", emptyCart:"Add items from the menu", total:"Total", send:"Send order to kitchen", addToOrder:"Add items to order",
    activeOrders:"Active orders", refresh:"Refresh", loading:"Loading orders…", noOrders:"No active table orders.", order:"Order", ready:"Ready", preparing:"Preparing",
    received:"Received", accepted:"Accepted", served:"Served", requestBill:"Request bill", billRequested:"Bill requested", markServed:"Confirm order served", addMore:"Add items", paid:"Paid", unpaid:"Awaiting payment",
    allTables:"All tables", cancel:"Cancel", sent:"Order sent successfully.", updated:"Order updated.", noMenu:"No available menu items right now.", status:"Status",
    quantity:"Quantity", open:"Open order", name:"Waiter", dashboard:"Sign out", phone:"PIN protected access", kitchen:"Kitchen"
  };

  const load = useCallback(async () => {
    if (!supabase) { setError("Supabase connection is unavailable."); setLoading(false); return; }
    const [menuResult, orderResult, tableResult] = await Promise.all([
      supabase.from("menu_items").select("id,name_en,name_ar,price_sar,image_url").eq("is_available", true).order("sort_order").order("name_en"),
      supabase.rpc("staff_waiter_get_orders", { p_token: sessionToken }),
      supabase.from("restaurant_table_settings").select("table_count").eq("id", true).maybeSingle()
    ]);
    if (menuResult.error || orderResult.error || tableResult.error) {
      setError(menuResult.error?.message || orderResult.error?.message || tableResult.error?.message || "Could not load waiter data.");
      setLoading(false); return;
    }
    setMenu((menuResult.data || []) as MenuItem[]);
    setOrders((orderResult.data || []) as ActiveOrder[]);
    const configuredCount = Number(tableResult.data?.table_count || 4);
    setTableCount(Math.max(1, Math.min(100, configuredCount)));
    setTable(current => Number(current) > configuredCount ? "1" : current);
    setError("");
    setLoading(false);
  }, [sessionToken]);

  useEffect(() => {
    if (!unlocked) return;
    void load();
    const timer = window.setInterval(() => { void load(); }, 10000);
    const channel = supabase?.channel("asil-waiter-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "restaurant_orders" }, () => { void load(); })
      .subscribe();
    return () => { window.clearInterval(timer); if (channel) void supabase?.removeChannel(channel); };
  }, [load, unlocked]);

  const tables = useMemo(() => Array.from({ length: tableCount }, (_, i) => String(i + 1)).map(number => {
    const tableOrders = orders.filter(order => order.table_number === number);
    return { number, occupied: tableOrders.length > 0, ready: tableOrders.some(order => order.status === "ready"), count: tableOrders.length };
  }), [orders, tableCount]);
  const cartTotal = cart.reduce((sum, line) => sum + Number(line.item.price_sar) * line.quantity, 0);

  function addItem(item: MenuItem) {
    setCart(current => {
      const found = current.find(line => line.item.id === item.id);
      return found ? current.map(line => line.item.id === item.id ? { ...line, quantity: line.quantity + 1 } : line) : [...current, { item, quantity: 1 }];
    });
  }
  function changeQty(id: string, delta: number) {
    setCart(current => current.map(line => line.item.id === id ? { ...line, quantity: line.quantity + delta } : line).filter(line => line.quantity > 0));
  }
  function startNewOrder(tableNumber: string) {
    setTable(tableNumber); setTargetOrder(null); setCart([]); setCustomerName(""); setNotes(""); setMessage(""); setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function startAddItems(order: ActiveOrder) {
    setTargetOrder(order); setTable(order.table_number); setCart([]); setCustomerName(order.customer_name || ""); setNotes(""); setMessage(""); setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function submitCart() {
    if (!supabase || !cart.length || busy) return;
    setBusy(true); setError(""); setMessage("");
    const items = cart.map(line => ({ menu_item_id: line.item.id, quantity: line.quantity }));
    const result = targetOrder
      ? await supabase.rpc("staff_waiter_add_items", { p_token: sessionToken, p_order_id: targetOrder.id, p_items: items })
      : await supabase.rpc("staff_waiter_create_order", { p_token: sessionToken, p_table_number: table, p_items: items, p_customer_name: customerName, p_notes: notes });
    setBusy(false);
    if (result.error) { setError(result.error.message); return; }
    setMessage(targetOrder ? tx.updated : tx.sent);
    setCart([]); setTargetOrder(null); setCustomerName(""); setNotes("");
    await load();
  }
  async function markServed(order: ActiveOrder) {
    if (!supabase || busyOrder) return;
    setBusyOrder(order.id); setError(""); setMessage("");
    const { error: actionError } = await supabase.rpc("staff_waiter_mark_served", { p_token: sessionToken, p_order_id: order.id });
    setBusyOrder("");
    if (actionError) { setError(actionError.message); return; }
    setMessage(tx.served); await load();
  }
  async function requestBill(order: ActiveOrder) {
    if (!supabase || busyOrder || order.bill_requested_at) return;
    setBusyOrder(order.id); setError(""); setMessage("");
    const { error: billError } = await supabase.rpc("staff_waiter_request_bill", { p_token: sessionToken, p_order_id: order.id });
    setBusyOrder("");
    if (billError) { setError(billError.message); return; }
    setMessage(tx.billRequested); await load();
  }

  async function unlockDashboard() {
    if (!supabase || !/^\d{4}$/.test(pinInput) || checkingPin) return;
    setCheckingPin(true); setError("");
    const { data, error: pinError } = await supabase.rpc("staff_open_session", { p_role: "waiter", p_pin: pinInput });
    setCheckingPin(false);
    if (pinError || !Array.isArray(data) || !data[0]?.session_token) { setError(pinError?.message || "Incorrect PIN. Please try again."); return; }
    setSessionToken(data[0].session_token); setUnlocked(true); setPinInput("");
  }

  const statusText = (status: string) => status === "ready" ? tx.ready : status === "preparing" ? tx.preparing : status === "accepted" ? tx.accepted : tx.received;

  if (!unlocked) return <main className="waiter-page" dir="ltr"><section style={{maxWidth:420,margin:"12vh auto",padding:28,background:"#fff",borderRadius:18,textAlign:"center",boxShadow:"0 12px 40px rgba(0,0,0,.10)"}}><div style={{fontSize:28,fontWeight:800,color:"#17452F"}}>ASIL AL TAWOOK</div><h1 style={{color:"#17452F"}}>Waiter Access</h1><p>Enter your 4-digit PIN to continue.</p><form onSubmit={e=>{e.preventDefault();void unlockDashboard();}}><input aria-label="4-digit PIN" inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={pinInput} onChange={e=>setPinInput(e.target.value.replace(/\D/g,"").slice(0,4))} style={{width:"100%",padding:16,fontSize:26,textAlign:"center",letterSpacing:12,border:"1px solid #b7c9b1",borderRadius:10}}/><button className="admin-primary" disabled={pinInput.length!==4||checkingPin} style={{width:"100%",marginTop:16}}>{checkingPin?"Checking…":"Enter dashboard"}</button></form>{error&&<p className="admin-error">{error}</p>}</section></main>;

  return <main className={`waiter-page${rtl ? " admin-rtl" : ""}`} dir={rtl ? "rtl" : "ltr"}>
    <header className="admin-topbar waiter-topbar">
      <a className="admin-logo" href="/">A<span>.</span></a>
      <div><b>ASIL AL TAWOOK</b><small>{tx.title} · {tx.phone}</small></div>
      <button className="admin-outline" onClick={async () => { if (supabase && sessionToken) await supabase.rpc("staff_close_session", { p_token: sessionToken }); setSessionToken(""); setUnlocked(false); setOrders([]); }}>{tx.dashboard}</button>
      <button className="admin-outline admin-language-toggle" onClick={() => { const next = !rtl; setRtl(next); window.localStorage.setItem("asil-admin-language", next ? "ar" : "en"); }}>{rtl ? "English" : "العربية"}</button>
    </header>

    <section className="waiter-hero">
      <div><p className="admin-kicker">ASIL AL TAWOOK · {rtl ? "خدمة الطاولات" : "TABLE SERVICE"}</p><h1>{tx.title}</h1><p>{tx.intro}</p></div>
      <button className="admin-outline" onClick={() => void load()}>{tx.refresh}</button>
    </section>
    {(error || message) && <p className={error ? "admin-error waiter-alert" : "admin-success waiter-alert"}>{error || message}</p>}

    <section className="waiter-table-section">
      <div className="waiter-section-head"><h2>{tx.tables}</h2><div className="waiter-legend"><span><i className="available"/> {tx.available}</span><span><i className="occupied"/> {tx.occupied}</span><span><i className="ready"/> {tx.attention}</span></div></div>
      <div className="waiter-table-grid">{tables.map(item => <button key={item.number} className={`waiter-table-tile ${item.ready ? "is-ready" : item.occupied ? "is-occupied" : "is-available"}`} onClick={() => startNewOrder(item.number)}><b>{item.number}</b><span>{item.ready ? tx.ready : item.occupied ? tx.occupied : tx.available}</span>{item.count > 0 && <small>{item.count} {tx.order}</small>}</button>)}</div>
    </section>

    <section className="waiter-workspace">
      <div className="waiter-order-builder">
        <div className="waiter-section-head"><h2>{targetOrder ? tx.addToOrder : tx.newOrder} · {tx.table} {table}</h2>{targetOrder && <button className="admin-text-button" onClick={() => { setTargetOrder(null); setCart([]); }}>{tx.cancel}</button>}</div>
        {!targetOrder && <div className="waiter-fields"><label>{tx.table}<select value={table} onChange={e => setTable(e.target.value)}>{tables.map(t => <option key={t.number} value={t.number}>{t.number}</option>)}</select></label><label>{tx.customer}<input value={customerName} onChange={e => setCustomerName(e.target.value)} /></label><label>{tx.notes}<input value={notes} onChange={e => setNotes(e.target.value)} /></label></div>}
        <h3>{tx.menu}</h3>
        <div className="waiter-menu-grid">{menu.map(item => <article className="waiter-menu-item" key={item.id}>{item.image_url ? <img src={item.image_url} alt={rtl ? item.name_ar : item.name_en}/> : <div className="waiter-menu-placeholder">A.</div>}<div><b>{rtl ? item.name_ar : item.name_en}</b><small>{Number(item.price_sar).toFixed(2)} SAR</small></div><button className="admin-primary" onClick={() => addItem(item)}>{tx.add}</button></article>)}</div>
        {!menu.length && <p className="waiter-empty">{tx.noMenu}</p>}
      </div>
      <aside className="waiter-cart-panel">
        <h2>{tx.cart}</h2>
        {!cart.length ? <p className="waiter-empty">{tx.emptyCart}</p> : cart.map(line => <div className="waiter-cart-line" key={line.item.id}><div><b>{rtl ? line.item.name_ar : line.item.name_en}</b><small>{(Number(line.item.price_sar) * line.quantity).toFixed(2)} SAR</small></div><div className="waiter-qty"><button onClick={() => changeQty(line.item.id, -1)}>−</button><b>{line.quantity}</b><button onClick={() => changeQty(line.item.id, 1)}>+</button></div></div>)}
        <div className="waiter-cart-total"><span>{tx.total}</span><b>{cartTotal.toFixed(2)} SAR</b></div>
        <button className="admin-primary waiter-submit" disabled={!cart.length || busy} onClick={() => void submitCart()}>{busy ? (rtl ? "جارٍ الإرسال…" : "Sending…") : targetOrder ? tx.addToOrder : tx.send}</button>
      </aside>
    </section>

    <section className="waiter-active-section">
      <div className="waiter-section-head"><h2>{tx.activeOrders}</h2><span>{orders.length}</span></div>
      {loading ? <p className="waiter-empty">{tx.loading}</p> : !orders.length ? <p className="waiter-empty">{tx.noOrders}</p> : <div className="waiter-active-grid">{orders.map(order => <article className={`waiter-order-card ${order.status === "ready" ? "is-ready" : ""}`} key={order.id}>
        <header><div><b>#{order.order_number}</b><strong>{tx.table} {order.table_number}</strong></div><span className={`waiter-status status-${order.status}`}>{statusText(order.status)}</span></header>
        {order.customer_name && <p className="waiter-customer">{order.customer_name}</p>}
        <div className="waiter-order-items">{order.items.map(item => <div key={item.id}><span>{item.quantity} × {rtl ? item.item_name_ar : item.item_name_en}</span><b>{Number(item.line_total_sar).toFixed(2)}</b></div>)}</div>
        {order.notes && <p className="waiter-order-note">{order.notes}</p>}
        <footer><b>{Number(order.total_sar).toFixed(2)} SAR</b><span>{order.payment_status === "paid" ? tx.paid : tx.unpaid}</span></footer>
        <div className="waiter-order-actions">
          {order.payment_status === "unpaid" && !order.bill_requested_at && <button className="admin-outline" disabled={busyOrder === order.id} onClick={() => void requestBill(order)}>{tx.requestBill}</button>}
          {order.bill_requested_at && <span className="waiter-bill-requested">✓ {tx.billRequested}</span>}
          {order.payment_status === "unpaid" && order.status !== "ready" && <button className="admin-outline" onClick={() => startAddItems(order)}>{tx.addMore}</button>}
          {order.status === "ready" && <button className="admin-primary" disabled={busyOrder === order.id} onClick={() => void markServed(order)}>{busyOrder === order.id ? (rtl ? "جارٍ الحفظ…" : "Saving…") : tx.markServed}</button>}
        </div>
      </article>)}</div>}
    </section>
  </main>;
}
