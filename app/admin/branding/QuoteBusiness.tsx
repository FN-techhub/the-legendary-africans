"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {supabase} from "../../lib/supabaseClient";
import {calculatePrice,PRINT_METHODS,type RateCard} from "../../branding/studio/pro/businessModel";
import {escapeHTML,formatKES} from "../../branding/studio/pro/commerceModel";
import {saveBlob} from "../../branding/studio/pro/projectIO";
import type {RequestOrder} from "../../branding/studio/pro/quoteRequest";
import styles from "../Business.module.css";
import {issuerHeader,issuerName,type BusinessIdentity} from "../../businesses/identity";
import {loadIssuerLogo} from "../../businesses/documentLogo";
type Spec={spec:RequestOrder;folder:string;has_project:boolean};
type Issued={issuer_snapshot?:BusinessIdentity|null;quote_id:number;issued_at:string;front_method:string;back_method:string;quantity:number;garment:number;front_total:number;back_total:number;setup:number;discount:number;total:number};
type Row={id:number;name:string|null;email:string|null;phone:string|null;details:string|null;status:string|null};
const bucket="tla-private-branding";
const fields=[["garment","Garments"],["front_total","Front branding"],["back_total","Back branding"],["setup","Setup"],["discount","Bulk discount"],["total","Quotation total"]] as const;
export function QuoteBusiness({row,onIssued}:{row:Row;onIssued:()=>void}){
 const [opened,setOpened]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[spec,setSpec]=useState<Spec|null>(null),[issued,setIssued]=useState<Issued|null>(null),[rate,setRate]=useState<RateCard|null>(null),[front,setFront]=useState("To be confirmed"),[back,setBack]=useState("To be confirmed"),[images,setImages]=useState<string[]>([]);
 const urls=useRef<string[]>([]);useEffect(()=>()=>{urls.current.forEach(URL.revokeObjectURL);},[]);
 async function load(){
   setBusy(true);setMessage("");setOpened(true);
   try{
     const {data,error}=await supabase.from("tla_quote_specs").select("spec,folder,has_project").eq("quote_id",row.id).maybeSingle();
     if(error)throw Error("Artwork details unavailable. Check v6 migration and access.");
     if(!data){setMessage("Legacy request: no attached artwork or structured rate information.");return;}
     const s=data as Spec;setSpec(s);setFront(s.spec.frontMethod);setBack(s.spec.backMethod);
     const [r,i]=await Promise.all([supabase.from("tla_rate_cards").select("*").eq("product",s.spec.product).maybeSingle(),supabase.from("tla_issued_quotes").select("*").eq("quote_id",row.id).maybeSingle()]);
     if(r.error||i.error)throw Error("Pricing information unavailable.");
     setRate(r.data as RateCard|null);setIssued(i.data as Issued|null);
   }catch(e){setMessage(e instanceof Error?e.message:"Unable to load quotation.");}finally{setBusy(false);}
 }
 async function previews(){
   if(!spec)return;setBusy(true);setMessage("");
   const next:string[]=[];
   try{for(const side of ["front","back"]){const {data,error}=await supabase.storage.from(bucket).download(spec.folder+"/"+side+".jpg");if(error||!data)throw Error("Private preview not available.");next.push(URL.createObjectURL(new Blob([data],{type:"image/jpeg"})));}
     urls.current.forEach(URL.revokeObjectURL);urls.current=next;setImages(next);
   }catch(e){next.forEach(URL.revokeObjectURL);setMessage(e instanceof Error?e.message:"Preview failed.");}finally{setBusy(false);}
 }
 async function artwork(){if(!spec)return;setBusy(true);try{const {data,error}=await supabase.storage.from(bucket).download(spec.folder+"/design.json");if(error||!data)throw Error("Artwork download failed.");saveBlob(new Blob([data],{type:"application/json"}),"TLA-request-"+row.id+".json");}catch(e){setMessage(e instanceof Error?e.message:"Download failed.");}finally{setBusy(false);}}
 let estimate:ReturnType<typeof calculatePrice>|null=null;
 try{if(spec&&rate)estimate=calculatePrice(rate,spec.spec.sizes.reduce((a,b)=>a+b.quantity,0),front,back);}catch{}
 async function issue(){
   if(!estimate||!spec||busy||issued)return;
   if(!window.confirm("Issue as Hometime Branding Garage and lock quotation #"+row.id+" for "+formatKES(estimate.total)+"? This does not send an email or take payment."))return;
   setBusy(true);setMessage("");
   try{const profile=await supabase.rpc("tla_v81_public_branding_identity");if(profile.error||profile.data?.id!=="hometime")throw Error("Business profile unavailable. Verify v8.1 migration.");const {error}=await supabase.rpc("tla_v6_issue_quote",{p_quote_id:row.id,p_front:front,p_back:back,p_expected_total:estimate.total});if(error)throw Error("Could not issue quote. Refresh rates, check status and retry.");
     const {data,error:readError}=await supabase.from("tla_issued_quotes").select("*").eq("quote_id",row.id).single();if(readError||!data)throw Error("Issue may have succeeded. Reload before retrying.");
     setIssued(data as Issued);setMessage("Quotation issued and locked. Download the document to share manually.");onIssued();
   }catch(e){setMessage(e instanceof Error?e.message:"Could not issue.");}finally{setBusy(false);}
 }
 async function printQuote(){
   if(!issued||!spec||busy)return;const e=escapeHTML;setBusy(true);setMessage("");try{const logo=await loadIssuerLogo(issued.issuer_snapshot);const header=issuerHeader(issued.issuer_snapshot,logo,e);
   const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><title>TLA Quotation '+row.id+'</title><style>body{font:15px Arial;color:#282117;max-width:800px;margin:40px auto;padding:20px}h1{color:#886620}table{width:100%;border-collapse:collapse}td{padding:10px;border-bottom:1px solid #ddd}td:last-child{text-align:right}.note{background:#f4eee2;padding:15px;line-height:1.6}</style></head><body>'+header+'<h2>Branding quotation TLA-'+row.id+'</h2><p>Issued '+e(new Date(issued.issued_at).toLocaleDateString("en-KE",{timeZone:"Africa/Nairobi"}))+'</p><p>Prepared for '+e(row.name||"Customer")+' · '+e(row.email||"")+'</p><p>'+e(spec.spec.product)+' · '+e(spec.spec.color)+(spec.spec.sleeveColor?' · Sleeves '+e(spec.spec.sleeveColor):'')+' · '+issued.quantity+' units</p><p>'+e(spec.spec.sizes.map(s=>s.size+" × "+s.quantity).join(", "))+'</p><p>Front: '+e(issued.front_method)+' | Back: '+e(issued.back_method)+'</p><table>'+fields.map(([k,label])=>'<tr><td>'+label+'</td><td>'+(k==="discount"?"− ":"")+formatKES(issued[k])+'</td></tr>').join("")+'</table><p class="note">Issued by '+e(issued.issuer_snapshot?issuerName(issued.issuer_snapshot):"TLA")+'. Taxes, delivery, production lead time and artwork approval require separate confirmation. This is not an invoice, accepted order or payment request.</p></body></html>';
   saveBlob(new Blob([html],{type:"text/html;charset=utf-8"}),"TLA-quotation-"+row.id+".html");}catch(e){setMessage(e instanceof Error?e.message:"Download failed.");}finally{setBusy(false);}
 }
 return <section className={styles.quote}><div className={styles.row}><button disabled={busy} onClick={()=>void load()}>{opened?"Refresh commercial details":"Artwork & commercial quotation"}</button></div>{message&&<p role="status">{message}</p>}{spec&&<>
 <p>Private front and back mockups {spec.has_project?"· Editable artwork included":"· Preview only"}</p><div className={styles.row}><button disabled={busy} onClick={()=>void previews()}>View mockups</button>{spec.has_project&&<button disabled={busy} onClick={()=>void artwork()}>Download editable design</button>}</div>
 {images.length===2&&<div className={styles.preview}>{images.map((src,i)=><figure key={i}><img src={src} alt={i?"Back mockup":"Front mockup"}/><figcaption>{i?"Back":"Front"}</figcaption></figure>)}</div>}
 {issued?<><h3>Issued quotation · {formatKES(issued.total)}</h3><p>{issuerName(issued.issuer_snapshot)} · Locked price snapshot. No payment recorded.</p><button disabled={busy} onClick={()=>void printQuote()}>Download printable quotation</button></>:<>
 <p>Issuer: Hometime Branding Garage</p><div className={styles.fields}>{(["front","back"] as const).map(s=>{const original=s==="front"?spec.spec.frontMethod:spec.spec.backMethod;return <label key={s}>{s==="front"?"Front method":"Back method"}<select disabled={busy||original==="Unbranded"} value={s==="front"?front:back} onChange={e=>s==="front"?setFront(e.target.value):setBack(e.target.value)}>{original==="Unbranded"?<option>Unbranded</option>:<><option>To be confirmed</option>{PRINT_METHODS.map(m=><option key={m}>{m}</option>)}</>}</select></label>;})}</div>
 {!rate?<p>No official rates. <Link href="/admin/pricing">Configure rate card</Link>.</p>:estimate?<div>{fields.map(([k,label])=><div className={styles.line} key={k}><span>{label}</span><span>{k==="discount"?"− ":""}{formatKES(estimate[k])}</span></div>)}</div>:<p>Confirm front and back methods.</p>}
 <button disabled={busy||!estimate||!["new","reviewing"].includes(row.status??"new")} onClick={()=>void issue()}>Issue and lock quotation</button><p>Confirm method suitability, price and artwork first. Taxes and delivery are not included. One locked quotation per request in v6.</p></>}
 </>}</section>;
}
