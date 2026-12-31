"use client";
import {useRef,useState} from "react";
import {supabase} from "../../lib/supabaseClient";
import {lineLabel,type BundleLine} from "../../branding/collections/catalog";
import {formatKES} from "../../branding/studio/pro/commerceModel";
import {saveBlob} from "../../branding/studio/pro/projectIO";
import {BUNDLE_METHODS,bundleCents,calculateBundleQuote,type IssuedBundle,type PriceLine,type QuoteTerms} from "./bundleQuoteModel";
import {bundleDocument,type QuoteImage} from "./bundleQuoteDocument";
import styles from "./BundleBusiness.module.css";
import {loadIssuerLogo} from "../../businesses/documentLogo";
import {issuerName} from "../../businesses/identity";
type PriceDraft={method:string;unit:string;branding:string;setup:string;discount:string};
const blank=():PriceDraft=>({method:"",unit:"",branding:"",setup:"",discount:""});
const fields=[["unit","Product / unit"],["branding","Branding / unit"],["setup","Setup (once)"],["discount","Item discount"]] as const;
const labels=[["merchandise","Products"],["branding","Branding"],["setup","Setup"],["lineDiscount","Item discounts"],["packageDiscount","Package discount"],["delivery","Delivery"],["tax","Tax"],["total","Total quotation"]] as const;
export function BundlePricing({id,status,lines,issued,images,collectionName,onIssued}:{id:number;status:string|null;lines:BundleLine[];issued:IssuedBundle|null;images:QuoteImage[];collectionName:string;onIssued:()=>Promise<void>}){
 const [draft,setDraft]=useState<Record<string,PriceDraft>>({}),[terms,setTerms]=useState({packageDiscount:"",delivery:"",tax:"",leadDays:"",validDays:"",notes:""}),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[review,setReview]=useState(false),[includeImages,setIncludeImages]=useState(false);
 const lock=useRef(false);const [uncertain,setUncertain]=useState(false);
 let prices:PriceLine[]=[],parsed:QuoteTerms|null=null,estimate:ReturnType<typeof calculateBundleQuote>|null=null,validation="";
 try{prices=lines.map(l=>{const p=draft[l.item]??blank();return {item:l.item,label:lineLabel(l),method:p.method,unit:bundleCents(p.unit),branding:bundleCents(p.branding),setup:bundleCents(p.setup),discount:bundleCents(p.discount)};});
 parsed={packageDiscount:bundleCents(terms.packageDiscount),delivery:bundleCents(terms.delivery),tax:bundleCents(terms.tax),leadDays:Number(terms.leadDays),validDays:Number(terms.validDays),notes:terms.notes};estimate=calculateBundleQuote(lines,prices,parsed);
 }catch(e){validation=e instanceof Error?e.message:"Complete the pricing.";}
 function patch(item:string,p:Partial<PriceDraft>){setDraft(d=>({...d,[item]:{...(d[item]??blank()),...p}}));setReview(false);}
 async function issue(){
  if(!estimate||!parsed||!review||lock.current||issued||uncertain||!["new","reviewing"].includes(status??"new"))return;
  if(!window.confirm("Issue as Hometime Branding Garage and lock TLA-C-"+id+" for "+formatKES(estimate.totals.total)+"? This cannot be edited and does not send payment or email."))return;
  lock.current=true;setBusy(true);setMessage("");
  try{const profile=await supabase.rpc("tla_v81_public_branding_identity");if(profile.error||profile.data?.id!=="hometime")throw Error("Business profile unavailable. Verify v8.1 migration before issuing.");const {error}=await supabase.rpc("tla_v80_issue_bundle",{p_quote_id:id,p_prices:prices,p_terms:parsed,p_expected_total:estimate.totals.total});
  if(error)throw Error("Quotation could not be confirmed. Refresh the item list before retrying.");
  setMessage("Quotation issued. Refreshing the locked snapshot.");await onIssued();
  }catch(e){setUncertain(true);setMessage(e instanceof Error?e.message:"Refresh to confirm quotation status.");}
  finally{lock.current=false;setBusy(false);}
 }
 const totals=issued?.totals??estimate?.totals;
 async function download(){if(!issued||busy)return;setBusy(true);setMessage("");try{const logo=await loadIssuerLogo(issued.issuer_snapshot);const html=bundleDocument(issued,collectionName,includeImages?images:[],logo);saveBlob(new Blob([html],{type:"text/html;charset=utf-8"}),"TLA-C-"+issued.quote_id+"-quotation.html");}catch(e){setMessage(e instanceof Error?e.message:"Download failed.");}finally{setBusy(false);}}
 if(issued)return <section className={styles.commercial}><div className={styles.heading}><div><h3>Issued quotation TLA-C-{id}</h3><p>{issuerName(issued.issuer_snapshot)} · Locked · {new Date(issued.issued_at).toLocaleDateString("en-KE")} · No payment recorded</p></div><strong className={styles.grand}>{formatKES(issued.total)}</strong></div>
 <div className={styles.issuedLines}>{issued.lines.map(l=><div key={l.item}><span>{l.label} × {l.source.quantity}<small>{l.method}</small></span><strong>{formatKES(l.total)}</strong></div>)}</div>
 <div className={styles.summary}>{labels.map(([k,label])=><div key={k}><span>{label}</span><strong>{k==="lineDiscount"||k==="packageDiscount"?"− ":""}{formatKES(issued.totals[k])}</strong></div>)}</div>
 <p>Lead time: {issued.terms.leadDays} days · Validity: {issued.terms.validDays} days</p>{issued.terms.notes&&<p className={styles.notes}>{issued.terms.notes}</p>}
 <label className={styles.check}><input type="checkbox" checked={includeImages} disabled={!images.length} onChange={e=>setIncludeImages(e.target.checked)}/> Include loaded mockups ({images.length}); only share with the intended customer</label><button type="button" className={styles.primary} disabled={busy} onClick={()=>void download()}>Download printable quotation</button><p>Open the HTML document and use Print / Save as PDF. No automatic sending.</p>{message&&<p role="status">{message}</p>}</section>;
 return <section className={styles.commercial}><h3>Price this collection</h3><p>Issuer: Hometime Branding Garage</p><p>Enter approved KES rates for each requested item. Quantities are taken from the enquiry. Enter 0 only for confirmed zero charges. Draft is not saved until issued.</p>
 {lines.map(l=>{const p=draft[l.item]??blank();return <div className={styles.priceCard} key={l.item}><div className={styles.heading}><strong>{lineLabel(l)}</strong><span>{l.quantity} units</span></div>
 <label>Branding method<select disabled={busy||uncertain} value={p.method} onChange={e=>patch(l.item,e.target.value==="Unbranded"?{method:e.target.value,branding:"0",setup:"0"}:{method:e.target.value})}><option value="">Confirm method</option>{BUNDLE_METHODS.map(m=><option key={m}>{m}</option>)}</select></label>
 <div className={styles.fields}>{fields.map(([k,label])=><label key={k}>{label} (KES)<input inputMode="decimal" placeholder="Not set" disabled={busy||uncertain||(p.method==="Unbranded"&&(k==="branding"||k==="setup"))} value={p[k]} onChange={e=>patch(l.item,{[k]:e.target.value})}/></label>)}</div>
 <p className={styles.lineTotal}>Line total: {estimate?formatKES(estimate.lines.find(x=>x.item===l.item)!.total):"Pending all rates"}</p></div>;})}
 <h4>Quotation terms</h4><div className={styles.fields}>{([["packageDiscount","Package discount (KES)"],["delivery","Delivery (KES)"],["tax","Confirmed tax amount (KES)"],["leadDays","Production lead time (days)"],["validDays","Valid for (days)"]] as const).map(([k,label])=><label key={k}>{label}<input inputMode={k.endsWith("Days")?"numeric":"decimal"} value={terms[k]} placeholder="Not set" disabled={busy||uncertain} onChange={e=>{setTerms(t=>({...t,[k]:e.target.value}));setReview(false);}}/></label>)}</div><label>Commercial terms / notes<textarea rows={3} maxLength={1000} value={terms.notes} disabled={busy||uncertain} onChange={e=>{setTerms(t=>({...t,notes:e.target.value}));setReview(false);}}/></label>
 <p>Tax is an explicit approved amount, not automatically calculated. Discounts reduce product and branding charges only, not setup, delivery or tax.</p>
 {totals?<div className={styles.summary}>{labels.map(([k,label])=><div key={k}><span>{label}</span><strong>{k==="lineDiscount"||k==="packageDiscount"?"− ":""}{formatKES(totals[k])}</strong></div>)}</div>:<p className={styles.notice}>{validation}</p>}
 <label className={styles.check}><input type="checkbox" checked={review} disabled={busy||!estimate||uncertain} onChange={e=>setReview(e.target.checked)}/> I confirm the prices, artwork requirements, availability and terms are reviewed.</label>
 <button className={styles.primary} type="button" disabled={!estimate||!review||busy||uncertain||!["new","reviewing"].includes(status??"new")} onClick={()=>void issue()}>{busy?"Issuing…":"Issue and lock collection quotation"}</button>
 {!["new","reviewing"].includes(status??"new")&&<p>Request must be new or reviewing before issuing.</p>}{message&&<p role="status" className={styles.notice}>{message}</p>}</section>;
}
