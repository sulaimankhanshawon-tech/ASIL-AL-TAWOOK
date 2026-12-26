"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Minus, Plus, Search, ShoppingBag, X } from "lucide-react";
import { supabase } from "@/lib/supabase";

type Category = { id: string; name_en: string; name_ar: string; image_url: string | null; sort_order: number };
type MenuItem = {
  id: string; category_id: string | null; name_en: string; name_ar: string;
  description_en: string; description_ar: string; price_sar: number;
  image_url: string | null; sort_order: number;
};
type ExtraOption = {id:string;group_id:string;name_en:string;name_ar:string;price_sar:number;is_active:boolean;sort_order:number};
type ExtraGroup = {id:string;title_en:string;title_ar:string;scope:"whole_menu"|"menu_item";menu_item_id:string|null;selection_mode:"single"|"multiple";min_select:number;max_select:number;is_active:boolean;sort_order:number;options:ExtraOption[]};
type SelectedExtra = {option_id:string;group_id:string;group_en:string;group_ar:string;name_en:string;name_ar:string;price_sar:number;quantity:number};
type CartLine = { item: MenuItem; quantity: number; extras: SelectedExtra[]; key:string };
type MenuOffer = { id:string; menu_item_id:string|null; discount_scope:"announcement"|"menu_item"|"whole_menu"; discount_percent:number; title_en:string; title_ar:string; description_en:string; description_ar:string; discount_label:string; image_url:string|null; starts_at:string; ends_at:string|null };

