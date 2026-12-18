"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import "./tracking.css";

type TrackedOrder = {
  order_number: number;
  order_type: "dine_in" | "pickup";
  table_number: string | null;
  status: "received" | "accepted" | "preparing" | "ready" | "completed" | "cancelled";
  payment_status: string;
  total_sar: number;
  created_at: string;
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
  const params = useSearchParams();
  const [orderNumber, setOrderNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [locale, setLocale] = useState<"en" | "ar">("en");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const rtl = locale === "ar";

  useEffect(() => {
    const value = params.get("order");
    if (value && /^\d+$/.test(value)) setOrderNumber(value);
  }, [params]);

  const lookup = useCallback(async (quiet = false) => {
    if (!supabase || !/^\d+$/.test(orderNumber) || phone.replace(/\D/g, "").length < 9) {
      if (!quiet) setError(rtl ? "يرجى إدخال رقم الطلب ورقم جوال صحيح." : "Enter your order number and a valid mobile number.");
      return;
    }
    if (!quiet) { setLoading(true); setError(""); }
    const { data, error: lookupError } = await supabase.rpc("track_restaurant_order", {
      p_order_number: Number(orderNumber),
      p_customer_phone: phone
    });
    if (lookupError) {
      if (!quiet) setError(rtl ? "تعذر تحميل الطلب. حاول مرة أخرى." : "Could not load your order. Please try again.");
    } else if (!data) {
      if (!quiet) { setOrder(null); setError(rtl ? "لم يتم العثور على طلب بهذه البيانات." : "No order matched those details."); }
    } else {
      setOrder(data as TrackedOrder);
      if (!quiet) setError("");
    }
    if (!quiet) setLoading(false);
  }, [orderNumber, phone, rtl]);

  useEffect(() => {
    if (!order) return;
    const timer = window.setInterval(() => { void lookup(true); }, 10000);
    return () => window.clearInterval(timer);
  }, [order, lookup]);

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
        <div className="tracking-items"><h3>{rtl ? "تفاصيل الطلب" : "Order details"}</h3>{order.items.map((item,index)=><div key={index}><span>{item.quantity} × {rtl ? item.name_ar : item.name_en}</span></div>)}</div>
        <footer className="tracking-total"><span>{rtl ? "الإجمالي" : "Total"}</span><b>{Number(order.total_sar).toFixed(2)} {rtl ? "ر.س" : "SAR"}</b></footer>
        <p className="tracking-refresh">{rtl ? "يتم تحديث الحالة تلقائياً كل 10 ثوانٍ." : "Status refreshes automatically every 10 seconds."}</p>
      </article>}
    </section>
    <footer className="tracking-footer">ASIL AL TAWOOK · JEDDAH</footer>
  </main>;
}
