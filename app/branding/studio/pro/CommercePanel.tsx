"use client";
import {useState} from "react";
import {METHODS,MAX_QUANTITY,escapeHTML,formatKES,isMethod,orderSummary,type OrderDraft} from "./commerceModel";
import {saveBlob} from "./projectIO";
import styles from "./Commerce.module.css";
import {QuoteRequestForm} from "./QuoteRequestForm";

type Props={product:string;sizes:readonly string[];color:string;sleeveColor?:string;name:string;front:boolean;back:boolean;order:OrderDraft;setOrder:(o:OrderDraft)=>void;disabled:boolean;mockups:()=>{front:string;back:string};editableProject:()=>string};
export function CommercePanel({product,sizes,color,sleeveColor,name,front,back,order,setOrder,disabled,mockups,editableProject}:Props){
  const [notice,setNotice]=useState("");
  const summary=orderSummary(order,sizes,front,back);
  const edit=(patch:Partial<OrderDraft>)=>{setNotice("");setOrder({...order,...patch});};
  function quantity(size:string,value:string){
    if(value!==""&&!/^\d{1,5}$/.test(value))return;
    const q=Number(value||0);if(q>MAX_QUANTITY)return;
    edit({quantities:{...order.quantities,[size]:q}});
  }
  function rate(key:"garmentRate"|"frontRate"|"backRate"|"setupRate",value:string){
    if(value===""||/^\d{1,7}(?:\.\d{0,2})?$/.test(value))edit({[key]:value});
  }
  function download(){
    if(disabled||!summary.validQuantity)return;
    try{
      const photos=mockups(),e=escapeHTML;
      const title=summary.estimate?"Indicative branding estimate":"Branding quotation request";
      const totals=summary.estimate?Object.entries(summary.estimate).map(([k,v])=>`<tr><td>${({garment:"Garments",front:"Front branding",back:"Back branding",setup:"One-time setup",total:"Estimated total"} as Record<string,string>)[k]}</td><td>${formatKES(v)}</td></tr>`).join(""):"<tr><td colspan='2'>Pricing pending confirmation by TLA.</td></tr>";
      const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${title}</title><style>body{font:15px Arial,sans-serif;color:#231d16;max-width:850px;margin:30px auto;padding:24px}h1{font-size:27px;margin:8px 0}h2{font-size:17px;margin-top:24px}.brand{color:#846120;font-weight:bold;letter-spacing:2px}.pair{display:flex;gap:16px}.pair figure{margin:0;flex:1;min-width:0}.pair img{width:100%;height:240px;object-fit:contain;background:white}figcaption{text-align:center}table{border-collapse:collapse;width:100%;margin:10px 0}td,th{padding:8px;text-align:left;border-bottom:1px solid #ddd}.note{padding:12px;background:#f4efe4;line-height:1.5}@media print{body{margin:0;padding:0}.pair img{height:190px}table,figure{break-inside:avoid}}</style></head><body><div class="brand">THE LEGENDARY AFRICANS</div><h1>${title}</h1><p>${e(name)} | ${new Date().toLocaleDateString("en-KE",{timeZone:"Africa/Nairobi"})}</p><p><b>Product:</b> ${e(product)} &nbsp; <b>Fabric:</b> ${e(color)}${sleeveColor?" · Sleeves: "+e(sleeveColor):""} &nbsp; <b>Units:</b> ${summary.quantity}</p><div class="pair"><figure><img src="${photos.front}" alt="Front mockup"><figcaption>Front: ${front?e(order.frontMethod):"Unbranded"}</figcaption></figure><figure><img src="${photos.back}" alt="Back mockup"><figcaption>Back: ${back?e(order.backMethod):"Unbranded"}</figcaption></figure></div><h2>Size breakdown</h2><table><thead><tr><th>Size</th><th>Quantity</th></tr></thead><tbody>${summary.rows.map(r=>`<tr><td>${e(r.size)}</td><td>${r.quantity}</td></tr>`).join("")}</tbody></table><h2>Pricing (KES)</h2><table><tbody>${totals}</tbody></table><p class="note">This is a customer-prepared request or estimate, not an approved TLA quotation, invoice or payment request. Entered rates are indicative only. Taxes, delivery, production feasibility, final artwork and lead time require confirmation. No order has been submitted. Print this page to save as PDF.</p></body></html>`;
      saveBlob(new Blob([html],{type:"text/html;charset=utf-8"}),"TLA-branding-request.html");
      setNotice("Document downloaded. Open it and use Print / Save as PDF.");
    }catch(err){setNotice(err instanceof Error?err.message:"Could not generate the document.");}
  }
  return <section id="tla-order" className={styles.order} aria-label="Order and quotation">
    <div className={styles.heading}><div><h2>Prepare your order</h2><p>{product} · {color}{sleeveColor?" · Sleeves "+sleeveColor:""} · One product and colour per request</p></div><strong>{summary.quantity} units</strong></div>
    <div className={styles.columns}>
      <div className={styles.card}><h3>Quantity by size</h3><div className={styles.sizes}>{sizes.map(s=><label key={s}>{s}<input aria-label={s+" quantity"} type="text" inputMode="numeric" value={order.quantities[s]||""} placeholder="0" onChange={e=>quantity(s,e.target.value)}/></label>)}</div><p className={styles.hint}>Total order limit: {MAX_QUANTITY.toLocaleString()} units.</p>{summary.quantity>MAX_QUANTITY&&<p role="alert">Reduce the total quantity.</p>}</div>
      <div className={styles.card}><h3>Branding method</h3>{(["front","back"] as const).map(s=><label key={s}>{s==="front"?"Front":"Back"}{(s==="front"?front:back)?<select value={s==="front"?order.frontMethod:order.backMethod} onChange={e=>{if(isMethod(e.target.value))edit(s==="front"?{frontMethod:e.target.value}:{backMethod:e.target.value});}}>{METHODS.map(m=><option key={m}>{m}</option>)}</select>:<span className={styles.hint}>No visible artwork</span>}</label>)}<p className={styles.hint}>Print and embroidery suitability will be confirmed by TLA.</p></div>
      <div className={styles.card}><h3>Indicative rate entry (KES)</h3><p className={styles.hint}>Optional. Enter your own agreed or planning rates; official pricing is supplied by TLA after review.</p>{([{key:"garmentRate",label:"Garment / unit",show:true},{key:"frontRate",label:"Front branding / unit",show:front},{key:"backRate",label:"Back branding / unit",show:back},{key:"setupRate",label:"One-time setup (enter 0 if none)",show:true}] as const).filter(r=>r.show).map(r=><label key={r.key}>{r.label}<input type="text" inputMode="decimal" value={order[r.key]} placeholder="Not specified" onChange={e=>rate(r.key,e.target.value)}/></label>)}</div>
      <div className={styles.card}><h3>Quotation summary</h3>{summary.estimate?<><dl className={styles.totals}><dt>Garments</dt><dd>{formatKES(summary.estimate.garment)}</dd><dt>Front branding</dt><dd>{formatKES(summary.estimate.front)}</dd><dt>Back branding</dt><dd>{formatKES(summary.estimate.back)}</dd><dt>Setup</dt><dd>{formatKES(summary.estimate.setup)}</dd><dt>Estimated total</dt><dd><strong>{formatKES(summary.estimate.total)}</strong></dd></dl><p className={styles.hint}>Excludes unconfirmed taxes and delivery.</p></>:<p>Pricing pending. You can download a request without supplying rates.</p>}<button type="button" disabled={disabled||!summary.validQuantity} onClick={download}>{summary.estimate?"Download estimate":"Download quote request"}</button><p className={styles.hint}>No order or payment is submitted. Final pricing requires TLA confirmation.</p>{notice&&<p role="status">{notice}</p>}</div>
    </div>
    <QuoteRequestForm mockups={mockups} editableProject={editableProject} order={{product,color,sleeveColor,designName:name,sizes:summary.rows,frontMethod:front?order.frontMethod:"Unbranded",backMethod:back?order.backMethod:"Unbranded"}} disabled={disabled||!summary.validQuantity}/>
  </section>;
}
