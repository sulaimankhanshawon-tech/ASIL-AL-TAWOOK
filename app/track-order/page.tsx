"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { createBrowserPushSubscription } from "@/lib/push";
import "./tracking.css";

type CustomerNotice = {
  id: string; event_key: string; title_en: string; title_ar: string;
  body_en: string; body_ar: string; created_at: string;
};
type TrackedOrder = {
  order_number: number; order_type: "dine_in" | "pickup"; table_number: string | null;
  status: "received" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
  payment_status: string; total_sar: number; created_at: string;
  items: { name_en: string; name_ar: string; quantity: number }[];
};

const steps = [
  { key: "received", en: "Received", ar: "تم استلام الطلب", note: "Your order has reached our team.", noteAr: "وصل طلبك إلى فريقنا." },
  { key: "accepted", en: "Accepted", ar: "تم قبول الطلب", note: "Our team has accepted your order.", noteAr: "تم قبول طلبك من فريقنا." },
  { key: "preparing", en: "Preparing", ar: "قيد التحضير", note: "Freshly preparing your order.", noteAr: "يجري تحضير طلبك الآن." },
  { key: "ready", en: "Ready", ar: "جاهز", note: "Your order is ready.", noteAr: "طلبك جاهز للاستلام." },
  { key: "completed", en: "Completed", ar: "مكتمل", note: "Thank you for choosing us.", noteAr: "شكراً لاختياركم أصيل الطاووق." },
];

