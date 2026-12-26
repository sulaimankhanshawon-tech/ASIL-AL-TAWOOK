"use client";
import {useCallback,useEffect,useState} from "react";
import type {FormEvent} from "react";
import {supabase} from "@/lib/supabase";
import "../../admin/admin.css";
type Extra={id:string;extra_name_en:string;quantity:number};
type Item={id:string;item_name_en:string;item_name_ar:string;quantity:number;extras:Extra[]};
type Order={id:string;order_number:number;order_type:string;table_number:string|null;customer_name:string|null;customer_phone:string;notes:string;status:string;total_sar:number;created_at:string;items:Item[]};
const stages=[{key:"received",next:"accepted",label:"Accept order"},{key:"accepted",next:"preparing",label:"Start preparing"},{key:"preparing",next:"ready",label:"Mark ready"},{key:"ready",next:"completed",label:"Complete order"}];
export default function StaffKitchenPage(){
 const [pin,setPin]=useState("");const [token,setToken]=useState("");const [orders,setOrders]=useState<Order[]>([]);
 const [error,setError]=useState("");const [loading,setLoading]=useState(false);const [busy,setBusy]=useState("");
 const load=useCallback(async(t:string)=>{if(!supabase)return;setLoading(true);const {data,error}=await supabase.rpc("staff_kitchen_get_orders",{p_token:t});setLoading(false);if(error){setError(error.message);return;}setOrders((data||[]) as Order[]);setError("");},[]);
 async function unlock(e:FormEvent){e.preventDefault();if(!supabase||!/^\d{4}$/.test(pin))return;setError("");const {data,error}=await supabase.rpc("staff_open_session",{p_role:"kitchen",p_pin:pin});if(error||!Array.isArray(data)||!data[0]?.session_token){setError(error?.message||"Incorrect PIN or access locked.");return;}const t=data[0].session_token;setToken(t);setPin("");await load(t);}
 useEffect(()=>{if(!token)return;const timer=window.setInterval(()=>void load(token),12000);return()=>window.clearInterval(timer);},[token,load]);
 async function advance(o:Order,next:string){if(!supabase)return;setBusy(o.id);const {error}=await supabase.rpc("staff_kitchen_update_status",{p_token:token,p_order_id:o.id,p_new_status:next});setBusy("");if(error){setError(error.message);return;}await load(token);}
 async function logout(){if(supabase&&token)await supabase.rpc("staff_close_session",{p_token:token});setToken("");setOrders([]);}
 if(!token)return <main className="waiter-page"><section style={{maxWidth:420,margin:"12vh auto",padding:28,background:"#fff",borderRadius:18,textAlign:"center"}}><b style={{fontSize:26,color:"#17452F"}}>ASIL AL TAWOOK</b><h1>Kitchen Access</h1><p>Enter your kitchen four-digit PIN.</p><form onSubmit={unlock}><input aria-label="Kitchen PIN" inputMode="numeric" maxLength={4} value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,"").slice(0,4))} style={{width:"100%",padding:16,fontSize:26,textAlign:"center",letterSpacing:12}}/><button className="admin-primary" style={{width:"100%",marginTop:14}} disabled={pin.length!==4}>Open kitchen display</button></form>{error&&<p className="admin-error">{error}</p>}</section></main>;
 return <main className="kitchen-page"><header className="admin-topbar"><a className="admin-logo" href="/">A<span>.</span></a><div><b>ASIL AL TAWOOK</b><small>Kitchen staff workspace</small></div><button className="admin-outline" onClick={logout}>Sign out</button></header>
 <section className="kitchen-toolbar"><div><p className="admin-kicker">STAFF WORKSPACE</p><h1>Kitchen Display</h1><p>Live orders for kitchen preparation. This access is limited to kitchen duties.</p></div><button className="admin-outline" onClick={()=>void load(token)}>Refresh</button></section>
 {error&&<p className="kitchen-error">{error}</p>}{loading&&<p className="kitchen-loading">Refreshing orders…</p>}
 <section className="kitchen-board">{stages.map(stage=>{const list=orders.filter(o=>o.status===stage.key);return <section className="kitchen-lane" key={stage.key}><header className="kitchen-lane-head"><h2>{stage.key==="received"?"New orders":stage.key[0].toUpperCase()+stage.key.slice(1)}</h2><span>{list.length}</span></header>{list.length===0?<p className="kitchen-empty">No orders here</p>:list.map(o=><article className="kitchen-order" key={o.id}>
 <div className="kitchen-order-top"><div><div className="kitchen-order-number">#{o.order_number}</div><div className="kitchen-order-type">{o.order_type==="dine_in"?"Dine in · Table "+(o.table_number||"—"):"Pickup"}</div></div><time className="kitchen-order-time">{new Date(o.created_at).toLocaleTimeString()}</time></div>
 <p className="kitchen-customer">{o.customer_name||"Customer"} · {o.customer_phone}</p><div className="kitchen-items">{o.items.map(i=><div className="kitchen-item" key={i.id}><span className="kitchen-qty">×{i.quantity}</span><span className="kitchen-item-names"><b>{i.item_name_en}</b><small dir="rtl">{i.item_name_ar}</small>{i.extras?.map(x=><small className="kitchen-extra" key={x.id}>↳ {x.extra_name_en} ×{x.quantity}</small>)}</span></div>)}</div>
 {o.notes&&<p className="kitchen-note">Note: {o.notes}</p>}<footer className="kitchen-order-footer"><b className="kitchen-total">{Number(o.total_sar).toFixed(2)} SAR</b><button className="admin-primary" disabled={busy===o.id} onClick={()=>void advance(o,stage.next)}>{busy===o.id?"Updating…":stage.label}</button></footer>
 </article>)}</section>})}</section></main>;
}
