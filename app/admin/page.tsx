"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { ChartNoAxesCombined, QrCode, Gift, Palette, ChefHat, Megaphone, MessageCircle, CreditCard, Utensils, LayoutDashboard, ArrowUpRight, Plus, LogOut, Bell, Users, ClipboardList, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import "./admin.css";

type Category = { id: string; name_en: string; name_ar: string; image_url: string | null; sort_order: number; is_active: boolean };
type Item = { id: string; category_id: string | null; name_en: string; name_ar: string; description_en: string; description_ar: string; price_sar: number; image_url: string | null; is_available: boolean; sort_order: number };

const blankItem = { category_id: "", name_en: "", name_ar: "", description_en: "", description_ar: "", price_sar: "0", image_url: "", is_available: false, sort_order: "0" };

export default function AdminDashboardPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [rtl, setRtl] = useState(false);
  useEffect(() => { setRtl(window.localStorage.getItem("asil-admin-language") === "ar"); }, []);
  function toggleLanguage() { setRtl(current => { const next = !current; window.localStorage.setItem("asil-admin-language", next ? "ar" : "en"); return next; }); }
  const tx = rtl ? { workspace:"مساحة العمل", overview:"نظرة عامة", notifications:"الإشعارات", customers:"قاعدة بيانات العملاء", campaigns:"حملات واتساب", extras:"إدارة الإضافات", offers:"إدارة العروض", reports:"تقرير المبيعات اليومي", qr:"رموز QR", waiter:"لوحة النادل", loyalty:"الولاء", branding:"الهوية", kitchen:"شاشة المطبخ", cashier:"الكاشير / نقاط البيع", menu:"الأقسام والمنتجات", signOut:"تسجيل الخروج", control:"مركز التحكم", live:"النظام مباشر", management:"إدارة المطعم", heroTitle:"مركز التحكم الخاص بك.", heroDesc:"كل ما يحتاجه مطعمك في مكان واحد.", addProduct:"إضافة منتج", glance:"نظرة سريعة", restaurantOverview:"ملخص المطعم", liveData:"بيانات القائمة المباشرة", totalProducts:"إجمالي المنتجات", visible:"ظاهر للعملاء", hidden:"مخفي / بانتظار السعر", categories:"الأقسام", across:"في جميع أقسام القائمة", published:"منشور حالياً", notShown:"غير ظاهر في القائمة", groups:"مجموعات القائمة", manageMenu:"إدارة القائمة", menuDesc:"المنتجات والأقسام والأسعار والصور", openCashier:"فتح الكاشير", cashierDesc:"الطلبات وتأكيد الدفع", kitchenDisplay:"شاشة المطبخ", kitchenDesc:"متابعة الطلبات الواردة", editProduct:"تعديل المنتج", newProduct:"منتج جديد", updateProduct:"تحديث المنتج", addAProduct:"إضافة منتج", cancel:"إلغاء", productEnglish:"اسم المنتج (بالإنجليزية)", productArabic:"اسم المنتج (بالعربية)", category:"القسم", uncategorised:"بدون قسم", price:"السعر (ريال)", displayOrder:"ترتيب العرض", descriptionEnglish:"الوصف (بالإنجليزية)", descriptionArabic:"الوصف (بالعربية)", photo:"صورة المنتج", photoHelp:"ارفع JPG أو PNG أو WebP · الحد الأقصى 5 ميجابايت.", removePhoto:"إزالة الصورة", imageUrl:"أو أضف رابط الصورة", available:"متاح في قائمة العملاء", saving:"جارٍ الحفظ…", upload:"جارٍ رفع الصورة…", saveChanges:"حفظ التعديلات", createProduct:"إنشاء المنتج", manageCategories:"إدارة الأقسام", categoryEnglish:"اسم القسم (بالإنجليزية)", createCategory:"إنشاء قسم", existing:"الأقسام الحالية", products:"المنتجات", refresh:"تحديث", search:"البحث عن المنتجات…", all:"الكل", edit:"تعديل", hide:"إخفاء", publish:"نشر", visibleStatus:"ظاهر للعملاء", hiddenStatus:"مخفي عن العملاء" } : { workspace:"WORKSPACE", overview:"Overview", notifications:"Notifications", customers:"Customer Database", campaigns:"WhatsApp Campaign Centre", extras:"Extras Manager", offers:"Offers Manager", reports:"Daily Sales Report", qr:"QR Codes", waiter:"Waiter Dashboard", loyalty:"Loyalty", branding:"Branding", kitchen:"Kitchen Display", cashier:"Cashier / POS", menu:"Menu Categories & Products", signOut:"Sign out", control:"CONTROL CENTRE", live:"LIVE WORKSPACE", management:"RESTAURANT MANAGEMENT", heroTitle:"Your control centre.", heroDesc:"Everything your restaurant needs, organised in one place.", addProduct:"Add product", glance:"AT A GLANCE", restaurantOverview:"Restaurant overview", liveData:"Live menu data", totalProducts:"Total products", visible:"Visible to customers", hidden:"Hidden / price pending", categories:"Categories", across:"Across your menu", published:"Currently published", notShown:"Not shown on menu", groups:"Menu groups", manageMenu:"Manage your menu", menuDesc:"Products, categories, prices and photos", openCashier:"Open cashier / POS", cashierDesc:"Orders and payment confirmation", kitchenDisplay:"Kitchen display", kitchenDesc:"Monitor incoming orders", editProduct:"EDIT PRODUCT", newProduct:"NEW PRODUCT", updateProduct:"Update product", addAProduct:"Add a product", cancel:"Cancel", productEnglish:"Product name (English)", productArabic:"اسم المنتج (العربية)", category:"Category", uncategorised:"Uncategorised", price:"Price (SAR)", displayOrder:"Display order", descriptionEnglish:"Description (English)", descriptionArabic:"الوصف (العربية)", photo:"Product photo", photoHelp:"Upload JPG, PNG or WebP · Maximum 5 MB.", removePhoto:"Remove photo", imageUrl:"Or paste an image URL", available:"Available on customer menu", saving:"Saving…", upload:"Uploading photo…", saveChanges:"Save changes", createProduct:"Create product", manageCategories:"Manage categories", categoryEnglish:"Category name (English)", createCategory:"Create category", existing:"Existing categories", products:"Products", refresh:"Refresh", search:"Search products…", all:"All", edit:"Edit", hide:"Hide", publish:"Publish", visibleStatus:"Visible to customers", hiddenStatus:"Hidden from customers" };
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<Item | null>(null);
  const [draft, setDraft] = useState(blankItem);
  const [categoryDraft, setCategoryDraft] = useState({ name_en: "", name_ar: "" });
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [categoryUploadingId, setCategoryUploadingId] = useState<string | null>(null);

  async function load() {
    if (!supabase) { setError("Supabase environment variables are missing."); return; }
    const [cats, menu] = await Promise.all([
      supabase.from("menu_categories").select("*").order("sort_order"),
      supabase.from("menu_items").select("*").order("sort_order").order("name_en")
    ]);
    if (cats.error || menu.error) { setError(cats.error?.message || menu.error?.message || "Could not load menu."); return; }
    setCategories(cats.data || []); setItems(menu.data || []);
  }

  useEffect(() => {
    let active = true;
    async function init() {
      if (!supabase) { setError("Supabase environment variables are missing."); return; }
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { router.replace("/admin/login"); return; }
      const { data, error: roleError } = await supabase.rpc("is_restaurant_admin");
      if (roleError || data !== true) { await supabase.auth.signOut(); router.replace("/admin/login"); return; }
      if (active) { await load(); setReady(true); }
    }
    init();
    const { data: listener } = supabase?.auth.onAuthStateChange((_event, session) => {
      if (!session) router.replace("/admin/login");
    }) || { data: { subscription: { unsubscribe: () => {} } } };
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [router]);

  const filtered = useMemo(() => items.filter(item =>
    (filter === "all" || item.category_id === filter) &&
    (item.name_en.toLowerCase().includes(search.toLowerCase()) || item.name_ar.includes(search))
  ), [items, filter, search]);

  function edit(item: Item) {
    setSelected(item);
    setDraft({ category_id: item.category_id || "", name_en: item.name_en, name_ar: item.name_ar, description_en: item.description_en || "", description_ar: item.description_ar || "", price_sar: String(item.price_sar), image_url: item.image_url || "", is_available: item.is_available, sort_order: String(item.sort_order) });
    setMessage(""); setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function newItem() { setSelected(null); setDraft(blankItem); setMessage(""); setError(""); }

  async function uploadProductPhoto(file?: File) {
    if (!supabase || !file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) { setError("Choose a JPG, PNG or WebP image."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("Image must be 5 MB or smaller."); return; }
    setUploading(true); setError(""); setMessage("");
    const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
    const path = `menu/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("menu-photos").upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (uploadError) { setUploading(false); setError(`Photo upload failed: ${uploadError.message}`); return; }
    const { data } = supabase.storage.from("menu-photos").getPublicUrl(path);
    setDraft(current => ({ ...current, image_url: data.publicUrl }));
    setUploading(false); setMessage("Photo uploaded. Save the product to publish the image.");
  }

  async function uploadCategoryPhoto(category: Category, file?: File) {
    if (!supabase || !file) return;
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) { setError("Choose a JPG, PNG or WebP image."); return; }
    if (file.size > 5 * 1024 * 1024) { setError("Image must be 5 MB or smaller."); return; }
    setCategoryUploadingId(category.id); setError(""); setMessage("");
    const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
    const path = `categories/${category.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage.from("menu-photos").upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });
    if (uploadError) { setCategoryUploadingId(null); setError(`Category photo upload failed: ${uploadError.message}`); return; }
    const { data } = supabase.storage.from("menu-photos").getPublicUrl(path);
    const { error: updateError } = await supabase.from("menu_categories").update({ image_url: data.publicUrl }).eq("id", category.id);
    setCategoryUploadingId(null);
    if (updateError) { setError(`Photo uploaded, but category could not be updated: ${updateError.message}`); return; }
    setMessage(`Photo saved for ${category.name_en}.`); await load();
  }

  async function removeCategoryPhoto(category: Category) {
    if (!supabase) return;
    setBusy(true); setError(""); setMessage("");
    const { error: updateError } = await supabase.from("menu_categories").update({ image_url: null }).eq("id", category.id);
    setBusy(false);
    if (updateError) { setError(updateError.message); return; }
    setMessage(`Photo removed from ${category.name_en}.`); await load();
  }

  async function saveItem(event: FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    if (!draft.name_en.trim() || !draft.name_ar.trim() || !Number.isFinite(Number(draft.price_sar)) || Number(draft.price_sar) < 0) { setError("Enter both product names and a valid price."); return; }
    setBusy(true); setError(""); setMessage("");
    const payload = { category_id: draft.category_id || null, name_en: draft.name_en.trim(), name_ar: draft.name_ar.trim(), description_en: draft.description_en, description_ar: draft.description_ar, price_sar: Number(draft.price_sar), image_url: draft.image_url.trim() || null, is_available: draft.is_available, sort_order: Number(draft.sort_order) || 0, updated_at: new Date().toISOString() };
    const result = selected
      ? await supabase.from("menu_items").update(payload).eq("id", selected.id)
      : await supabase.from("menu_items").insert(payload);
    setBusy(false);
    if (result.error) { setError(result.error.message); return; }
    setMessage(selected ? "Product updated." : "Product created.");
    newItem(); await load();
  }

  async function addCategory(event: FormEvent) {
    event.preventDefault();
    if (!supabase || !categoryDraft.name_en.trim() || !categoryDraft.name_ar.trim()) return;
    setBusy(true); setError(""); setMessage("");
    const { error: insertError } = await supabase.from("menu_categories").insert({ name_en: categoryDraft.name_en.trim(), name_ar: categoryDraft.name_ar.trim(), sort_order: categories.length, is_active: true });
    setBusy(false);
    if (insertError) { setError(insertError.message); return; }
    setCategoryDraft({ name_en: "", name_ar: "" }); setMessage("Category created."); await load();
  }

  async function deleteCategory(category: Category) {
    if (!supabase) return;
    setError(""); setMessage("");
    setBusy(true);
    const { count, error: countError } = await supabase
      .from("menu_items")
      .select("id", { count: "exact", head: true })
      .eq("category_id", category.id);
    if (countError) { setBusy(false); setError(countError.message); return; }
    if ((count || 0) > 0) {
      setBusy(false);
      setError(`Cannot delete "${category.name_en}" because it still contains ${count} product(s). Move those products to another category or delete them separately first.`);
      return;
    }
    if (!window.confirm(`Delete the empty category "${category.name_en}" / "${category.name_ar}"?`)) {
      setBusy(false); return;
    }
    const { error: deleteError } = await supabase.from("menu_categories").delete().eq("id", category.id);
    setBusy(false);
    if (deleteError) { setError(deleteError.message); return; }
    if (filter === category.id) setFilter("all");
    setMessage("Category deleted. No products were deleted.");
    await load();
  }

  async function toggleAvailability(item: Item) {
    if (!supabase) return;
    const { error: updateError } = await supabase.from("menu_items").update({ is_available: !item.is_available, updated_at: new Date().toISOString() }).eq("id", item.id);
    if (updateError) setError(updateError.message); else await load();
  }

  async function signOut() { await supabase?.auth.signOut(); router.replace("/admin/login"); }

  if (!ready) return <main className="admin-shell"><p className="admin-muted">{error || "Checking administrator access…"}</p></main>;

  return <main className={`admin-dashboard${rtl ? " admin-rtl" : ""}`} dir={rtl ? "rtl" : "ltr"}>
    <aside className="admin-sidebar">
      <a className="admin-sidebar-brand" href="/" aria-label="ASIL AL TAWOOK home">
        <span className="admin-sidebar-mark">A<span>.</span></span>
        <span><b>ASIL AL TAWOOK</b><small>RESTAURANT CONTROL</small></span>
      </a>
      <div className="admin-sidebar-label">{tx.workspace}</div>
      <nav className="admin-sidebar-nav" aria-label="Admin sections">
        <a className="active" href="/admin"><LayoutDashboard size={18}/><span>{tx.overview}</span><i>●</i></a>
        <a href="/admin/notifications"><Bell size={18}/><span>{tx.notifications}</span><ArrowUpRight size={14}/></a>
        <a href="/admin/customers"><Users size={18}/><span>{tx.customers}</span><ArrowUpRight size={14}/></a>
        <a href="/admin/campaigns"><MessageCircle size={18}/><span>{tx.campaigns}</span><ArrowUpRight size={14}/></a>
        <a href="/admin/extras"><SlidersHorizontal size={17}/>{tx.extras}</a><a href="/admin/offers"><Megaphone size={18}/><span>{tx.offers}</span><ArrowUpRight size={14}/></a>
        <a href="/admin/reports"><ChartNoAxesCombined size={18}/><span>{tx.reports}</span><ArrowUpRight size={14}/></a>
        <a href="/admin/qr-codes"><QrCode size={18}/><span>{tx.qr}</span><ArrowUpRight size={14}/></a>
        <a href="/waiter"><ClipboardList size={18}/><span>{tx.waiter}</span><ArrowUpRight size={14}/></a>
        <a href="/admin/loyalty"><Gift size={18}/><span>{tx.loyalty}</span><ArrowUpRight size={14}/></a>
        <a href="/admin/branding"><Palette size={18}/><span>{tx.branding}</span><ArrowUpRight size={14}/></a>
        <a href="/admin/kitchen"><ChefHat size={18}/><span>{tx.kitchen}</span><ArrowUpRight size={14}/></a>
        <a href="/admin/cashier"><CreditCard size={18}/><span>{tx.cashier}</span><ArrowUpRight size={14}/></a>
        <a href="#menu-management"><Utensils size={18}/><span>{tx.menu}</span><ArrowUpRight size={14}/></a>
      </nav>
      <div className="admin-sidebar-bottom">
        <div className="admin-sidebar-status"><span></span><div><b>All systems ready</b><small>Restaurant workspace</small></div></div>
        <button className="admin-sidebar-signout" onClick={signOut}><LogOut size={16}/> {tx.signOut}</button>
      </div>
    </aside>

    <div className="admin-main">
      <header className="admin-mainbar">
        <div><span className="admin-mainbar-eyebrow">ASIL AL TAWOOK <span>/</span> {tx.control}</span><b>{tx.overview}</b></div>
        <div className="admin-mainbar-right"><button type="button" className="admin-language-toggle" onClick={toggleLanguage}>{rtl ? "English" : "العربية"}</button><span className="admin-live-indicator"><i></i> {tx.live}</span><span className="admin-mainbar-avatar">A.</span></div>
      </header>

      <section className="admin-overview">
        <div className="admin-overview-hero">
          <div><p className="admin-kicker">{tx.management}</p><h1>{tx.heroTitle}</h1><p>{tx.heroDesc}</p></div>
          <button className="admin-overview-add" onClick={newItem}><Plus size={17}/> {tx.addProduct}</button>
          <div className="admin-overview-decoration">A.</div>
        </div>

        {(message || error) && <p className={error ? "admin-error admin-alert" : "admin-success admin-alert"}>{error || message}</p>}

        <div className="admin-overview-section-title"><div><p className="admin-kicker">{tx.glance}</p><h2>{tx.restaurantOverview}</h2></div><span>{tx.liveData}</span></div>
        <section className="admin-stats">
          <article><span>{tx.totalProducts}</span><b>{items.length}</b><small>{tx.across}</small></article>
          <article><span>{tx.visible}</span><b>{items.filter(x=>x.is_available).length}</b><small>{tx.published}</small></article>
          <article><span>{tx.hidden}</span><b>{items.filter(x=>!x.is_available).length}</b><small>{tx.notShown}</small></article>
          <article><span>{tx.categories}</span><b>{categories.length}</b><small>{tx.groups}</small></article>
        </section>

        <section className="admin-quick-actions">
          <a href="#menu-management" className="admin-quick-card admin-quick-primary"><span className="admin-quick-icon"><Utensils size={20}/></span><span><b>{tx.manageMenu}</b><small>{tx.menuDesc}</small></span><ArrowUpRight size={17}/></a>
          <a href="/admin/cashier" className="admin-quick-card"><span className="admin-quick-icon"><CreditCard size={20}/></span><span><b>{tx.openCashier}</b><small>{tx.cashierDesc}</small></span><ArrowUpRight size={17}/></a>
          <a href="/admin/kitchen" className="admin-quick-card"><span className="admin-quick-icon"><ChefHat size={20}/></span><span><b>{tx.kitchenDisplay}</b><small>{tx.kitchenDesc}</small></span><ArrowUpRight size={17}/></a>
        </section>
      </section>

      <section className="admin-workspace" id="menu-management">
        <div className="admin-editor">
          <div className="admin-section-heading"><div><p className="admin-kicker">{selected ? tx.editProduct : tx.newProduct}</p><h2>{selected ? tx.updateProduct : tx.addAProduct}</h2></div>{selected && <button className="admin-outline" onClick={newItem}>{tx.cancel}</button>}</div>
          <form className="admin-form admin-product-form" onSubmit={saveItem}>
            <label>{tx.productEnglish}<input required value={draft.name_en} onChange={e=>setDraft({...draft,name_en:e.target.value})}/></label>
            <label>اسم المنتج (العربية)<input required dir="rtl" value={draft.name_ar} onChange={e=>setDraft({...draft,name_ar:e.target.value})}/></label>
            <label>{tx.category}<select value={draft.category_id} onChange={e=>setDraft({...draft,category_id:e.target.value})}><option value="">{tx.uncategorised}</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name_en} / {c.name_ar}</option>)}</select></label>
            <div className="admin-two-col"><label>{tx.price}<input type="number" min="0" step="0.01" required value={draft.price_sar} onChange={e=>setDraft({...draft,price_sar:e.target.value})}/></label><label>{tx.displayOrder}<input type="number" value={draft.sort_order} onChange={e=>setDraft({...draft,sort_order:e.target.value})}/></label></div>
            <label>{tx.descriptionEnglish}<textarea rows={2} value={draft.description_en} onChange={e=>setDraft({...draft,description_en:e.target.value})}/></label>
            <label>الوصف (العربية)<textarea rows={2} dir="rtl" value={draft.description_ar} onChange={e=>setDraft({...draft,description_ar:e.target.value})}/></label>
            <label>{tx.photo}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading || busy} onChange={e=>uploadProductPhoto(e.target.files?.[0])}/><small>{tx.photoHelp} Supabase.</small></label>{draft.image_url && <div className="admin-photo-preview"><img src={draft.image_url} alt="Product preview"/><button type="button" className="admin-text-button" onClick={()=>setDraft({...draft,image_url:""})}>{tx.removePhoto}</button></div>}<label>{tx.imageUrl} <input type="url" placeholder="https://…" value={draft.image_url} onChange={e=>setDraft({...draft,image_url:e.target.value})}/></label>
            <label className="admin-check"><input type="checkbox" checked={draft.is_available} onChange={e=>setDraft({...draft,is_available:e.target.checked})}/> {tx.available}</label>
            <button className="admin-primary" disabled={busy}>{busy ? tx.saving : uploading ? tx.upload : selected ? tx.saveChanges : tx.createProduct}</button>
          </form>
          <div className="admin-category-box"><h3>{tx.manageCategories}</h3><form onSubmit={addCategory} className="admin-form"><label>{tx.categoryEnglish}<input value={categoryDraft.name_en} onChange={e=>setCategoryDraft({...categoryDraft,name_en:e.target.value})} required/></label><label>اسم القسم (العربية)<input dir="rtl" value={categoryDraft.name_ar} onChange={e=>setCategoryDraft({...categoryDraft,name_ar:e.target.value})} required/></label><button className="admin-outline" disabled={busy}>＋ {tx.createCategory}</button></form>
            <div className="admin-category-list"><h4>{tx.existing}</h4>{categories.map(category => {
              const productCount = items.filter(item => item.category_id === category.id).length;
              return <div className="admin-category-row" key={category.id}>
                <div className="admin-category-identity">
                  <div className="admin-category-photo-preview" style={{ position: "relative", display: "block", flex: "0 0 52px", width: 52, minWidth: 52, maxWidth: 52, height: 44, minHeight: 44, maxHeight: 44, overflow: "hidden", borderRadius: 7, contain: "strict" }}>{category.image_url ? <img src={category.image_url} alt={`${category.name_en} category`} style={{ position: "absolute", inset: 0, display: "block", width: 52, minWidth: 52, maxWidth: 52, height: 44, minHeight: 44, maxHeight: 44, objectFit: "cover" }} /> : <span style={{ width: "100%", height: "100%", display: "grid", placeItems: "center" }}>＋</span>}</div>
                  <span><b>{category.name_en}</b><small>{category.name_ar} · {productCount} product(s)</small></span>
                </div>
                <div className="admin-category-actions">
                  <label className="admin-category-upload" aria-disabled={busy || categoryUploadingId === category.id}>
                    {categoryUploadingId === category.id ? "Uploading…" : category.image_url ? "Change photo" : "Upload photo"}
                    <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || categoryUploadingId !== null} onChange={e => { uploadCategoryPhoto(category, e.target.files?.[0]); e.currentTarget.value = ""; }} />
                  </label>
                  {category.image_url && <button type="button" className="admin-text-button" disabled={busy || categoryUploadingId !== null} onClick={() => removeCategoryPhoto(category)}>Remove photo</button>}
                  <button type="button" className="admin-text-button admin-danger-button" disabled={busy || categoryUploadingId !== null || productCount > 0} title={productCount > 0 ? "Move or delete products first" : "Delete empty category"} onClick={() => deleteCategory(category)}>Delete</button>
                </div>
              </div>;
            })}</div>
          </div>
        </div>
        <div className="admin-list-panel">
          <div className="admin-section-heading"><div><p className="admin-kicker">YOUR MENU</p><h2>{tx.products}</h2></div><button className="admin-outline" onClick={load}>{tx.refresh}</button></div>
          <input className="admin-search" placeholder={tx.search} value={search} onChange={e=>setSearch(e.target.value)}/>
          <div className="admin-filters"><button className={filter==="all"?"active":""} onClick={()=>setFilter("all")}>{tx.all}</button>{categories.map(c=><button key={c.id} className={filter===c.id?"active":""} onClick={()=>setFilter(c.id)}>{c.name_en}</button>)}</div>
          <div className="admin-product-list">{filtered.map(item=><article className="admin-product-row" key={item.id}>
            <div className="admin-product-thumb">{item.image_url ? <img src={item.image_url} alt=""/> : <span>A.</span>}</div>
            <div className="admin-product-info"><b>{item.name_en}</b><small>{item.name_ar}</small><strong>{Number(item.price_sar).toFixed(2)} SAR</strong><span className={item.is_available?"admin-live":"admin-hidden"}>{item.is_available?"Visible to customers":"Hidden from customers"}</span></div>
            <div className="admin-product-actions"><button className="admin-outline" onClick={()=>edit(item)}>{tx.edit}</button><button className="admin-text-button" onClick={()=>toggleAvailability(item)}>{item.is_available?"Hide":"Publish"}</button></div>
          </article>)}</div>
        </div>
      </section>
    </div>
  </main>;
}
