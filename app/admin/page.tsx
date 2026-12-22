"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { ChartNoAxesCombined, QrCode, Gift, Palette, ChefHat, Megaphone, CreditCard, Utensils, LayoutDashboard, ArrowUpRight, Plus, LogOut, Bell, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import "./admin.css";

type Category = { id: string; name_en: string; name_ar: string; sort_order: number; is_active: boolean };
type Item = { id: string; category_id: string | null; name_en: string; name_ar: string; description_en: string; description_ar: string; price_sar: number; image_url: string | null; is_available: boolean; sort_order: number };

const blankItem = { category_id: "", name_en: "", name_ar: "", description_en: "", description_ar: "", price_sar: "0", image_url: "", is_available: false, sort_order: "0" };

export default function AdminDashboardPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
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

  return <main className="admin-dashboard">
    <aside className="admin-sidebar">
      <a className="admin-sidebar-brand" href="/" aria-label="ASIL AL TAWOOK home">
        <span className="admin-sidebar-mark">A<span>.</span></span>
        <span><b>ASIL AL TAWOOK</b><small>RESTAURANT CONTROL</small></span>
      </a>
      <div className="admin-sidebar-label">WORKSPACE</div>
      <nav className="admin-sidebar-nav" aria-label="Admin sections">
        <a className="active" href="/admin"><LayoutDashboard size={18}/><span>Overview</span><i>●</i></a>
        <a href="/admin/notifications"><Bell size={18}/><span>Notifications</span><ArrowUpRight size={14}/></a>
        <a href="/admin/customers"><Users size={18}/><span>Customer Database</span><ArrowUpRight size={14}/></a>
        <a href="/admin/offers"><Megaphone size={18}/><span>Offers Manager</span><ArrowUpRight size={14}/></a>
        <a href="/admin/reports"><ChartNoAxesCombined size={18}/><span>Daily Sales Report</span><ArrowUpRight size={14}/></a>
        <a href="/admin/qr-codes"><QrCode size={18}/><span>QR Codes</span><ArrowUpRight size={14}/></a>
        <a href="/admin/loyalty"><Gift size={18}/><span>Loyalty</span><ArrowUpRight size={14}/></a>
        <a href="/admin/branding"><Palette size={18}/><span>Branding</span><ArrowUpRight size={14}/></a>
        <a href="/admin/kitchen"><ChefHat size={18}/><span>Kitchen Display</span><ArrowUpRight size={14}/></a>
        <a href="/admin/cashier"><CreditCard size={18}/><span>Cashier / POS</span><ArrowUpRight size={14}/></a>
        <a href="#menu-management"><Utensils size={18}/><span>Menu Categories &amp; Products</span><ArrowUpRight size={14}/></a>
      </nav>
      <div className="admin-sidebar-bottom">
        <div className="admin-sidebar-status"><span></span><div><b>All systems ready</b><small>Restaurant workspace</small></div></div>
        <button className="admin-sidebar-signout" onClick={signOut}><LogOut size={16}/> Sign out</button>
      </div>
    </aside>

    <div className="admin-main">
      <header className="admin-mainbar">
        <div><span className="admin-mainbar-eyebrow">ASIL AL TAWOOK <span>/</span> CONTROL CENTRE</span><b>Overview</b></div>
        <div className="admin-mainbar-right"><span className="admin-live-indicator"><i></i> LIVE WORKSPACE</span><span className="admin-mainbar-avatar">A.</span></div>
      </header>

      <section className="admin-overview">
        <div className="admin-overview-hero">
          <div><p className="admin-kicker">RESTAURANT MANAGEMENT</p><h1>Your control centre.</h1><p>Everything your restaurant needs, organised in one place.</p></div>
          <button className="admin-overview-add" onClick={newItem}><Plus size={17}/> Add product</button>
          <div className="admin-overview-decoration">A.</div>
        </div>

        {(message || error) && <p className={error ? "admin-error admin-alert" : "admin-success admin-alert"}>{error || message}</p>}

        <div className="admin-overview-section-title"><div><p className="admin-kicker">AT A GLANCE</p><h2>Restaurant overview</h2></div><span>Live menu data</span></div>
        <section className="admin-stats">
          <article><span>Total products</span><b>{items.length}</b><small>Across your menu</small></article>
          <article><span>Visible to customers</span><b>{items.filter(x=>x.is_available).length}</b><small>Currently published</small></article>
          <article><span>Hidden / price pending</span><b>{items.filter(x=>!x.is_available).length}</b><small>Not shown on menu</small></article>
          <article><span>Categories</span><b>{categories.length}</b><small>Menu groups</small></article>
        </section>

        <section className="admin-quick-actions">
          <a href="#menu-management" className="admin-quick-card admin-quick-primary"><span className="admin-quick-icon"><Utensils size={20}/></span><span><b>Manage your menu</b><small>Products, categories, prices and photos</small></span><ArrowUpRight size={17}/></a>
          <a href="/admin/cashier" className="admin-quick-card"><span className="admin-quick-icon"><CreditCard size={20}/></span><span><b>Open cashier / POS</b><small>Orders and payment confirmation</small></span><ArrowUpRight size={17}/></a>
          <a href="/admin/kitchen" className="admin-quick-card"><span className="admin-quick-icon"><ChefHat size={20}/></span><span><b>Kitchen display</b><small>Monitor incoming orders</small></span><ArrowUpRight size={17}/></a>
        </section>
      </section>

      <section className="admin-workspace" id="menu-management">
        <div className="admin-editor">
          <div className="admin-section-heading"><div><p className="admin-kicker">{selected ? "EDIT PRODUCT" : "NEW PRODUCT"}</p><h2>{selected ? "Update product" : "Add a product"}</h2></div>{selected && <button className="admin-outline" onClick={newItem}>Cancel</button>}</div>
          <form className="admin-form admin-product-form" onSubmit={saveItem}>
            <label>Product name (English)<input required value={draft.name_en} onChange={e=>setDraft({...draft,name_en:e.target.value})}/></label>
            <label>اسم المنتج (العربية)<input required dir="rtl" value={draft.name_ar} onChange={e=>setDraft({...draft,name_ar:e.target.value})}/></label>
            <label>Category<select value={draft.category_id} onChange={e=>setDraft({...draft,category_id:e.target.value})}><option value="">Uncategorised</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name_en} / {c.name_ar}</option>)}</select></label>
            <div className="admin-two-col"><label>Price (SAR)<input type="number" min="0" step="0.01" required value={draft.price_sar} onChange={e=>setDraft({...draft,price_sar:e.target.value})}/></label><label>Display order<input type="number" value={draft.sort_order} onChange={e=>setDraft({...draft,sort_order:e.target.value})}/></label></div>
            <label>Description (English)<textarea rows={2} value={draft.description_en} onChange={e=>setDraft({...draft,description_en:e.target.value})}/></label>
            <label>الوصف (العربية)<textarea rows={2} dir="rtl" value={draft.description_ar} onChange={e=>setDraft({...draft,description_ar:e.target.value})}/></label>
            <label>Product photo<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading || busy} onChange={e=>uploadProductPhoto(e.target.files?.[0])}/><small>Upload JPG, PNG or WebP · Maximum 5 MB. The photo is stored in Supabase.</small></label>{draft.image_url && <div className="admin-photo-preview"><img src={draft.image_url} alt="Product preview"/><button type="button" className="admin-text-button" onClick={()=>setDraft({...draft,image_url:""})}>Remove photo</button></div>}<label>Or paste an image URL <input type="url" placeholder="https://…" value={draft.image_url} onChange={e=>setDraft({...draft,image_url:e.target.value})}/></label>
            <label className="admin-check"><input type="checkbox" checked={draft.is_available} onChange={e=>setDraft({...draft,is_available:e.target.checked})}/> Available on customer menu</label>
            <button className="admin-primary" disabled={busy}>{busy ? "Saving…" : uploading ? "Uploading photo…" : selected ? "Save changes" : "Create product"}</button>
          </form>
          <div className="admin-category-box"><h3>Manage categories</h3><form onSubmit={addCategory} className="admin-form"><label>Category name (English)<input value={categoryDraft.name_en} onChange={e=>setCategoryDraft({...categoryDraft,name_en:e.target.value})} required/></label><label>اسم القسم (العربية)<input dir="rtl" value={categoryDraft.name_ar} onChange={e=>setCategoryDraft({...categoryDraft,name_ar:e.target.value})} required/></label><button className="admin-outline" disabled={busy}>＋ Create category</button></form>
            <div className="admin-category-list"><h4>Existing categories</h4>{categories.map(category => {
              const productCount = items.filter(item => item.category_id === category.id).length;
              return <div className="admin-category-row" key={category.id}>
                <span><b>{category.name_en}</b><small>{category.name_ar} · {productCount} product(s)</small></span>
                <button type="button" className="admin-text-button admin-danger-button" disabled={busy || productCount > 0} title={productCount > 0 ? "Move or delete products first" : "Delete empty category"} onClick={() => deleteCategory(category)}>Delete</button>
              </div>;
            })}</div>
          </div>
        </div>
        <div className="admin-list-panel">
          <div className="admin-section-heading"><div><p className="admin-kicker">YOUR MENU</p><h2>Products</h2></div><button className="admin-outline" onClick={load}>Refresh</button></div>
          <input className="admin-search" placeholder="Search products…" value={search} onChange={e=>setSearch(e.target.value)}/>
          <div className="admin-filters"><button className={filter==="all"?"active":""} onClick={()=>setFilter("all")}>All</button>{categories.map(c=><button key={c.id} className={filter===c.id?"active":""} onClick={()=>setFilter(c.id)}>{c.name_en}</button>)}</div>
          <div className="admin-product-list">{filtered.map(item=><article className="admin-product-row" key={item.id}>
            <div className="admin-product-thumb">{item.image_url ? <img src={item.image_url} alt=""/> : <span>A.</span>}</div>
            <div className="admin-product-info"><b>{item.name_en}</b><small>{item.name_ar}</small><strong>{Number(item.price_sar).toFixed(2)} SAR</strong><span className={item.is_available?"admin-live":"admin-hidden"}>{item.is_available?"Visible to customers":"Hidden from customers"}</span></div>
            <div className="admin-product-actions"><button className="admin-outline" onClick={()=>edit(item)}>Edit</button><button className="admin-text-button" onClick={()=>toggleAvailability(item)}>{item.is_available?"Hide":"Publish"}</button></div>
          </article>)}</div>
        </div>
      </section>
    </div>
  </main>;
}
