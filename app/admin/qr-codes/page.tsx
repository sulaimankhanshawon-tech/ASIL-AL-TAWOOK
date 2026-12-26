"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import "../admin.css";

type Brand = {
  restaurant_name_en: string;
  restaurant_name_ar: string;
  logo_url: string | null;
};

const defaultBrand: Brand = {
  restaurant_name_en: "ASIL AL TAWOOK",
  restaurant_name_ar: "أصيل الطاووق",
  logo_url: null,
};

export default function QRCodesPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [count, setCount] = useState(4);
  const [savingTables, setSavingTables] = useState(false);
  const [tableMessage, setTableMessage] = useState("");
  const [origin, setOrigin] = useState("https://asil-al-tawook.vercel.app");
  const [brand, setBrand] = useState<Brand>(defaultBrand);
  const [waiterPin, setWaiterPin] = useState("");
  const [savingWaiterPin, setSavingWaiterPin] = useState(false);
  const [waiterPinMessage, setWaiterPinMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function check() {
      if (!supabase) { router.replace("/admin/login"); return; }
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.replace("/admin/login"); return; }
      const { data, error } = await supabase.rpc("is_restaurant_admin");
      if (error || data !== true) { await supabase.auth.signOut(); router.replace("/admin/login"); return; }
      const [{ data: branding }, { data: tableSettings }] = await Promise.all([supabase
        .from("restaurant_branding")
        .select("restaurant_name_en,restaurant_name_ar,logo_url")
        .eq("id", true)
        .maybeSingle(), supabase.from("restaurant_table_settings").select("table_count").eq("id", true).maybeSingle()]);
      if (active) {
        setOrigin(window.location.origin);
        setCount(Math.max(1, Math.min(100, Number(tableSettings?.table_count || 4))));
        if (branding) setBrand({
          restaurant_name_en: branding.restaurant_name_en || defaultBrand.restaurant_name_en,
          restaurant_name_ar: branding.restaurant_name_ar || defaultBrand.restaurant_name_ar,
          logo_url: branding.logo_url || null,
        });
        setReady(true);
      }
    }
    void check();
    return () => { active = false; };
  }, [router]);

  async function saveTableCount() {
    if (!supabase || savingTables) return;
    setSavingTables(true); setTableMessage("");
    const { error } = await supabase.from("restaurant_table_settings").upsert({ id: true, table_count: count, updated_at: new Date().toISOString() }, { onConflict: "id" });
    setSavingTables(false);
    setTableMessage(error ? `Could not save: ${error.message}` : `Saved. ${count} table${count === 1 ? "" : "s"} will appear on the waiter dashboard.`);
  }

  async function createWaiterPin() {
    if (!supabase || savingWaiterPin) return;
    const nextPin = String(Math.floor(1000 + Math.random() * 9000));
    setSavingWaiterPin(true); setWaiterPinMessage("");
    const { error } = await supabase.rpc("admin_set_waiter_pin", { p_pin: nextPin });
    setSavingWaiterPin(false);
    if (error) { setWaiterPinMessage("Could not create PIN: " + error.message); return; }
    setWaiterPin(nextPin);
    setWaiterPinMessage("New waiter PIN saved. Share it privately with authorised staff; it is shown only here.");
  }

  const waiterUrl = `${origin}/waiter`;
  const waiterQrImage = `https://api.qrserver.com/v1/create-qr-code/?size=600x600&format=png&margin=12&data=${encodeURIComponent(waiterUrl)}`;

  async function shareWaiterAccess() {
    try {
      if (navigator.share) {
        try {
          const response = await fetch(waiterQrImage);
          if (!response.ok) throw new Error("QR image unavailable");
          const blob = await response.blob();
          const file = new File([blob], "asil-al-tawook-waiter-qr.png", { type: "image/png" });
          if (navigator.canShare?.({ files: [file] })) {
            await navigator.share({ files: [file], title: "ASIL AL TAWOOK Waiter Dashboard", text: waiterUrl });
            return;
          }
        } catch { /* Fall back to sharing the dashboard URL. */ }
        await navigator.share({ title: "ASIL AL TAWOOK Waiter Dashboard", text: "Waiter dashboard access:", url: waiterUrl });
      } else if (navigator.clipboard) { await navigator.clipboard.writeText(waiterUrl); window.alert("Waiter dashboard link copied."); }
      else window.prompt("Copy waiter dashboard link", waiterUrl);
    } catch { /* Sharing cancelled or unavailable. */ }
  }

  const codes = useMemo(() => [
    ...Array.from({ length: count }, (_, i) => {
      const table = String(i + 1);
      const url = `${origin}/?type=dine_in&table=${table}#menu`;
      return {
        key: `table-${table}`,
        title: `TABLE ${table}`,
        arabicTitle: `طاولة ${table}`,
        url,
        image: `https://api.qrserver.com/v1/create-qr-code/?size=480x480&format=png&margin=10&data=${encodeURIComponent(url)}`,
      };
    }),
    (() => {
      const url = `${origin}/?type=pickup#menu`;
      return {
        key: "pickup",
        title: "PICKUP",
        arabicTitle: "استلام الطلب",
        url,
        image: `https://api.qrserver.com/v1/create-qr-code/?size=480x480&format=png&margin=10&data=${encodeURIComponent(url)}`,
      };
    })()
  ], [count, origin]);

  if (!ready) return <main className="admin-shell"><p className="admin-muted">Checking administrator access…</p></main>;

  return <main className="admin-dashboard qr-admin-page">
    <header className="admin-topbar">
      <a className="admin-logo" href="/">A<span>.</span></a>
      <div><b>{brand.restaurant_name_en}</b><small>Restaurant management · إدارة المطعم</small></div>
      <a className="admin-outline admin-link-button" href="/admin">Dashboard</a>
    </header>

    <section className="admin-welcome">
      <div>
        <p className="admin-kicker">CUSTOMER ACCESS</p>
        <h1>Branded table QR cards</h1>
        <p>Print a dedicated bilingual QR card for every table. Each code opens the menu with its table number already selected.</p>
      </div>
      <div className="qr-actions"><button className="admin-primary" onClick={() => window.print()}>Print QR cards</button></div>
    </section>

    <section className="qr-settings">
      <label>Number of tables
        <input type="number" min="1" max="100" value={count} onChange={e => setCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}/>
      </label>
      <div className="qr-table-save"><span>{count} table cards + 1 pickup card</span><button className="admin-primary" onClick={() => void saveTableCount()} disabled={savingTables}>{savingTables ? "Saving…" : "Save table count"}</button></div>
      {tableMessage && <p className="admin-success">{tableMessage}</p>}
    </section>

    <section className="qr-grid qr-print-grid">
      {codes.map(code => <article className="qr-card qr-brand-card" key={code.key}>
        <div className="qr-card-topline"><span>AUTHENTIC FLAVOUR · JEDDAH</span><span>أصيل الطاووق</span></div>
        <div className="qr-card-brand">
          {brand.logo_url
            ? <img className="qr-card-logo" src={brand.logo_url} alt={brand.restaurant_name_en + " logo"}/>
            : <span className="qr-card-logo-fallback">A<span>.</span></span>}
          <div>
            <h2>{brand.restaurant_name_en}</h2>
            <p>{brand.restaurant_name_ar}</p>
          </div>
        </div>
        <div className="qr-card-rule"/>
        <div className="qr-table-label">
          <span>{code.title}</span>
          <b dir="rtl">{code.arabicTitle}</b>
        </div>
        <div className="qr-image-frame"><img src={code.image} alt={code.title + " order QR code"}/></div>
        <div className="qr-instruction">
          <strong>SCAN QR CODE TO PLACE AN ORDER</strong>
          <b dir="rtl">امسح رمز QR لتقديم طلبك</b>
        </div>
        <div className="qr-card-bottom"><span>FRESHLY PREPARED FOR YOU</span><span>شكراً لزيارتكم</span></div>
      </article>)}
      <article className="qr-card qr-brand-card waiter-access-qr">
        <div className="qr-card-topline"><span>STAFF ACCESS</span><span>دخول الموظفين</span></div>
        <div className="qr-card-brand">
          {brand.logo_url ? <img className="qr-card-logo" src={brand.logo_url} alt={brand.restaurant_name_en + " logo"}/> : <span className="qr-card-logo-fallback">A<span>.</span></span>}
          <div><h2>{brand.restaurant_name_en}</h2><p>{brand.restaurant_name_ar}</p></div>
        </div>
        <div className="qr-card-rule"/>
        <div className="qr-table-label"><span>WAITER DASHBOARD</span><b dir="rtl">لوحة النادل</b></div>
        <div className="qr-image-frame"><img src={waiterQrImage} alt="Waiter dashboard QR code"/></div>
        <div style={{width:"100%",display:"grid",gap:8,margin:"8px 0",position:"relative",zIndex:2}}>
          <button className="admin-primary" disabled={savingWaiterPin} onClick={() => void createWaiterPin()}>{savingWaiterPin ? "Creating…" : waiterPin ? "Create new 4-digit PIN" : "Create 4-digit waiter PIN"}</button>
          {waiterPin && <div style={{padding:12,background:"#fff",border:"1px solid #D4AF37",borderRadius:8}}>
            <small style={{display:"block",color:"#17452F",fontWeight:700}}>WAITER PIN — SHARE PRIVATELY</small>
            <strong style={{fontSize:30,letterSpacing:8,color:"#17452F"}}>{waiterPin}</strong>
            <button className="admin-outline" style={{display:"block",margin:"8px auto 0"}} onClick={() => void navigator.clipboard?.writeText(waiterPin)}>Copy PIN</button>
          </div>}
          {waiterPinMessage && <small style={{color:"#17452F"}}>{waiterPinMessage}</small>}
        </div>
        <div className="qr-instruction"><strong>SCAN TO OPEN WAITER DASHBOARD</strong><b dir="rtl">امسح للدخول إلى لوحة النادل</b></div>
        <div className="qr-waiter-actions">
          <a className="admin-primary" href={waiterQrImage} download="asil-al-tawook-waiter-qr.png" target="_blank" rel="noreferrer">Open / save QR</a>
          <button className="admin-outline" onClick={() => void shareWaiterAccess()}>Share access</button>
        </div>
        <a href={waiterUrl}>{waiterUrl}</a>
        <small className="qr-access-warning">A valid 4-digit PIN is required after scanning. Share the PIN privately with authorised staff.</small>
      </article>
    </section>

    <p className="qr-footnote">Place each table card on its matching table. The QR code is reusable and contains the menu link and table number only; customers enter their own details when ordering. The waiter QR opens a PIN-protected staff dashboard. Share the 4-digit PIN privately with authorised waiters.</p>

    <style jsx global>{`
      .qr-admin-page{--qr-green:#17452F;--qr-cream:#F4F0E6;--qr-gold:#D4AF37}
      .qr-admin-page .qr-settings{display:flex;align-items:end;justify-content:space-between;gap:16px;flex-wrap:wrap;margin:18px 4%;padding:16px 18px;background:#fbf9f3;border:1px solid #e4dfd3}
      .qr-admin-page .qr-settings label{display:grid;gap:7px;font-size:11px;font-weight:700;color:#17452F}
      .qr-admin-page .qr-settings input{width:120px;padding:10px;border:1px solid #d8cebd;background:white}
      .qr-admin-page .qr-settings>span{font-size:11px;color:#777f70}\n      .qr-admin-page .qr-table-save{display:flex;align-items:center;gap:12px;flex-wrap:wrap}\n      .qr-admin-page .qr-table-save button{padding:10px 14px;font-size:11px}
      .qr-admin-page .qr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:22px;padding:8px 4% 28px}
      .qr-admin-page .qr-brand-card{position:relative;overflow:hidden;display:flex;flex-direction:column;align-items:center;min-width:0;min-height:520px;padding:17px 18px 14px;background:#F4F0E6;border:2px solid #17452F;box-shadow:0 12px 28px rgba(23,69,47,.10);text-align:center;color:#17452F}
      .qr-admin-page .qr-brand-card:before{content:"";position:absolute;inset:6px;border:1px solid #D4AF37;pointer-events:none}
      .qr-admin-page .qr-card-topline,.qr-admin-page .qr-card-bottom{position:relative;z-index:1;width:100%;display:flex;justify-content:space-between;gap:8px;color:#8b7542;font-size:7px;font-weight:800;letter-spacing:1px}
      .qr-admin-page .qr-card-brand{position:relative;z-index:1;display:flex;align-items:center;justify-content:center;gap:11px;margin:20px 0 14px}
      .qr-admin-page .qr-card-logo{width:62px;height:62px;object-fit:contain}
      .qr-admin-page .qr-card-logo-fallback{width:62px;height:62px;display:grid;place-items:center;border:2px solid #D4AF37;border-radius:50%;font:700 38px 'Playfair Display',serif;color:#17452F}
      .qr-admin-page .qr-card-logo-fallback span{color:#D4AF37}
      .qr-admin-page .qr-card-brand h2{margin:0;font:700 16px 'DM Sans',sans-serif;letter-spacing:1.2px}
      .qr-admin-page .qr-card-brand p{margin:5px 0 0;font:700 14px 'Cairo',sans-serif}
      .qr-admin-page .qr-card-rule{width:72%;height:1px;background:#D4AF37}
      .qr-admin-page .qr-table-label{display:grid;gap:1px;margin:15px 0 8px}
      .qr-admin-page .qr-table-label span{font:700 23px 'DM Sans',sans-serif;letter-spacing:1px}
      .qr-admin-page .qr-table-label b{font:700 18px 'Cairo',sans-serif;color:#A66F45}
      .qr-admin-page .qr-image-frame{position:relative;z-index:1;width:216px;height:216px;padding:9px;background:#fff;border:2px solid #17452F;display:grid;place-items:center}
      .qr-admin-page .qr-image-frame img{width:100%;height:100%;object-fit:contain;display:block}
      .qr-admin-page .qr-instruction{display:grid;gap:6px;margin:13px 0 16px}
      .qr-admin-page .qr-instruction strong{font-size:11px;letter-spacing:.5px}
      .qr-admin-page .qr-instruction b{font:700 15px 'Cairo',sans-serif;color:#A66F45}
      .qr-admin-page .qr-card-bottom{margin-top:auto;padding-top:10px;border-top:1px solid rgba(23,69,47,.2)}
      .qr-admin-page .qr-footnote{margin:0 4% 28px;color:#777f70;font-size:11px;line-height:1.7}
      .qr-admin-page .qr-waiter-actions{display:flex;gap:8px;width:100%;justify-content:center;margin:0 0 8px}
      .qr-admin-page .qr-waiter-actions a{text-decoration:none;margin:0;padding:10px 12px;font-size:9px}
      .qr-admin-page .qr-waiter-actions button{font-size:9px}
      .qr-admin-page .qr-access-warning{display:block;margin-top:8px;color:#9b5d32;font-size:9px;line-height:1.5}
      @media(max-width:600px){.qr-admin-page .qr-grid{grid-template-columns:1fr;max-width:390px;margin:auto}.qr-admin-page .qr-brand-card{min-height:510px}}
      @media print{
        @page{size:A5 portrait;margin:7mm}
        body{background:#fff!important}
        body *{visibility:hidden!important}
        .qr-admin-page .qr-print-grid,.qr-admin-page .qr-print-grid *{visibility:visible!important}
        .qr-admin-page .qr-print-grid{position:absolute!important;left:0!important;top:0!important;width:100%!important;padding:0!important;margin:0!important;display:grid!important;grid-template-columns:1fr 1fr!important;gap:6mm!important}
        .qr-admin-page .qr-brand-card{break-inside:avoid;page-break-inside:avoid;min-height:0!important;height:180mm!important;padding:5mm!important;box-shadow:none!important}
        .qr-admin-page .qr-card-brand{margin:7mm 0 4mm!important}
        .qr-admin-page .qr-card-logo,.qr-admin-page .qr-card-logo-fallback{width:18mm!important;height:18mm!important}
        .qr-admin-page .qr-card-brand h2{font-size:11pt!important}
        .qr-admin-page .qr-card-brand p{font-size:10pt!important}
        .qr-admin-page .qr-table-label{margin:4mm 0 2mm!important}
        .qr-admin-page .qr-table-label span{font-size:17pt!important}
        .qr-admin-page .qr-table-label b{font-size:13pt!important}
        .qr-admin-page .qr-image-frame{width:58mm!important;height:58mm!important;padding:2mm!important}
        .qr-admin-page .qr-instruction{margin:4mm 0!important}
        .qr-admin-page .qr-instruction strong{font-size:8pt!important}
        .qr-admin-page .qr-instruction b{font-size:10pt!important}
        .qr-admin-page .qr-card-topline,.qr-admin-page .qr-card-bottom{font-size:5pt!important}
        .admin-topbar,.admin-welcome,.qr-settings,.qr-footnote,.qr-actions,.qr-admin-page .waiter-access-qr{display:none!important}
      }
    `}</style>
  </main>;
}
