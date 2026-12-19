"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { supabase } from "@/lib/supabase";
import { ArrowUpRight, Clock3, MapPin, Phone, Instagram, Languages, ShoppingBag } from "lucide-react";
import MenuExperience from "./menu/MenuExperience";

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

type Brand = { restaurant_name_en:string; restaurant_name_ar:string; tagline_en:string; tagline_ar:string; phone:string; address_en:string; address_ar:string; logo_url:string|null; cover_url:string|null; primary_color:string; accent_color:string; instagram_url:string; tiktok_url:string; maps_url:string; review_url:string };
const brandDefaults:Brand={restaurant_name_en:"ASIL AL TAWOOK",restaurant_name_ar:"أصيل الطاووق",tagline_en:"Flame-grilled, full of flavour, made fresh for you.",tagline_ar:"مشوي على اللهب، غني بالنكهة، ومحضّر طازجاً لك.",phone:"0533276688",address_en:"Jeddah, Saudi Arabia",address_ar:"جدة، المملكة العربية السعودية",logo_url:null,cover_url:null,primary_color:"#17452F",accent_color:"#D4AF37",instagram_url:"https://www.instagram.com/asalaltawooq",tiktok_url:"https://www.tiktok.com/@asil.al.tawooq",maps_url:"https://maps.app.goo.gl/XCGkHxkyYXeAD3Fe6",review_url:""};
export default function Home() {
  const [locale, setLocale] = useState<"en" | "ar">("en");
  const [brand,setBrand]=useState<Brand>(brandDefaults);
  useEffect(()=>{supabase?.from("restaurant_branding").select("*").eq("id",true).maybeSingle().then(({data})=>{if(data)setBrand({...brandDefaults,...data});});},[]);
  const t = copy[locale];
  const rtl = locale === "ar";

  return (
    <main className={rtl ? "site rtl" : "site"} dir={rtl ? "rtl" : "ltr"} style={{"--brand-primary":brand.primary_color,"--brand-accent":brand.accent_color} as CSSProperties}>
      <div className="topline"><span>{brand.restaurant_name_en}</span><span>{brand.address_en.toUpperCase()}</span></div>
      <header className="header">
        <a className="brand" href="/" aria-label="ASIL AL TAWOOK home">
          {brand.logo_url ? <img className="brand-logo-image" src={brand.logo_url} alt={brand.restaurant_name_en}/> : <span className="brand-mark">A<span>.</span></span>}
          <span className="brand-name">{brand.restaurant_name_en}<small>{brand.restaurant_name_ar}</small></span>
        </a>
        <nav className="nav"><a href="#menu">{t.menu}</a><a href="#contact">{t.contact}</a></nav>
        <button className="language" onClick={() => setLocale(rtl ? "en" : "ar")}><Languages size={16}/>{rtl ? "English" : "العربية"}</button>
      </header>

      <section className="hero" style={{backgroundImage:brand.cover_url ? 'linear-gradient(90deg,rgba(8,35,23,.42),rgba(8,35,23,.10)),url("'+brand.cover_url+'")' : undefined, backgroundSize:"cover",backgroundPosition:"center"} }>
        <div className="hero-shade"/>
        <div className="hero-content">
          <div className="eyebrow"><span/> {t.eyebrow}</div>
          <h1>{t.title.split("\n").map((line, i) => <span key={i}>{line}</span>)}</h1>
          <p>{locale==="ar" ? brand.tagline_ar : brand.tagline_en}</p>
          <a className="primary-link" href="#menu">{t.menu}<ArrowUpRight size={17}/></a>
          <div className="hero-meta"><span><Clock3 size={15}/>{t.hours}</span><span><MapPin size={15}/>{locale==="ar"?brand.address_ar:brand.address_en}</span></div>
        </div>
        <div className="hero-stamp"><span>AUTHENTIC</span><b>TAWOOK</b><span>EST. WITH PASSION</span></div>
      </section>

      <section className="order-strip">
        <a href="/?type=dine_in#menu"><ShoppingBag size={18}/><span>{t.dine}</span><ArrowUpRight size={16}/></a>
        <a href="/?type=pickup#menu"><ShoppingBag size={18}/><span>{t.pickup}</span><ArrowUpRight size={16}/></a>
      </section>

      <section id="menu" className="site-menu-embed">
        <MenuExperience />
      </section>

      <footer id="contact">
        <div className="footer-brand-block">
          <div className="footer-brand-lockup">
            {brand.logo_url ? <img className="footer-logo-image" src={brand.logo_url} alt={brand.restaurant_name_en}/> : <span className="footer-logo-fallback">A.</span>}
            <div className="footer-brand">{brand.restaurant_name_en}<span>.</span><small>{brand.restaurant_name_ar}</small></div>
          </div>
          <p className="footer-slogan">{rtl ? "تعال جائعاً. وغادر سعيداً." : "Come hungry. Leave happy."}</p>
          <p className="footer-thanks">{rtl ? "شكراً لاختياركم لنا." : "Thank you for choosing us."}</p>
        </div>
        <div className="footer-contact-block">
          <div className="footer-location">{rtl ? `${brand.restaurant_name_ar} · جدة` : `${brand.restaurant_name_en} · JEDDAH`}</div>
          <p className="footer-contact-heading">{rtl ? "زورونا أو تواصلوا معنا" : "Visit or contact us"}</p>
          <div className="footer-links">
            <a href={`tel:${brand.phone}`}><Phone size={16}/>{brand.phone}</a>
            <a href={brand.maps_url} target="_blank" rel="noreferrer"><MapPin size={16}/>{rtl ? "خرائط Google" : "Google Maps"}</a>
            <a href={brand.instagram_url} target="_blank" rel="noreferrer"><Instagram size={16}/>{rtl ? "إنستغرام" : "Instagram"}</a>
            <a href={brand.tiktok_url} target="_blank" rel="noreferrer">{rtl ? "تيك توك" : "TikTok"} <ArrowUpRight size={15}/></a>{brand.review_url && <a href={brand.review_url} target="_blank" rel="noreferrer">{rtl ? "اترك تقييماً" : "Leave a review"} <ArrowUpRight size={15}/></a>}
          </div>
        </div>
        <div className="copyright">© {new Date().getFullYear()} {rtl ? brand.restaurant_name_ar : brand.restaurant_name_en}</div>
      </footer>
    </main>
  );
}
