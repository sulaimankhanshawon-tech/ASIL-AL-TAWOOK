"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import "../admin.css";

type Order = { id:string; order_number:number; order_type:"dine_in"|"pickup"; status:string; payment_status:string; subtotal_sar:number; discount_sar:number; total_sar:number; created_at:string };
type Item = { id:string; order_id:string; item_name_en:string; item_name_ar:string; quantity:number; line_total_sar:number; discount_sar:number };
type ExtraSale = {order_item_id:string;extra_name_en:string;extra_name_ar:string;quantity:number;line_total_sar:number};

function localDateValue(date:Date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000).toISOString().slice(0,10);
}

export default function SalesReportPage() {
  const router=useRouter();
  const [date,setDate]=useState(()=>localDateValue(new Date()));
  const [orders,setOrders]=useState<Order[]>([]);
  const [items,setItems]=useState<Item[]>([]);
  const [extras,setExtras]=useState<ExtraSale[]>([]);
  const [extras,setExtras]=useState<ExtraSale[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [ready,setReady]=useState(false);
  const [downloading,setDownloading]=useState(false);
  const [rtl, setRtl] = useState(false);
  useEffect(() => { setRtl(typeof window !== "undefined" && window.localStorage.getItem("asil-admin-language") === "ar"); }, []);
  const toggleLanguage = () => setRtl(current => { const next = !current; window.localStorage.setItem("asil-admin-language", next ? "ar" : "en"); return next; });

  const load=useCallback(async()=>{
    if(!supabase){setError("Supabase environment variables are missing.");setLoading(false);return;}
    setLoading(true);setError("");
    const start=new Date(date+"T00:00:00").toISOString();
    const end=new Date(new Date(date+"T00:00:00").getTime()+86400000).toISOString();
    const {data:orderData,error:orderError}=await supabase.from("restaurant_orders")
      .select("id,order_number,order_type,status,payment_status,subtotal_sar,discount_sar,total_sar,created_at")
      .gte("created_at",start).lt("created_at",end).neq("status","cancelled").order("created_at",{ascending:true});
    if(orderError){setError(orderError.message);setLoading(false);return;}
    const rows=(orderData||[]) as Order[];
    setOrders(rows);
    if(rows.length){
      const {data:itemData,error:itemError}=await supabase.from("restaurant_order_items")
        .select("id,order_id,item_name_en,item_name_ar,quantity,line_total_sar,discount_sar")
        .in("order_id",rows.map(x=>x.id));
      if(itemError){setError(itemError.message);setItems([]);setLoading(false);return;}
      const orderItems=(itemData||[]) as Item[];
      setItems(orderItems);
      const {data:extraData,error:extraError}=await supabase.from("restaurant_order_item_extras").select("order_item_id,extra_name_en,extra_name_ar,quantity,line_total_sar").in("order_item_id",orderItems.map(x=>x.id));
      if(extraError){setError(extraError.message);setExtras([]);setLoading(false);return;}
      setExtras((extraData||[]) as ExtraSale[]);
    } else {setItems([]);setExtras([]);}
    setLoading(false);
  },[date]);

  useEffect(()=>{
    let active=true;
    async function init(){
      if(!supabase){setError("Supabase environment variables are missing.");setLoading(false);return;}
      const {data:{session}}=await supabase.auth.getSession();
      if(!session){router.replace("/admin/login");return;}
      const {data,error:roleError}=await supabase.rpc("is_restaurant_admin");
      if(roleError||data!==true){await supabase.auth.signOut();router.replace("/admin/login");return;}
      if(active){setReady(true);void load();}
    }
    void init();
    const {data:listener}=supabase?.auth.onAuthStateChange((_event,session)=>{if(!session)router.replace("/admin/login");})||{data:{subscription:{unsubscribe:()=>{}}}};
    return()=>{active=false;listener.subscription.unsubscribe();};
  },[router,load]);

  const stats=useMemo(()=>{
    const paid=orders.filter(o=>o.payment_status==="paid");
    const unpaid=orders.filter(o=>o.payment_status==="unpaid");
    const refunded=orders.filter(o=>o.payment_status==="refunded");
    const sum=(list:Order[])=>list.reduce((n,o)=>n+Number(o.total_sar),0);
    const byItem=new Map<string,{en:string;ar:string;qty:number;total:number}>();
    items.forEach(i=>{const key=i.item_name_en+"|"+i.item_name_ar;const v=byItem.get(key)||{en:i.item_name_en,ar:i.item_name_ar,qty:0,total:0};v.qty+=Number(i.quantity);v.total+=Number(i.line_total_sar);byItem.set(key,v);});
    const byExtra=new Map<string,{en:string;ar:string;qty:number;total:number}>();
    extras.forEach(x=>{const key=x.extra_name_en+"|"+x.extra_name_ar;const v=byExtra.get(key)||{en:x.extra_name_en,ar:x.extra_name_ar,qty:0,total:0};v.qty+=Number(x.quantity);v.total+=Number(x.line_total_sar);byExtra.set(key,v);});
    return {paid:paid.length,unpaid:unpaid.length,refunded:refunded.length,paidTotal:sum(paid),unpaidTotal:sum(unpaid),discountTotal:orders.reduce((n,o)=>n+Number(o.discount_sar||0),0),dineIn:orders.filter(o=>o.order_type==="dine_in").length,pickup:orders.filter(o=>o.order_type==="pickup").length,items:[...byItem.values()].sort((a,b)=>b.qty-a.qty),extras:[...byExtra.values()].sort((a,b)=>b.qty-a.qty)};
  },[orders,items,extras]);

  const downloadPdf=async()=>{
    if(loading||downloading)return;
    setDownloading(true);
    try{
      const {jsPDF}=await import("jspdf");
      const doc=new jsPDF({orientation:"portrait",unit:"mm",format:"a4"});
      const pageWidth=doc.internal.pageSize.getWidth();
      const pageHeight=doc.internal.pageSize.getHeight();
      const margin=14;
      let y=18;
      const line=(label:string,value:string,x:number,yy:number)=>{
        doc.setFont("helvetica","normal");doc.setFontSize(9);doc.text(label,x,yy);
        doc.setFont("helvetica","bold");doc.text(value,x,yy+6);
      };
      const ensureSpace=(needed:number)=>{
        if(y+needed>pageHeight-15){doc.addPage();y=18;}
      };
      const section=(heading:string)=>{
        ensureSpace(13);doc.setFont("helvetica","bold");doc.setFontSize(12);
        doc.setTextColor(23,69,47);doc.text(heading,margin,y);y+=7;
      };
      const table=(headers:string[],rows:string[][],widths:number[])=>{
        ensureSpace(12);
        const drawRow=(cells:string[],header=false)=>{
          const rowHeight=7;
          if(y+rowHeight>pageHeight-13){doc.addPage();y=18;}
          let x=margin;
          if(header){doc.setFillColor(23,69,47);doc.rect(margin,y-4,pageWidth-margin*2,rowHeight,"F");}
          doc.setFont("helvetica",header?"bold":"normal");
          doc.setFontSize(8);
          cells.forEach((cell,index)=>{
            const max=Math.max(8,widths[index]-2);
            const lines=doc.splitTextToSize(String(cell??""),max);
            doc.text(lines[0]||"",x+1,y);
            x+=widths[index];
          });
          if(!header){doc.setDrawColor(225,220,207);doc.line(margin,y+2,pageWidth-margin,y+2);}
          y+=rowHeight;
        };
        drawRow(headers,true);
        rows.forEach(row=>drawRow(row));
        y+=5;
      };
      doc.setTextColor(23,69,47);
      doc.setFont("helvetica","bold");doc.setFontSize(17);
      doc.text("ASIL AL TAWOOK",margin,y);y+=7;
      doc.setFont("helvetica","normal");doc.setFontSize(11);
      doc.text("DAILY SALES REPORT",margin,y);y+=6;
      doc.setFontSize(9);doc.text("Report date: "+date,margin,y);y+=10;
      doc.setDrawColor(212,175,55);doc.line(margin,y,pageWidth-margin,y);y+=9;
      const col=(pageWidth-margin*2)/4;
      line("PAID SALES",stats.paidTotal.toFixed(2)+" SAR",margin,y);
      line("UNPAID VALUE",stats.unpaidTotal.toFixed(2)+" SAR",margin+col,y);
      line("PAID ORDERS",String(stats.paid),margin+col*2,y);
      line("TOTAL ORDERS",String(orders.length),margin+col*3,y);
      y+=19;
      line("DINE-IN ORDERS",String(stats.dineIn),margin,y);
      line("PICKUP ORDERS",String(stats.pickup),margin+col,y);
      line("REFUNDED ORDERS",String(stats.refunded),margin+col*2,y);
      line("DISCOUNTS GIVEN",stats.discountTotal.toFixed(2)+" SAR",margin+col*3,y);
      y+=17;
      section("ORDER SUMMARY");
      table(["Order","Time","Type","Kitchen status","Payment","Total SAR"],
        orders.map(o=>["#"+o.order_number,new Date(o.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),o.order_type==="dine_in"?(rtl?"داخل المطعم":"Dine-in"):(rtl?"استلام":"Pickup"),o.status,o.payment_status,Number(o.total_sar).toFixed(2)]),
        [20,25,25,37,30,35]);
      section("ITEMS SOLD");
      table(["Product","Quantity","Sales SAR"],
        stats.items.map(i=>[i.en,String(i.qty),i.total.toFixed(2)]),
        [105,30,37]);
      section("EXTRAS SOLD");
      table(["Extra","Quantity","Sales SAR"],stats.extras.map(i=>[i.en,String(i.qty),i.total.toFixed(2)]),[105,30,37]);
      section("EXTRAS SOLD");
      table(["Extra","Quantity","Sales SAR"],stats.extras.map(i=>[i.en,String(i.qty),i.total.toFixed(2)]),[105,30,37]);
      ensureSpace(12);
      doc.setFont("helvetica","normal");doc.setFontSize(8);doc.setTextColor(110,110,110);
      doc.text("Generated from ASIL AL TAWOOK order records. All amounts in Saudi Riyals (SAR).",margin,y);
      doc.save("asil-al-tawook-sales-"+date+".pdf");
    }catch(e){
      console.error("PDF generation failed",e);
      setError("PDF could not be generated. Please try again or use Print / Save PDF.");
    }finally{setDownloading(false);}
  };

  if(!ready)return <main className="admin-shell"><p className="admin-muted">{error||(rtl ? "جارٍ التحقق من صلاحيات المسؤول…" : "Checking administrator access…")}</p></main>;
  return <main className={`sales-report-page${rtl ? " admin-rtl" : ""}`} dir={rtl ? "rtl" : "ltr"}>
    <header className="admin-topbar no-print"><a className="admin-logo" href="/">A<span>.</span></a><div><b>ASIL AL TAWOOK</b><small>Sales report · تقرير المبيعات</small></div><button className="admin-outline admin-link-button" onClick={toggleLanguage}>{rtl ? "English" : "العربية"}</button><a className="admin-outline admin-link-button" href="/admin">Admin dashboard</a></header>
    <section className="sales-report-toolbar no-print"><div><p className="admin-kicker">{rtl ? "نظرة عامة على النشاط" : "BUSINESS OVERVIEW"}</p><h1>{rtl ? "تقرير المبيعات اليومي" : "Daily sales report"}</h1><p>{rtl ? "راجع المبيعات المدفوعة والمدفوعات المستحقة وأداء أصناف القائمة." : "Review paid sales, outstanding payments and menu performance."}</p></div><div className="sales-report-actions"><label>{rtl ? "تاريخ التقرير" : "Report date"}<input type="date" value={date} onChange={e=>setDate(e.target.value)}/></label><button className="admin-outline" onClick={()=>void load()} disabled={loading}>{rtl ? "تحديث" : "Refresh"}</button><button className="admin-primary" onClick={()=>void downloadPdf()} disabled={loading||downloading}>{downloading?(rtl?"جارٍ إنشاء PDF…":"Generating PDF…"):(rtl?"تحميل PDF":"Download PDF")}</button></div></section>
    <section className="sales-report-paper">
      <div className="sales-report-heading"><div><p className="admin-kicker">ASIL AL TAWOOK · أصيل الطاووق</p><h2>{rtl ? "تقرير المبيعات اليومي" : "Daily Sales Report"}</h2><p>{date}</p></div><strong>SAR</strong></div>
      {error&&<p className="cashier-error">{error}</p>}
      {loading?<p className="kitchen-loading">{rtl ? "جارٍ إعداد التقرير…" : "Preparing report…"}</p>:<>
        <div className="sales-report-stats">
          <article><span>{rtl ? "المبيعات المدفوعة" : "Paid sales"}</span><b>{stats.paidTotal.toFixed(2)} SAR</b><small>{stats.paid} {rtl ? "طلبات مدفوعة" : "paid orders"}</small></article>
          <article><span>{rtl ? "قيمة غير المدفوع" : "Unpaid value"}</span><b>{stats.unpaidTotal.toFixed(2)} SAR</b><small>{stats.unpaid} {rtl ? "طلبات غير مدفوعة" : "unpaid orders"}</small></article>
          <article><span>{rtl ? "الخصومات الممنوحة" : "Discounts given"}</span><b>{stats.discountTotal.toFixed(2)} SAR</b><small>{rtl ? "محتسبة ضمن إجمالي الطلبات النهائي" : "Included in final order totals"}</small></article>
          <article><span>{rtl ? "قنوات الطلب" : "Order channels"}</span><b>{stats.dineIn} / {stats.pickup}</b><small>{rtl ? "داخل المطعم / استلام" : "Dine-in / Pickup"}</small></article>
        </div>
        <h3>{rtl ? "ملخص الطلبات" : "Order summary"}</h3>
        <div className="sales-report-table-wrap"><table className="sales-report-table"><thead><tr><th>{rtl ? "الطلب" : "Order"}</th><th>{rtl ? "الوقت" : "Time"}</th><th>{rtl ? "النوع" : "Type"}</th><th>{rtl ? "حالة المطبخ" : "Kitchen status"}</th><th>{rtl ? "الدفع" : "Payment"}</th><th>{rtl ? "الإجمالي" : "Total"}</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td>#{o.order_number}</td><td>{new Date(o.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</td><td>{o.order_type==="dine_in"?"Dine-in":"Pickup"}</td><td>{o.status}</td><td>{o.payment_status}</td><td>{Number(o.total_sar).toFixed(2)}</td></tr>)}{!orders.length&&<tr><td colSpan={6}>{rtl ? "لا توجد طلبات في هذا التاريخ." : "No orders for this date."}</td></tr>}</tbody></table></div>
        <h3>{rtl ? "الأصناف المباعة" : "Items sold"}</h3>
        <div className="sales-report-table-wrap"><table className="sales-report-table"><thead><tr><th>{rtl ? "الصنف" : "Product"}</th><th>المنتج</th><th>{rtl ? "الكمية" : "Quantity"}</th><th>{rtl ? "المبيعات" : "Sales"}</th></tr></thead><tbody>{stats.items.map((i,index)=><tr key={index}><td>{i.en}</td><td dir="rtl">{i.ar}</td><td>{i.qty}</td><td>{i.total.toFixed(2)} SAR</td></tr>)}{!stats.items.length&&<tr><td colSpan={4}>{rtl ? "لم يتم بيع أصناف." : "No items sold."}</td></tr>}</tbody></table></div>
        <h3>{rtl ? "الإضافات المباعة" : "Extras sold"}</h3>
        <div className="sales-report-table-wrap"><table className="sales-report-table"><thead><tr><th>{rtl ? "الإضافة" : "Extra"}</th><th>{rtl ? "الكمية" : "Quantity"}</th><th>{rtl ? "المبيعات" : "Sales"}</th></tr></thead><tbody>{stats.extras.map((x,index)=><tr key={index}><td>{x.en} <small dir="rtl">{x.ar}</small></td><td>{x.qty}</td><td>{x.total.toFixed(2)} SAR</td></tr>)}{!stats.extras.length&&<tr><td colSpan={3}>{rtl ? "لا توجد إضافات مباعة." : "No extras sold."}</td></tr>}</tbody></table></div>
        <h3>{rtl ? "الإضافات المباعة" : "Extras sold"}</h3>
        <div className="sales-report-table-wrap"><table className="sales-report-table"><thead><tr><th>{rtl ? "الإضافة" : "Extra"}</th><th>{rtl ? "الكمية" : "Quantity"}</th><th>{rtl ? "المبيعات" : "Sales"}</th></tr></thead><tbody>{stats.extras.map((x,index)=><tr key={index}><td>{x.en} <small dir="rtl">{x.ar}</small></td><td>{x.qty}</td><td>{x.total.toFixed(2)} SAR</td></tr>)}{!stats.extras.length&&<tr><td colSpan={3}>{rtl ? "لا توجد إضافات مباعة." : "No extras sold."}</td></tr>}</tbody></table></div>
        <footer className="sales-report-footer">{rtl ? "تم إنشاء التقرير من سجلات طلبات أصيل الطاووق · جميع المبالغ بالريال السعودي (SAR)." : "Generated from ASIL AL TAWOOK order records · All amounts in Saudi Riyals (SAR)."}</footer>
      </>}
    </section>
  </main>;
}
