"use client";

import { useState } from "react";
import { ArrowUpRight, Clock3, MapPin, Phone, Instagram, Languages, ShoppingBag } from "lucide-react";

const copy = {
  en: {
    eyebrow: "FRESH FROM THE GRILL",
    title: "The taste of\nreal tawook.",
    subtitle: "Flame-grilled, full of flavour, made fresh for you.",
    menu: "Explore our menu",
    pickup: "Pickup",
    dine: "Dine in",
    featured: "MADE FRESH, SERVED WITH LOVE",
    featuredTitle: "Good food. Good mood.",
    note: "Our menu is being prepared. Please check back shortly.",
    contact: "Visit or contact us",
    hours: "Freshly prepared every day",
  },
  ar: {
    eyebrow: "طازج من الشواية",
    title: "طعم الطاووق\nالأصيل.",
    subtitle: "مشوي على اللهب، غني بالنكهة، ومحضّر طازجاً لك.",
    menu: "اكتشف قائمتنا",
    pickup: "استلام",
    dine: "تناول الطعام",
    featured: "طازج يومياً، ومُقدّم بكل حب",
    featuredTitle: "أكل طيب. ومزاج أطيب.",
    note: "نعمل حالياً على تجهيز قائمتنا. يرجى زيارتنا قريباً.",
    contact: "تواصل معنا أو تفضل بزيارتنا",
    hours: "تحضير طازج كل يوم",
  },
};

export default function Home() {
  const [locale, setLocale] = useState<"en" | "ar">("en");
  const t = copy[locale];
  const rtl = locale === "ar";

  return (
    <main className={rtl ? "site rtl" : "site"} dir={rtl ? "rtl" : "ltr"}>
      <div className="topline"><span>ASIL AL TAWOOK</span><span>JEDDAH · SAUDI ARABIA</span></div>
      <header className="header">
        <a className="brand" href="/" aria-label="ASIL AL TAWOOK home">
          <span className="brand-mark">A<span>.</span></span>
          <span className="brand-name">ASIL <b>AL TAWOOK</b><small>أصيل الطاووق</small></span>
        </a>
        <nav className="nav"><a href="/menu">{t.menu}</a><a href="#contact">{t.contact}</a></nav>
        <button className="language" onClick={() => setLocale(rtl ? "en" : "ar")}><Languages size={16}/>{rtl ? "English" : "العربية"}</button>
      </header>

      <section className="hero">
        <div className="hero-shade"/>
        <div className="hero-content">
          <div className="eyebrow"><span/> {t.eyebrow}</div>
          <h1>{t.title.split("\n").map((line, i) => <span key={i}>{line}</span>)}</h1>
          <p>{t.subtitle}</p>
          <a className="primary-link" href="#menu">{t.menu}<ArrowUpRight size={17}/></a>
          <div className="hero-meta"><span><Clock3 size={15}/>{t.hours}</span><span><MapPin size={15}/>Saudi Arabia</span></div>
        </div>
        <div className="hero-stamp"><span>AUTHENTIC</span><b>TAWOOK</b><span>EST. WITH PASSION</span></div>
      </section>

      <section className="order-strip">
        <a href="/menu?type=dine_in"><ShoppingBag size={18}/><span>{t.dine}</span><ArrowUpRight size={16}/></a>
        <a href="/menu?type=pickup"><ShoppingBag size={18}/><span>{t.pickup}</span><ArrowUpRight size={16}/></a>
      </section>

      <section className="menu-section" id="menu">
        <div className="section-kicker">{t.featured}</div>
        <h2>{t.featuredTitle}</h2>
        <div className="menu-placeholder"><div className="placeholder-icon">A.</div><p>{t.note}</p></div>
      </section>

      <footer id="contact">
        <div><div className="footer-brand">ASIL AL TAWOOK<span>.</span></div><p>{t.contact}</p></div>
        <div className="footer-links">
          <a href="tel:0533276688"><Phone size={16}/>0533276688</a>
          <a href="https://maps.app.goo.gl/XCGkHxkyYXeAD3Fe6" target="_blank" rel="noreferrer"><MapPin size={16}/>Google Maps</a>
          <a href="https://www.instagram.com/asalaltawooq" target="_blank" rel="noreferrer"><Instagram size={16}/>Instagram</a>
          <a href="https://www.tiktok.com/@asil.al.tawooq" target="_blank" rel="noreferrer">TikTok <ArrowUpRight size={15}/></a>
        </div>
        <div className="copyright">© {new Date().getFullYear()} ASIL AL TAWOOK</div>
      </footer>
    </main>
  );
}