export default function TrackOrderPage() {
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [notifications, setNotifications] = useState<CustomerNotice[]>([]);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">("default");
  const [pushStatus, setPushStatus] = useState("");
  const [locale, setLocale] = useState<"en" | "ar">("en");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const rtl = locale === "ar";

  useEffect(() => {
    if ("Notification" in window) setNotificationPermission(Notification.permission);
    else setNotificationPermission("unsupported");
    const value = new URLSearchParams(window.location.search).get("order");
    if (value && /^\d+$/.test(value)) setOrderNumber(value);
  }, []);

  const lookup = useCallback(async (quiet = false) => {
    if (!supabase || !/^\d+$/.test(orderNumber) || phone.replace(/\D/g, "").length < 9) {
      if (!quiet) setError(rtl ? "يرجى إدخال رقم الطلب ورقم جوال صحيح." : "Enter your order number and a valid mobile number.");
      return;
    }
    if (!quiet) { setLoading(true); setError(""); }
    const { data, error: lookupError } = await supabase.rpc("track_restaurant_order", {
      p_order_number: Number(orderNumber), p_customer_phone: phone
    });
    if (lookupError) {
      if (!quiet) setError(rtl ? "تعذر تحميل الطلب. حاول مرة أخرى." : "Could not load your order. Please try again.");
    } else if (!data) {
      if (!quiet) { setOrder(null); setNotifications([]); setError(rtl ? "لم يتم العثور على طلب بهذه البيانات." : "No order matched those details."); }
    } else {
      setOrder(data as TrackedOrder);
      const { data: noticeData, error: noticeError } = await supabase.rpc("get_customer_order_notifications", {
        p_order_number: Number(orderNumber), p_customer_phone: phone
      });
      if (!noticeError && Array.isArray(noticeData)) {
        const next = noticeData as CustomerNotice[];
        setNotifications(current => {
          const known = new Set(current.map(item => item.id));
          const fresh = next.filter(item => !known.has(item.id));
          if (quiet && fresh.length && "Notification" in window && Notification.permission === "granted") {
            const latest = fresh[0];
            try {
              new Notification(rtl ? latest.title_ar : latest.title_en, {
                body: rtl ? latest.body_ar : latest.body_en, tag: latest.id
              });
            } catch { /* Browser may suppress notifications. */ }
          }
          return next;
        });
      }
      if (!quiet) setError("");
    }
    if (!quiet) setLoading(false);
  }, [orderNumber, phone, rtl]);

  useEffect(() => {
    if (!order) return;
    const timer = window.setInterval(() => { void lookup(true); }, 10000);
    return () => window.clearInterval(timer);
  }, [order, lookup]);

  async function enableCustomerPush() {
    if (!supabase || !order) return;
    setPushStatus(rtl ? "جارٍ التفعيل…" : "Enabling…");
    try {
      const subscription = await createBrowserPushSubscription();
      const keys = subscription.keys;
      if (!subscription.endpoint || !keys?.p256dh || !keys?.auth) throw new Error("Browser did not return a complete push subscription.");
      const { error: saveError } = await supabase.rpc("save_customer_push_subscription", {
        p_order_number: Number(orderNumber), p_customer_phone: phone,
        p_endpoint: subscription.endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth
      });
      if (saveError) throw saveError;
      setNotificationPermission("granted");
      setPushStatus(rtl ? "تم تفعيل إشعارات الهاتف لهذا الطلب." : "Background phone notifications enabled for this order.");
    } catch (e) {
      setPushStatus(e instanceof Error ? e.message : "Could not enable phone notifications.");
    }
  }

  const currentIndex = order ? steps.findIndex(step => step.key === order.status) : -1;
  const statusText = order?.status === "cancelled"
    ? (rtl ? "تم إلغاء الطلب" : "Order cancelled")
    : (currentIndex >= 0 ? (rtl ? steps[currentIndex].ar : steps[currentIndex].en) : "");

  return <main className="tracking-page" dir={rtl ? "rtl" : "ltr"}>
    <header className="tracking-header">
      <a href="/" className="tracking-brand"><span>A.</span><b>ASIL AL TAWOOK<small>أصيل الطاووق</small></b></a>
      <button onClick={() => setLocale(rtl ? "en" : "ar")}>{rtl ? "English" : "العربية"}</button>
    </header>
    <section className="tracking-hero"><span>ASIL AL TAWOOK · ORDER SERVICE</span><h1>{rtl ? "تتبع طلبك" : "Track your order"}</h1><p>{rtl ? "أدخل رقم الطلب ورقم الجوال لمتابعة حالة طلبك مباشرة." : "Enter your order number and mobile number to see live updates."}</p></section>
    <section className="tracking-content">
      <form className="tracking-form" onSubmit={e => { e.preventDefault(); void lookup(); }}>
        <label>{rtl ? "رقم الطلب" : "Order number"}<input inputMode="numeric" value={orderNumber} onChange={e => setOrderNumber(e.target.value.replace(/\D/g, ""))} placeholder="e.g. 1024" required /></label>
        <label>{rtl ? "رقم الجوال المستخدم عند الطلب" : "Mobile number used for the order"}<input inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="05XXXXXXXX" required /></label>
        {error && <p className="tracking-error">{error}</p>}
        <button type="submit" disabled={loading}>{loading ? (rtl ? "جاري البحث…" : "Checking…") : (rtl ? "عرض حالة الطلب" : "Track order")}</button>
      </form>
      {order && <article className="tracking-result">
        <div className="tracking-result-head"><div><small>{rtl ? "رقم الطلب" : "ORDER NUMBER"}</small><h2>#{order.order_number}</h2></div><span className={order.status === "cancelled" ? "status-cancelled" : "status-live"}>{statusText}</span></div>
        <p className="tracking-type">{order.order_type === "dine_in" ? (rtl ? `تناول الطعام · الطاولة ${order.table_number || "—"}` : `Dine in · Table ${order.table_number || "—"}`) : (rtl ? "استلام من المطعم" : "Pickup")}</p>
        {order.status === "cancelled" ? <p className="tracking-cancelled">{rtl ? "يرجى التواصل مع المطعم للمساعدة." : "Please contact the restaurant for assistance."}</p> : <div className="tracking-progress">{steps.map((step,index)=><div className={index <= currentIndex ? "tracking-step done" : "tracking-step"} key={step.key}><span className="tracking-dot">{index < currentIndex ? "✓" : index + 1}</span><div><b>{rtl ? step.ar : step.en}</b><small>{rtl ? step.noteAr : step.note}</small></div></div>)}</div>}
        <section className="tracking-notifications">
          <div className="tracking-notifications-head"><div><h3>{rtl ? "إشعارات الطلب" : "Order notifications"}</h3><p>{rtl ? "آخر تحديثات طلبك" : "Updates linked securely to this order and mobile number."}</p></div>
            {<button type="button" onClick={() => void enableCustomerPush()}>{rtl ? "تفعيل إشعارات الهاتف" : "Enable phone notifications"}</button>}
            {notificationPermission === "denied" && <small>{rtl ? "التنبيهات محظورة من إعدادات المتصفح." : "Notifications are blocked in browser settings."}</small>}
          </div>
          {pushStatus && <p className="tracking-push-status">{pushStatus}</p>}\n          {notifications.length === 0 ? <p className="tracking-no-notifications">{rtl ? "ستظهر تحديثات طلبك هنا." : "Order updates will appear here."}</p> : notifications.map(n => <article className="tracking-notification" key={n.id}><span>✓</span><div><b>{rtl ? n.title_ar : n.title_en}</b><p>{rtl ? n.body_ar : n.body_en}</p><time>{new Date(n.created_at).toLocaleString(rtl ? "ar-SA" : "en-SA", { dateStyle: "medium", timeStyle: "short" })}</time></div></article>)}
        </section>
        <div className="tracking-items"><h3>{rtl ? "تفاصيل الطلب" : "Order details"}</h3>{order.items.map((item,index)=><div key={index}><span>{item.quantity} × {rtl ? item.name_ar : item.name_en}</span></div>)}</div>
        <footer className="tracking-total"><span>{rtl ? "الإجمالي" : "Total"}</span><b>{Number(order.total_sar).toFixed(2)} {rtl ? "ر.س" : "SAR"}</b></footer>
        <p className="tracking-refresh">{rtl ? "يتم تحديث الحالة والإشعارات تلقائياً كل 10 ثوانٍ." : "Order status and notifications refresh automatically every 10 seconds."}</p>
      </article>}
    </section>
    <footer className="tracking-footer">ASIL AL TAWOOK · JEDDAH</footer>
  </main>;
}
