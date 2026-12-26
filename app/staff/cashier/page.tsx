"use client";
import {useCallback,useEffect,useState} from "react";
import type {FormEvent} from "react";
import {supabase} from "@/lib/supabase";
import "../../admin/admin.css";
type Extra={id:string;extra_name_en:string;quantity:number;line_total_sar:number};
type Item={id:string;item_name_en:string;item_name_ar:string;quantity:number;line_total_sar:number;extras:Extra[]};
type Order={id:string;order_number:number;order_type:string;table_number:string|null;customer_name:string|null;customer_phone:string;notes:string;status:string;payment_status:string;bill_requested_at:string|null;total_sar:number;created_at:string;items:Item[]};
export default function StaffCashierPage(){
 const [pin,setPin]=useState("");const [token,setToken]=useState("");const [orders,setOrders]=useState<Order[]>([]);
 const [filter,setFilter]=useState("unpaid");const [error,setError]=useState("");const [loading,setLoading]=useState(false);const [busy,setBusy]=useState("");
 const load=useCallback(async(t:string)=>{if(!supabase)return;setLoading(true);const {data,error}=await supabase.rpc("staff_cashier_get_orders",{p_token:t});setLoading(false);if(error){setError(error.message);return;}setOrders((data||[]) as Order[]);setError("");},[]);
 async function unlock(e:FormEvent){e.preventDefault();if(!supabase||!/^\d{4}$/.test(pin))return;setError("");const {data,error}=await supabase.rpc("staff_open_session",{p_role:"cashier",p_pin:pin});if(error||!Array.isArray(data)||!data[0]?.session_token){setError(error?.message||"Incorrect PIN or access locked.");return;}const t=data[0].session_token;setToken(t);setPin("");await load(t);}
 useEffect(()=>{if(!token)return;const timer=window.setInterval(()=>void load(token),12000);return()=>window.clearInterval(timer);},[token,load]);
 async function pay(o:Order){if(!supabase||!window.confirm("Confirm that the payment has been received for order #"+o.order_number+"?"))return;setBusy(o.id);const {error}=await supabase.rpc("staff_cashier_confirm_payment",{p_token:token,p_order_id:o.id});setBusy("");if(error){setError(error.message);return;}await load(token);}
 async function logout(){if(supabase&&token)await supabase.rpc("staff_close_session",{p_token:token});setToken("");setOrders([]);}
 if(!token)return <main className="waiter-page"><section style={{maxWidth:420,margin:"12vh auto",padding:28,background:"#fff",borderRadius:18,textAlign:"center"}}><b style={{fontSize:26,color:"#17452F"}}>ASIL AL TAWOOK</b><h1>Cashier Access</h1><p>Enter your cashier four-digit PIN.</p><form onSubmit={unlock}><input aria-label="Cashier PIN" inputMode="numeric" maxLength={4} value={pin} onChange={e=>setPin(e.target.value.replace(/\D/g,"").slice(0,4))} style={{width:"100%",padding:16,fontSize:26,textAlign:"center",letterSpacing:12}}/><button className="admin-primary" style={{width:"100%",marginTop:14}} disabled={pin.length!==4}>Open cashier</button></form>{error&&<p className="admin-error">{error}</p>}</section></main>;
 const visible=orders.filter(o=>filter==="all"||o.payment_status===filter);
 return <main className="cashier-page"><header className="admin-topbar"><a className="admin-logo" href="/">A<span>.</span></a><div><b>ASIL AL TAWOOK</b><small>Cashier staff workspace</small></div><button className="admin-outline" onClick={logout}>Sign out</button></header>
 <section className="cashier-toolbar"><div><p className="admin-kicker">STAFF WORKSPACE</p><h1>Cashier / POS</h1><p>Confirm payment after receiving it. This access is limited to cashier duties.</p></div><button className="admin-outline" onClick={()=>void load(token)}>Refresh</button></section>
 {error&&<p className="cashier-error">{error}</p>}
 <section className="cashier-controls"><div className="cashier-tabs">{["unpaid","paid","all"].map(x=><button key={x} className={filter===x?"active":""} onClick={()=>setFilter(x)}>{x==="all"?"All orders":x==="paid"?"Paid":"Unpaid"}</button>)}</div></section>
 {loading?<p className="kitchen-loading">Loading orders…</p>:<section className="cashier-list">{visible.length===0?<p className="cashier-empty">No orders to show.</p>:visible.map(o=><article className="cashier-card" key={o.id}>
 <header className="cashier-card-top"><div><div className="cashier-order-num">#{o.order_number}</div><div className="cashier-meta">{o.order_type==="dine_in"?"Dine in · Table "+(o.table_number||"—"):"Pickup"}</div></div><time className="cashier-time">{new Date(o.created_at).toLocaleString()}</time></header>
 <div className="cashier-tags"><span className={ "cashier-tag "+o.payment_status}>{o.payment_status==="paid"?"Paid":"Awaiting payment"}</span><span className="cashier-tag">Kitchen: {o.status}</span>{o.bill_requested_at&&<span className="cashier-tag paid">Bill requested</span>}</div>
 <p className="cashier-customer">{o.customer_name||"Customer"}</p><p className="cashier-phone">{o.customer_phone==="WAITER"?"Waiter order":o.customer_phone}</p>
 <div className="cashier-items">{o.items.map(i=><div className="cashier-item" key={i.id}><span>{i.quantity} × {i.item_name_en}<small dir="rtl">{i.item_name_ar}</small>{i.extras?.map(x=><small className="cashier-extra" key={x.id}>+ {x.extra_name_en} ×{x.quantity}</small>)}</span><b>{Number(i.line_total_sar).toFixed(2)} SAR</b></div>)}</div>
 <footer className="cashier-card-bottom"><b className="cashier-total">{Number(o.total_sar).toFixed(2)} SAR</b>{o.payment_status==="paid"?<span className="cashier-paid-label">✓ Paid</span>:<button className="admin-primary" disabled={busy===o.id} onClick={()=>void pay(o)}>{busy===o.id?"Confirming…":"Confirm payment received"}</button>}</footer>
 </article>)}</section>}</main>;
}
