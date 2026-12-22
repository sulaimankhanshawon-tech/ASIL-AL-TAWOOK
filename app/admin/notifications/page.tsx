"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { createBrowserPushSubscription } from "@/lib/push";
import "../admin.css";

type Notice = {
  id: string; order_number: number; event_key: string;
  title_en: string; title_ar: string; body_en: string; body_ar: string;
  created_at: string; read_at: string | null;
};

export default function AdminNotificationsPage() {
  const router = useRouter();
  const [notices, setNotices] = useState<Notice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [pushStatus, setPushStatus] = useState("");
  const [rtl, setRtl] = useState(false);
  useEffect(() => { setRtl(typeof window !== "undefined" && window.localStorage.getItem("asil-admin-language") === "ar"); }, []);
  const toggleLanguage = () => setRtl(current => { const next = !current; window.localStorage.setItem("asil-admin-language", next ? "ar" : "en"); return next; });

  const load = useCallback(async () => {
    if (!supabase) { setError((rtl ? "متغيرات Supabase غير متوفرة." : "Supabase environment variables are missing.")); setLoading(false); return; }
    const { data, error: queryError } = await supabase.from("restaurant_notifications")
      .select("id,order_number,event_key,title_en,title_ar,body_en,body_ar,created_at,read_at")
      .eq("audience", "staff").order("created_at", { ascending: false }).limit(100);
    if (queryError) setError(queryError.message);
    else { setNotices((data || []) as Notice[]); setError(""); }
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    if (typeof window !== "undefined" && "Notification" in window) setPermission(Notification.permission);
    else setPermission("unsupported");
    async function init() {
      if (!supabase) { setLoading(false); setError("Supabase environment variables are missing."); return; }
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.replace("/admin/login"); return; }
      const { data: isAdmin, error: roleError } = await supabase.rpc("is_restaurant_admin");
      if (roleError || isAdmin !== true) { await supabase.auth.signOut(); router.replace("/admin/login"); return; }
      if (active) await load();
    }
    void init();
    const channel = supabase?.channel("asil-staff-notifications")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "restaurant_notifications", filter: "audience=eq.staff" }, payload => {
        const n = payload.new as Notice;
        if (!active) return;
        setNotices(current => [n, ...current.filter(item => item.id !== n.id)]);
        if ("Notification" in window && Notification.permission === "granted") {
          try { new Notification(n.title_en, { body: n.body_en, tag: n.id }); } catch { /* Browser may suppress notifications. */ }
        }
      }).subscribe();
    const { data: listener } = supabase?.auth.onAuthStateChange((_event, session) => { if (!session) router.replace("/admin/login"); })
      || { data: { subscription: { unsubscribe: () => {} } } };
    return () => { active = false; listener.subscription.unsubscribe(); if (channel) void supabase?.removeChannel(channel); };
  }, [router, load]);

  async function markRead(notice: Notice) {
    if (!supabase || notice.read_at) return;
    setBusyId(notice.id);
    const { error: updateError } = await supabase.from("restaurant_notifications")
      .update({ read_at: new Date().toISOString() }).eq("id", notice.id).is("read_at", null);
    setBusyId("");
    if (updateError) { setError(updateError.message); return; }
    setNotices(current => current.map(item => item.id === notice.id ? { ...item, read_at: new Date().toISOString() } : item));
  }

  async function markAllRead() {
    if (!supabase) return;
    setBusyId("all");
    const { error: updateError } = await supabase.from("restaurant_notifications")
      .update({ read_at: new Date().toISOString() }).eq("audience", "staff").is("read_at", null);
    setBusyId("");
    if (updateError) { setError(updateError.message); return; }
    await load();
  }

  async function enableBrowserNotifications() {
    if (!supabase) return;
    setPushStatus((rtl ? "جارٍ تفعيل إشعارات الهاتف في الخلفية…" : "Enabling background phone notifications…"));
    try {
      const subscription = await createBrowserPushSubscription();
      const keys = subscription.keys;
      if (!subscription.endpoint || !keys?.p256dh || !keys?.auth) throw new Error((rtl ? "لم يُرجع المتصفح اشتراك إشعارات مكتملًا." : "Browser did not return a complete push subscription."));
      const { error: saveError } = await supabase.rpc("save_staff_push_subscription", {
        p_endpoint: subscription.endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth
      });
      if (saveError) throw saveError;
      setPermission("granted");
      setPushStatus((rtl ? "تم تفعيل إشعارات الهاتف في الخلفية لهذا الجهاز." : "Background phone notifications enabled for this staff device."));
    } catch (e) {
      setPushStatus(e instanceof Error ? e.message : (rtl ? "تعذر تفعيل إشعارات الهاتف." : "Could not enable phone notifications."));
    }
  }

  const unread = notices.filter(n => !n.read_at).length;
  return <main className={`staff-notifications-page${rtl ? " admin-rtl" : ""}`} dir={rtl ? "rtl" : "ltr"}>
    <header className="admin-topbar"><a className="admin-logo" href="/">A<span>.</span></a><div><b>ASIL AL TAWOOK</b><small>Restaurant control · مركز التحكم</small></div><button className="admin-outline admin-link-button" onClick={toggleLanguage}>{rtl ? "English" : "العربية"}</button><a className="admin-outline admin-link-button" href="/admin">Admin dashboard</a></header>
    <section className="staff-notifications-toolbar">
      <div><p className="admin-kicker">LIVE RESTAURANT ACTIVITY</p><h1>{rtl ? "الإشعارات" : "Notifications"}</h1><p>{rtl ? "ستظهر طلبات العملاء الجديدة هنا تلقائيًا." : "New customer orders appear here automatically."}</p></div>
      <div className="staff-notification-actions"><button className="admin-outline" onClick={() => void load()}>{rtl ? "تحديث" : "Refresh"}</button><button className="admin-primary" disabled={unread === 0 || busyId === "all"} onClick={() => void markAllRead()}>{busyId === "all" ? (rtl ? "جارٍ التحديث…" : "Updating…") : (rtl ? "تحديد الكل كمقروء" : "Mark all as read")}</button></div>
    </section>
    <section className="staff-notification-summary"><div><span>{rtl ? "الإشعارات غير المقروءة" : "Unread notifications"}</span><b>{unread}</b></div><div><span>{rtl ? "إجمالي الإشعارات" : "Total loaded"}</span><b>{notices.length}</b></div><div className="staff-browser-setting"><span>{rtl ? "تنبيهات الهاتف والمتصفح" : "Phone / browser alerts"}</span><b>{permission === "granted" ? (rtl ? "مفعّلة" : "Enabled") : permission === "denied" ? (rtl ? "محظورة في إعدادات المتصفح" : "Blocked in browser settings") : permission === "unsupported" ? (rtl ? "غير مدعومة" : "Not supported") : (rtl ? "غير مفعّلة" : "Not enabled")}</b>{(permission === "default") && <button className="admin-outline" onClick={() => void enableBrowserNotifications()}>{rtl ? "تفعيل إشعارات الهاتف" : "Enable phone push"}</button>}</div></section>
    {error && <p className="staff-notification-error">{error}</p>}
    {pushStatus && <p className="staff-notification-error">{pushStatus}</p>}
    <section className="staff-notification-list">
      {loading ? <p className="staff-notification-empty">{rtl ? "جارٍ تحميل الإشعارات…" : "Loading notifications…"}</p> : notices.length === 0 ? <div className="staff-notification-empty"><span>✦</span><b>{rtl ? "لا توجد إشعارات جديدة." : "You’re all caught up."}</b><p>{rtl ? "ستظهر الطلبات الجديدة هنا فور إرسال العملاء لها." : "New orders will appear here as soon as customers place them."}</p></div> : notices.map(n => <article className={n.read_at ? "staff-notice is-read" : "staff-notice is-unread"} key={n.id}>
        <span className="staff-notice-mark">{n.read_at ? "✓" : "●"}</span><div className="staff-notice-copy"><div className="staff-notice-heading"><b>{rtl && n.title_ar ? n.title_ar : n.title_en}</b><span>#{n.order_number}</span></div><p>{rtl && n.body_ar ? n.body_ar : n.body_en}</p><small dir="rtl">{n.title_ar} · {n.body_ar}</small><time>{new Date(n.created_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</time></div>
        {!n.read_at && <button className="admin-text-button" disabled={busyId === n.id} onClick={() => void markRead(n)}>{busyId === n.id ? (rtl ? "جارٍ الحفظ…" : "Saving…") : (rtl ? "تحديد كمقروء" : "Mark read")}</button>}
      </article>)}
    </section>
    <p className="staff-notification-footnote">{rtl ? "اترك هذه الصفحة مفتوحة لاستقبال التحديثات الفورية داخل التطبيق. تعمل تنبيهات المتصفح أثناء فتح الموقع، كما يمكن استقبال إشعارات الهاتف في الخلفية على الأجهزة المفعّلة." : "Keep this page open to receive instant in-app updates. Browser alerts work while the site is open; background phone alerts are available on enabled devices."}</p>
  </main>;
}
