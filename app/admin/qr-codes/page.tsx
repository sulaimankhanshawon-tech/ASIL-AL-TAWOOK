"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import "../admin.css";

export default function QRCodesPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [count, setCount] = useState(4);
  const [origin, setOrigin] = useState("https://asil-al-tawook.vercel.app");

  useEffect(() => {
    let active = true;
    async function check() {
      if (!supabase) { router.replace("/admin/login"); return; }
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.replace("/admin/login"); return; }
      const { data, error } = await supabase.rpc("is_restaurant_admin");
      if (error || data !== true) { await supabase.auth.signOut(); router.replace("/admin/login"); return; }
      if (active) { setOrigin(window.location.origin); setReady(true); }
    }
    check();
    return () => { active = false; };
  }, [router]);

  const codes = useMemo(() => [
    ...Array.from({ length: count }, (_, i) => {
      const table = String(i + 1);
      const url = `${origin}/?type=dine_in&table=${table}#menu`;
      return { title: `Table ${table}`, subtitle: "Dine in · تناول الطعام", url, image: `https://api.qrserver.com/v1/create-qr-code/?size=260x260&format=png&data=${encodeURIComponent(url)}` };
    }),
    (() => {
      const url = `${origin}/?type=pickup#menu`;
      return { title: "Pickup", subtitle: "Pickup · استلام", url, image: `https://api.qrserver.com/v1/create-qr-code/?size=260x260&format=png&data=${encodeURIComponent(url)}` };
    })()
  ], [count, origin]);

  if (!ready) return <main className="admin-shell"><p className="admin-muted">Checking administrator access…</p></main>;

  return <main className="admin-dashboard qr-admin-page">
    <header className="admin-topbar"><a className="admin-logo" href="/">A<span>.</span></a><div><b>ASIL AL TAWOOK</b><small>Restaurant management · إدارة المطعم</small></div><a className="admin-outline admin-link-button" href="/admin">Dashboard</a></header>
    <section className="admin-welcome"><div><p className="admin-kicker">CUSTOMER ACCESS</p><h1>Reusable QR codes</h1><p>Print one QR code for each table and one for pickup. These codes can be scanned repeatedly.</p></div><div className="qr-actions"><button className="admin-outline" onClick={() => window.print()}>Print all QR codes</button></div></section>
    <section className="qr-settings"><label>Number of tables<input type="number" min="1" max="100" value={count} onChange={e => setCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}/></label><span>{count} table QR codes + 1 pickup QR code</span></section>
    <section className="qr-grid">{codes.map(code => <article className="qr-card" key={code.title}><p className="admin-kicker">ASIL AL TAWOOK</p><h2>{code.title}</h2><p>{code.subtitle}</p><img src={code.image} alt={`${code.title} QR code`}/><small>Scan to view menu and order</small><a href={code.url}>{code.url}</a></article>)}</section>
    <p className="qr-footnote">Keep each table's QR code at that table. The QR code contains the menu link and table number only; customers enter their own details when ordering.</p>
  </main>;
}
