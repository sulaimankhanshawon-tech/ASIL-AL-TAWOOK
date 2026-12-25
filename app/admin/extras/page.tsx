"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, RefreshCw, ArrowLeft } from "lucide-react";
import { supabase } from "@/lib/supabase";
import "../admin.css";

type MenuChoice={id:string;name_en:string;name_ar:string};
type ExtraOption={id:string;group_id:string;name_en:string;name_ar:string;price_sar:number;is_active:boolean;sort_order:number};
type ExtraGroup={id:string;title_en:string;title_ar:string;scope:"whole_menu"|"menu_item";menu_item_id:string|null;selection_mode:"single"|"multiple";min_select:number;max_select:number;is_active:boolean;sort_order:number;options:ExtraOption[]};

const blankGroup=()=>({title_en:"",title_ar:"",scope:"whole_menu" as "whole_menu"|"menu_item",menu_item_id:"",selection_mode:"multiple" as "single"|"multiple",min_select:"0",max_select:"10"});
const blankOption=()=>({name_en:"",name_ar:"",price_sar:"0"});

export default function ExtrasManagerPage(){
 const router=useRouter();
 const [groups,setGroups]=useState<ExtraGroup[]>([]);
 const [items,setItems]=useState<MenuChoice[]>([]);
 const [group,setGroup]=useState(blankGroup());
 const [option,setOption]=useState(blankOption());
 const [selected,setSelected]=useState("");
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [rtl,setRtl]=useState(false);
 useEffect(()=>{setRtl(window.localStorage.getItem("asil-admin-language")==="ar");},[]);
 const tx=rtl?{title:"إدارة الإضافات",back:"لوحة التحكم",intro:"إضافات عامة أو خاصة بكل صنف.",group:"مجموعة إضافات",en:"الاسم بالإنجليزية",ar:"الاسم بالعربية",scope:"التطبيق",all:"القائمة بالكامل",item:"صنف محدد",choose:"اختر الصنف",mode:"نوع الاختيار",single:"اختيار واحد",multiple:"اختيارات متعددة",min:"الحد الأدنى",max:"الحد الأقصى",create:"إنشاء المجموعة",options:"خيارات المجموعة",optionEn:"اسم الإضافة بالإنجليزية",optionAr:"اسم الإضافة بالعربية",price:"السعر (ريال)",add:"إضافة الخيار",groups:"المجموعات الحالية",none:"لا توجد مجموعات بعد.",remove:"حذف",active:"مفعلة",inactive:"متوقفة",save:"حفظ",loading:"جارٍ التحميل…"}:{title:"Extras Manager",back:"Admin dashboard",intro:"Create extras for the whole menu or selected dishes.",group:"New extras group",en:"Group name (English)",ar:"Group name (Arabic)",scope:"Applies to",all:"Whole menu",item:"Individual item",choose:"Choose menu item",mode:"Selection mode",single:"Choose one",multiple:"Choose multiple",min:"Minimum selections",max:"Maximum selections",create:"Create group",options:"Group options",optionEn:"Extra name (English)",optionAr:"Extra name (Arabic)",price:"Price (SAR)",add:"Add option",groups:"Existing groups",none:"No extras groups yet.",remove:"Delete",active:"Active",inactive:"Inactive",save:"Save",loading:"Loading…"};
 const load=useCallback(async()=>{
  if(!supabase){setError("Supabase environment variables are missing.");setLoading(false);return;}
  setLoading(true);
  const [g,o,m]=await Promise.all([
   supabase.from("restaurant_extra_groups").select("*").order("sort_order").order("created_at",{ascending:false}),
   supabase.from("restaurant_extra_options").select("*").order("sort_order"),
   supabase.from("menu_items").select("id,name_en,name_ar").order("name_en")
  ]);
  if(g.error||o.error||m.error){setError(g.error?.message||o.error?.message||m.error?.message||"Could not load extras.");}
  else{
   const options=(o.data||[]) as ExtraOption[];
   setGroups(((g.data||[]) as Omit<ExtraGroup,"options">[]).map(x=>({...x,options:options.filter(v=>v.group_id===x.id)})));
   setItems((m.data||[]) as MenuChoice[]);setError("");
  }
  setLoading(false);
 },[]);
 useEffect(()=>{
  let active=true;
  async function init(){
   if(!supabase)return;
   const {data:{session}}=await supabase.auth.getSession();
   if(!session){router.replace("/admin/login");return;}
   const {data:admin,error:roleError}=await supabase.rpc("is_restaurant_admin");
   if(roleError||admin!==true){await supabase.auth.signOut();router.replace("/admin/login");return;}
   if(active)await load();
  }
  void init();
  return()=>{active=false;};
 },[router,load]);
 async function createGroup(e:FormEvent){
  e.preventDefault();if(!supabase)return;
  if(!group.title_en.trim()||!group.title_ar.trim()||(group.scope==="menu_item"&&!group.menu_item_id)){setError("Complete the group names and item assignment.");return;}
  const min=Number(group.min_select),max=Number(group.max_select);
  if(!Number.isInteger(min)||!Number.isInteger(max)||min<0||max<1||min>max){setError("Check the minimum and maximum selections.");return;}
  setBusy(true);setError("");setMessage("");
  const {data,error:saveError}=await supabase.from("restaurant_extra_groups").insert({title_en:group.title_en.trim(),title_ar:group.title_ar.trim(),scope:group.scope,menu_item_id:group.scope==="menu_item"?group.menu_item_id:null,selection_mode:group.selection_mode,min_select:min,max_select:max}).select("id").single();
  setBusy(false);
  if(saveError){setError(saveError.message);return;}
  setSelected(data.id);setGroup(blankGroup());setMessage("Extras group created.");await load();
 }
 async function addOption(e:FormEvent){
  e.preventDefault();if(!supabase||!selected)return;
  const price=Number(option.price_sar);
  if(!option.name_en.trim()||!option.name_ar.trim()||!Number.isFinite(price)||price<0){setError("Enter both names and a valid price.");return;}
  setBusy(true);setError("");setMessage("");
  const {error:saveError}=await supabase.from("restaurant_extra_options").insert({group_id:selected,name_en:option.name_en.trim(),name_ar:option.name_ar.trim(),price_sar:price});
  setBusy(false);if(saveError){setError(saveError.message);return;}
  setOption(blankOption());setMessage("Extra option added.");await load();
 }
 async function toggleGroup(g:ExtraGroup){
  if(!supabase)return;const {error:e}=await supabase.from("restaurant_extra_groups").update({is_active:!g.is_active}).eq("id",g.id);
  if(e)setError(e.message);else await load();
 }
 async function toggleOption(o:ExtraOption){
  if(!supabase)return;const {error:e}=await supabase.from("restaurant_extra_options").update({is_active:!o.is_active}).eq("id",o.id);
  if(e)setError(e.message);else await load();
 }
 async function deleteGroup(id:string){
  if(!supabase||!window.confirm("Delete this extras group and its options?"))return;
  const {error:e}=await supabase.from("restaurant_extra_groups").delete().eq("id",id);
  if(e)setError(e.message);else{if(selected===id)setSelected("");await load();}
 }
 return <main className="admin-shell extras-manager-page" dir={rtl?"rtl":"ltr"}>
  <header className="admin-topbar"><a href="/admin" className="admin-back"><ArrowLeft size={16}/>{tx.back}</a><button className="admin-language" onClick={()=>{const next=!rtl;setRtl(next);window.localStorage.setItem("asil-admin-language",next?"ar":"en");}}>{rtl?"English":"العربية"}</button></header>
  <section className="admin-page-heading"><span>MENU CONFIGURATION</span><h1>{tx.title}</h1><p>{tx.intro}</p></section>
  <section className="admin-panel">
   <h2>{tx.group}</h2><form className="admin-form-grid" onSubmit={createGroup}>
    <label>{tx.en}<input value={group.title_en} onChange={e=>setGroup({...group,title_en:e.target.value})}/></label>
    <label>{tx.ar}<input value={group.title_ar} onChange={e=>setGroup({...group,title_ar:e.target.value})}/></label>
    <label>{tx.scope}<select value={group.scope} onChange={e=>setGroup({...group,scope:e.target.value as "whole_menu"|"menu_item"})}><option value="whole_menu">{tx.all}</option><option value="menu_item">{tx.item}</option></select></label>
    {group.scope==="menu_item"&&<label>{tx.choose}<select value={group.menu_item_id} onChange={e=>setGroup({...group,menu_item_id:e.target.value})}><option value="">{tx.choose}</option>{items.map(i=><option key={i.id} value={i.id}>{i.name_en} / {i.name_ar}</option>)}</select></label>}
    <label>{tx.mode}<select value={group.selection_mode} onChange={e=>setGroup({...group,selection_mode:e.target.value as "single"|"multiple"})}><option value="single">{tx.single}</option><option value="multiple">{tx.multiple}</option></select></label>
    <label>{tx.min}<input type="number" min="0" value={group.min_select} onChange={e=>setGroup({...group,min_select:e.target.value})}/></label>
    <label>{tx.max}<input type="number" min="1" value={group.max_select} onChange={e=>setGroup({...group,max_select:e.target.value})}/></label>
    <button type="submit" disabled={busy}>{busy? "…":tx.create}</button>
   </form>
  </section>
  <section className="admin-panel">
   <h2>{tx.options}</h2><form className="admin-form-grid" onSubmit={addOption}>
    <label>Group<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose group</option>{groups.map(g=><option key={g.id} value={g.id}>{g.title_en}</option>)}</select></label>
    <label>{tx.optionEn}<input value={option.name_en} onChange={e=>setOption({...option,name_en:e.target.value})}/></label>
    <label>{tx.optionAr}<input value={option.name_ar} onChange={e=>setOption({...option,name_ar:e.target.value})}/></label>
    <label>{tx.price}<input type="number" min="0" step="0.01" value={option.price_sar} onChange={e=>setOption({...option,price_sar:e.target.value})}/></label>
    <button type="submit" disabled={busy||!selected}>{busy?"…":tx.add}</button>
   </form>
  </section>
  <section className="admin-panel"><div className="admin-section-title"><h2>{tx.groups}</h2><button onClick={()=>void load()}><RefreshCw size={15}/></button></div>
   {loading?<p>{tx.loading}</p>:groups.length===0?<p>{tx.none}</p>:groups.map(g=><article className="extras-admin-group" key={g.id}>
    <div className="extras-admin-group-head"><div><h3>{g.title_en} / {g.title_ar}</h3><p>{g.scope==="whole_menu"?tx.all:items.find(i=>i.id===g.menu_item_id)?.name_en||tx.item} · {g.selection_mode} · {g.min_select}–{g.max_select}</p></div><div><button onClick={()=>void toggleGroup(g)}>{g.is_active?tx.active:tx.inactive}</button><button onClick={()=>void deleteGroup(g.id)} aria-label={tx.remove}><Trash2 size={15}/></button></div></div>
    {g.options.map(o=><div className="extras-admin-option" key={o.id}><span>{o.name_en} / {o.name_ar} · SAR {Number(o.price_sar).toFixed(2)}</span><button onClick={()=>void toggleOption(o)}>{o.is_active?tx.active:tx.inactive}</button></div>)}
   </article>)}
  </section>
  {error&&<p className="admin-error">{error}</p>}{message&&<p className="admin-success">{message}</p>}
 </main>;
}