export default function MenuExperience() {
  const [locale, setLocale] = useState<"en" | "ar">("en");
  const [categories, setCategories] = useState<Category[]>([]);
  const [restaurantBrand, setRestaurantBrand] = useState<{nameEn:string;nameAr:string;logoUrl:string|null;reviewUrl:string}>({nameEn:"ASIL AL TAWOOK",nameAr:"أصيل الطاووق",logoUrl:null,reviewUrl:"https://maps.app.goo.gl/XCGkHxkyYXeAD3Fe6"});
  const [items, setItems] = useState<MenuItem[]>([]);
  const [offers, setOffers] = useState<MenuOffer[]>([]);
  const [extraGroups, setExtraGroups] = useState<ExtraGroup[]>([]);
  const [selectedExtraIds, setSelectedExtraIds] = useState<Record<string,string[]>>({});
  const [category, setCategory] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [orderType, setOrderType] = useState<"pickup" | "dine_in">("pickup");
  const [tableNumber, setTableNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsappOffers, setWhatsappOffers] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [notes, setNotes] = useState("");
  const [sending, setSending] = useState(false);
  const [confirmation, setConfirmation] = useState<{number:number; total:number} | null>(null);
  const rtl = locale === "ar";
  const t = {
    en: { menu:"Our Menu", subtitle:"Freshly prepared, just for you.", all:"All items", add:"Add", cart:"Your order", empty:"Your cart is empty.", total:"Total", checkout:"Checkout", phone:"Mobile number", name:"Name (optional)", table:"Table number", notes:"Special instructions", place:"Place order", pickup:"Pickup", dine:"Dine in", loading:"Loading menu…", unavailable:"Menu is not connected yet. Please try again later.", noItems:"Our menu is being prepared. Please check back soon.", success:"Order received!", order:"Order number", thanks:"Thank you. Our team has received your order.", close:"Continue browsing", track:"Track your order", required:"Please enter a valid phone number and required order details.", currency:"SAR", reviewUs:"Rate us on Google", search:"Search the menu", details:"View details", popular:"FRESHLY PREPARED", noResults:"No dishes match your search.", whatsappOffers:"Tick the WhatsApp box to get offers and discounts" },
    ar: { menu:"قائمتنا", subtitle:"طازج ومحضّر خصيصاً لك.", all:"كل الأصناف", add:"أضف", cart:"طلبك", empty:"سلتك فارغة.", total:"الإجمالي", checkout:"إتمام الطلب", phone:"رقم الجوال", name:"الاسم (اختياري)", table:"رقم الطاولة", notes:"ملاحظات خاصة", place:"تأكيد الطلب", pickup:"استلام", dine:"تناول الطعام", loading:"جاري تحميل القائمة…", unavailable:"القائمة غير متصلة حالياً. يرجى المحاولة لاحقاً.", noItems:"نعمل على تجهيز قائمتنا. زورونا قريباً.", success:"تم استلام طلبك!", order:"رقم الطلب", thanks:"شكراً لك، استلم فريقنا طلبك.", close:"متابعة التصفح", track:"تتبع طلبك", required:"يرجى إدخال رقم جوال صحيح والبيانات المطلوبة.", currency:"ر.س", reviewUs:"قيّمنا على Google", search:"ابحث في القائمة", details:"عرض التفاصيل", popular:"طازج يومياً", noResults:"لا توجد أصناف تطابق بحثك.", whatsappOffers:"ضع علامة على مربع واتساب للحصول على العروض والخصومات" }
  }[locale];
  const extraGroupsFor = (item:MenuItem) => extraGroups.filter(g=>g.is_active && (g.scope==="whole_menu" || g.menu_item_id===item.id));
  const extrasPrice = (extras:SelectedExtra[]) => extras.reduce((sum,x)=>sum+Number(x.price_sar)*x.quantity,0);
  const discountPercentFor = (item: MenuItem) => whatsappOffers ? offers
    .filter(offer => Number(offer.discount_percent) > 0 &&
      (offer.discount_scope === "whole_menu" || (offer.discount_scope === "menu_item" && offer.menu_item_id === item.id)))
    .reduce((best, offer) => Math.max(best, Number(offer.discount_percent)), 0) : 0;
  const priceFor = (item: MenuItem) => Number(item.price_sar) * (1 - discountPercentFor(item) / 100);
  const offersForDisplay = offers.filter(offer => offer.discount_scope === "announcement" || whatsappOffers);
  const eligibleDiscountPercentages = [...new Set(cart
    .map(line => offers
      .filter(offer => Number(offer.discount_percent) > 0 &&
        (offer.discount_scope === "whole_menu" ||
          (offer.discount_scope === "menu_item" && offer.menu_item_id === line.item.id)))
      .reduce((best, offer) => Math.max(best, Number(offer.discount_percent)), 0))
    .filter(percent => percent > 0))].sort((a, b) => b - a);
  const whatsappCheckoutPrompt = eligibleDiscountPercentages.length > 0
    ? (rtl
      ? `للحصول على خصم ${eligibleDiscountPercentages.map(percent => `${percent}%`).join("، ")}، ضع علامة على مربع واتساب`
      : `Tick the WhatsApp box to get ${eligibleDiscountPercentages.map(percent => `${percent}%`).join(", ")} discount`)
    : t.whatsappOffers;
  const total = useMemo(() => cart.reduce((sum,line) => sum + (priceFor(line.item)+extrasPrice(line.extras)) * line.quantity, 0), [cart, offers, whatsappOffers]);
  const originalTotal = useMemo(() => cart.reduce((sum,line) => sum + (Number(line.item.price_sar)+extrasPrice(line.extras)) * line.quantity, 0), [cart]);
  const visibleItems = (category === "all" ? items : items.filter(i => i.category_id === category)).filter(item => { const q=searchQuery.trim().toLocaleLowerCase(); return !q || [item.name_en,item.name_ar,item.description_en,item.description_ar].some(value=>(value||"").toLocaleLowerCase().includes(q)); });
  const cartCount = cart.reduce((sum,line)=>sum+line.quantity,0);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const table = params.get("table");
    const type = params.get("type");
    if (type === "dine_in" || table) setOrderType("dine_in");
    if (type === "pickup") setOrderType("pickup");
    if (table) setTableNumber(table);
    if (!supabase) { setLoading(false); setError("missing-env"); return; }
    Promise.all([
      supabase.from("menu_categories").select("id,name_en,name_ar,image_url,sort_order").eq("is_active",true).order("sort_order"),
      supabase.from("menu_items").select("id,category_id,name_en,name_ar,description_en,description_ar,price_sar,image_url,sort_order").eq("is_available",true).order("sort_order"),
      supabase.from("restaurant_branding").select("restaurant_name_en,restaurant_name_ar,logo_url,maps_url,review_url").eq("id",true).maybeSingle(),
      supabase.from("restaurant_marketing_offers").select("id,menu_item_id,discount_scope,discount_percent,title_en,title_ar,description_en,description_ar,discount_label,image_url,starts_at,ends_at").eq("is_published",true).lte("starts_at",new Date().toISOString()).order("starts_at",{ascending:false}),
      supabase.from("restaurant_extra_groups").select("id,title_en,title_ar,scope,menu_item_id,selection_mode,min_select,max_select,is_active,sort_order").eq("is_active",true).order("sort_order"),
      supabase.from("restaurant_extra_options").select("id,group_id,name_en,name_ar,price_sar,is_active,sort_order").eq("is_active",true).order("sort_order")
    ]).then(([cats, menu, branding, activeOffers, groupsResult, optionsResult]) => {
      if (cats.error || menu.error) setError("load");
      else { setCategories(cats.data || []); setItems(menu.data || []); }
      if (activeOffers.data) setOffers((activeOffers.data as MenuOffer[]).filter(offer=>!offer.ends_at || new Date(offer.ends_at)>new Date()));
      if (!groupsResult.error && !optionsResult.error) {
        const activeOptions = optionsResult.data || [];
        setExtraGroups((groupsResult.data || []).map(group=>({...group,options:activeOptions.filter(option=>option.group_id===group.id)})) as ExtraGroup[]);
      } else {
        console.error("Could not load menu extras", groupsResult.error || optionsResult.error);
        setExtraGroups([]);
      }
      if (branding.data) setRestaurantBrand({nameEn:branding.data.restaurant_name_en || "ASIL AL TAWOOK",nameAr:branding.data.restaurant_name_ar || "أصيل الطاووق",logoUrl:branding.data.logo_url || null,reviewUrl:branding.data.review_url || branding.data.maps_url || "https://maps.app.goo.gl/XCGkHxkyYXeAD3Fe6"});
      setLoading(false);
    }).catch(loadError => {
      console.error("Could not load customer menu", loadError);
      setError("load");
      setLoading(false);
    });
  }, []);

  function openItem(item:MenuItem) {
    const defaults:Record<string,string[]>={};
    extraGroupsFor(item).forEach(g=>{if(g.min_select>0)defaults[g.id]=g.options.slice(0,g.min_select).map(o=>o.id);});
    setSelectedExtraIds(defaults);setSelectedItem(item);setError("");
  }
  function add(item: MenuItem) {
    const extras:SelectedExtra[]=extraGroupsFor(item).flatMap(g=>(selectedExtraIds[g.id]||[]).map(id=>{const o=g.options.find(x=>x.id===id)!;return {option_id:o.id,group_id:g.id,group_en:g.title_en,group_ar:g.title_ar,name_en:o.name_en,name_ar:o.name_ar,price_sar:Number(o.price_sar),quantity:1};}));
    for(const g of extraGroupsFor(item)){const count=(selectedExtraIds[g.id]||[]).length;if(count<g.min_select||count>g.max_select){setError("extras");return false;}}
    const key=item.id+":"+extras.map(x=>x.option_id).sort().join(",");
    setCart(current=>{const found=current.find(line=>line.key===key);return found?current.map(line=>line.key===key?{...line,quantity:line.quantity+1}:line):[...current,{item,quantity:1,extras,key}];});
    setError("");
    return true;
  }
  function change(key:string, delta:number) {
    setCart(current => current.map(line => line.key === key ? {...line,quantity:line.quantity+delta} : line).filter(line => line.quantity > 0));
  }
  async function submitOrder() {
    if (!supabase || phone.replace(/\D/g,"").length < 9 || (orderType === "dine_in" && !tableNumber.trim())) { setError("validation"); return; }
    setSending(true); setError("");
    const { data, error: submitError } = await supabase.rpc("place_restaurant_order", {
      p_order_type: orderType, p_customer_phone: phone, p_table_number: tableNumber || null,
      p_customer_name: customerName || null, p_notes: notes,
      p_items: cart.map(line => ({menu_item_id:line.item.id,quantity:line.quantity,extras:line.extras.map(x=>({option_id:x.option_id,quantity:x.quantity}))})),
      p_whatsapp_marketing_opt_in: whatsappOffers
    });
    setSending(false);
    if (submitError || !data?.[0]) { setError("submit"); setSending(false); return; }
    setConfirmation({number:Number(data[0].order_number),total:Number(data[0].total_sar)});
    setCart([]); setCartOpen(false); setSending(false);
  }

  return <section className="ordering" dir={rtl ? "rtl" : "ltr"}>
    <header className="ordering-header">
      <a href="/" className="ordering-brand">{restaurantBrand.logoUrl ? <img src={restaurantBrand.logoUrl} alt={restaurantBrand.nameEn}/> : <span>A.</span>}<b>{restaurantBrand.nameEn}<small>{restaurantBrand.nameAr}</small></b></a>
      <a className="menu-language" href="/loyalty">{rtl ? "بطاقة الولاء" : "Loyalty"}</a><button className="menu-language" onClick={() => setLocale(rtl ? "en" : "ar")}>{rtl ? "English" : "العربية"}</button>
      <button className="cart-trigger" onClick={() => setCartOpen(true)}><ShoppingBag size={18}/>{t.cart}<i>{cart.reduce((s,l)=>s+l.quantity,0)}</i></button>
    </header>
    <section className="menu-intro"><span>FRESH FROM THE GRILL</span><h1>{t.menu}</h1><p>{t.subtitle}</p></section>
    {offersForDisplay.length>0 && <section className="menu-offers" aria-label={rtl?"العروض الحالية":"Current offers"}><div className="menu-offers-heading"><span>{rtl?"عروض خاصة":"SPECIAL OFFERS"}</span><h2>{rtl?"عروضنا الحالية":"Today’s offers"}</h2></div><div className="menu-offers-grid">{offersForDisplay.map(offer=><article className="menu-offer-card" key={offer.id}>
      {offer.image_url && <img src={offer.image_url} alt={rtl?offer.title_ar:offer.title_en}/>}
      <div className="menu-offer-copy"><b className="menu-offer-discount">{offer.discount_label || (Number(offer.discount_percent)>0 ? `${offer.discount_percent}% OFF` : "")}</b><h3>{rtl?offer.title_ar:offer.title_en}</h3><p>{rtl?offer.description_ar:offer.description_en}</p><button onClick={()=>{const target=offer.menu_item_id?document.getElementById("menu-item-"+offer.menu_item_id):document.querySelector(".category-tabs");target?.scrollIntoView({behavior:"smooth",block:"center"});}}>{offer.menu_item_id?(rtl?"عرض الصنف":"View item"):(rtl?"استكشف القائمة":"Explore menu")} <span>↗</span></button></div>
    </article>)}</div></section> }
    {loading ? <p className="menu-message">{t.loading}</p> : error==="missing-env" || error==="load" ? <p className="menu-message">{t.unavailable}</p> :
      <><div className="menu-search-wrap"><Search size={18}/><input value={searchQuery} onChange={e=>setSearchQuery(e.target.value)} placeholder={t.search} aria-label={t.search}/>{searchQuery && <button onClick={()=>setSearchQuery("")} aria-label="Clear search">×</button>}</div><nav className="category-tabs"><button className={`category-photo-card category-photo-all ${category==="all"?"active":""}`} onClick={()=>setCategory("all")}><span>{t.all}</span></button>{categories.map(c=><button key={c.id} className={`category-photo-card ${category===c.id?"active":""}`} onClick={()=>setCategory(c.id)}>{c.image_url && <><img className="category-photo-image" src={c.image_url} alt="" loading="lazy"/><span className="category-photo-shade" aria-hidden="true"/></>}<span>{rtl?c.name_ar:c.name_en}</span></button>)}</nav>
      {items.length===0 ? <p className="menu-message">{t.noItems}</p> : visibleItems.length===0 ? <p className="menu-message">{t.noResults}</p> : <section className="menu-grid">{visibleItems.map(item=><article className="menu-card" id={"menu-item-"+item.id} key={item.id}>{discountPercentFor(item)>0 && <div className="menu-item-offer">{discountPercentFor(item)}% OFF · {rtl?"خصم":"DISCOUNT"}</div>}{offersForDisplay.filter(offer=>offer.discount_scope==="menu_item" && offer.menu_item_id===item.id).map(offer=><div className="menu-item-offer" key={offer.id}>{rtl?offer.title_ar:offer.title_en}</div>)}
        {item.image_url ? <img src={item.image_url} alt={rtl?item.name_ar:item.name_en}/> : <div className="menu-image-placeholder">A.</div>}
        <div className="menu-card-body"><span className="menu-card-kicker">{t.popular}</span><h2>{rtl?item.name_ar:item.name_en}</h2><p>{rtl?item.description_ar:item.description_en}</p><button className="menu-details-link" onClick={()=>openItem(item)}>{t.details} ↗</button><div className="menu-card-bottom"><strong>{discountPercentFor(item)>0 ? <><s>{Number(item.price_sar).toFixed(2)}</s> <b>{priceFor(item).toFixed(2)}</b></> : Number(item.price_sar).toFixed(2)} {t.currency}</strong><button onClick={()=>openItem(item)}><Plus size={15}/>{t.add}</button></div></div>
      </article>)}</section>}</>}
    <footer className="ordering-footer">ASIL AL TAWOOK · JEDDAH <a className="menu-google-review" href={restaurantBrand.reviewUrl} target="_blank" rel="noopener noreferrer">{t.reviewUs} ↗</a></footer>
    {selectedItem && <div className="item-detail-backdrop" onClick={()=>setSelectedItem(null)}><section className="item-detail-panel" onClick={e=>e.stopPropagation()}><button className="item-detail-close" onClick={()=>setSelectedItem(null)} aria-label="Close"><X/></button>{selectedItem.image_url && <img className="item-detail-image" src={selectedItem.image_url} alt={rtl?selectedItem.name_ar:selectedItem.name_en}/>}<div className="item-detail-copy"><span className="menu-card-kicker">{t.popular}</span><h2>{rtl?selectedItem.name_ar:selectedItem.name_en}</h2><p>{rtl?selectedItem.description_ar:selectedItem.description_en}</p><strong>{discountPercentFor(selectedItem)>0 ? <><s>{Number(selectedItem.price_sar).toFixed(2)}</s> {priceFor(selectedItem).toFixed(2)}</> : Number(selectedItem.price_sar).toFixed(2)} {t.currency}</strong>{extraGroupsFor(selectedItem).map(g=><fieldset className="item-extra-group" key={g.id}><legend>{rtl?g.title_ar:g.title_en}{g.min_select>0?` · ${rtl?"مطلوب":"Required"} ${g.min_select}`:""}</legend><small>{g.selection_mode==="single"?(rtl?"اختر خياراً واحداً":"Choose one"):(rtl?`اختر حتى ${g.max_select}`:`Choose up to ${g.max_select}`)}</small>{g.options.map(o=><label className="item-extra-option" key={o.id}><input type={g.selection_mode==="single"?"radio":"checkbox"} name={"extra-"+g.id} checked={(selectedExtraIds[g.id]||[]).includes(o.id)} onChange={e=>setSelectedExtraIds(current=>({...current,[g.id]:g.selection_mode==="single"?(e.target.checked?[o.id]:[]):e.target.checked?[...(current[g.id]||[]),o.id].slice(0,g.max_select):(current[g.id]||[]).filter(x=>x!==o.id)}))}/><span>{rtl?o.name_ar:o.name_en}</span><b>+{Number(o.price_sar).toFixed(2)} {t.currency}</b></label>)}</fieldset>)}{error==="extras"&&<p className="form-error">{rtl?"يرجى مراجعة اختيارات الإضافات المطلوبة":"Please review the required extras selections."}</p>}<button className="place-order" onClick={()=>{if(add(selectedItem))setSelectedItem(null);}}><Plus size={17}/>{t.add} · {(priceFor(selectedItem)+extraGroupsFor(selectedItem).reduce((sum,g)=>sum+(selectedExtraIds[g.id]||[]).reduce((s,id)=>s+Number(g.options.find(o=>o.id===id)?.price_sar||0),0),0)).toFixed(2)} {t.currency}</button></div></section></div>}
    {cartCount>0 && !cartOpen && <button className="mobile-sticky-cart" onClick={()=>setCartOpen(true)}><span><ShoppingBag size={18}/>{t.cart} · {cartCount}</span><b>{total.toFixed(2)} {t.currency}</b></button>}
    {cartOpen && <div className="cart-backdrop" onClick={()=>setCartOpen(false)}><aside className="cart-panel" onClick={e=>e.stopPropagation()}>
      <div className="cart-heading"><h2>{t.cart}</h2><button onClick={()=>setCartOpen(false)}><X/></button></div>
      {cart.length===0 ? <p className="menu-message">{t.empty}</p> : <>
        {cart.map(line=><div className="cart-line" key={line.key}><div><b>{rtl?line.item.name_ar:line.item.name_en}</b>{line.extras.map(x=><small className="cart-extra-label" key={x.option_id}>+ {rtl?x.name_ar:x.name_en} · {Number(x.price_sar).toFixed(2)} SAR</small>)}<small>{((priceFor(line.item)+extrasPrice(line.extras))*line.quantity).toFixed(2)} {t.currency}</small></div><div className="quantity"><button onClick={()=>change(line.key,-1)}><Minus size={14}/></button><span>{line.quantity}</span><button onClick={()=>change(line.key,1)}><Plus size={14}/></button></div></div>)}
        <div className="cart-total"><span>{t.total}</span><b>{total.toFixed(2)} {t.currency}</b></div>{originalTotal>total && <p className="cart-discount-savings">{rtl?"وفرت":"You save"} {(originalTotal-total).toFixed(2)} {t.currency}</p>}
        <div className="checkout-fields"><label>{t.phone}<input value={phone} onChange={e=>setPhone(e.target.value)} inputMode="tel" placeholder="05XXXXXXXX"/></label><label className="marketing-optin"><input type="checkbox" checked={whatsappOffers} onChange={e=>setWhatsappOffers(e.target.checked)}/><span>{whatsappCheckoutPrompt}</span></label><label>{t.name}<input value={customerName} onChange={e=>setCustomerName(e.target.value)}/></label>{orderType==="dine_in" && <label>{t.table}<input value={tableNumber} onChange={e=>setTableNumber(e.target.value)}/></label>}<label>{t.notes}<textarea value={notes} onChange={e=>setNotes(e.target.value)}/></label></div>
        {error==="validation" && <p className="form-error">{t.required}</p>}{error==="submit" && <p className="form-error">{t.unavailable}</p>}
        <button className="place-order" disabled={sending} onClick={submitOrder}>{sending?"…":t.place}</button>
      </>}
    </aside></div>}
    {confirmation && <div className="success-backdrop"><section className="success-card"><div className="success-mark">✓</div><h2>{t.success}</h2><p>{t.order} #{confirmation.number}</p><strong>{confirmation.total.toFixed(2)} {t.currency}</strong><p>{t.thanks}</p><a className="track-order-link" href={`/track-order?order=${confirmation.number}`}>{t.track}</a><button onClick={()=>{setConfirmation(null);setPhone("");setNotes("");setWhatsappOffers(false);}}>{t.close}</button></section></div>}
  </section>;
}
