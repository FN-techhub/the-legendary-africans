"use client";
import {useState} from "react";
import {supabase} from "../../lib/supabaseClient";
import {lineLabel,collectionById,type BundleLine} from "../../branding/collections/catalog";
import {FILE_TYPES,type StoredAttachment} from "../../branding/collections/artworkModel";
import {saveBlob} from "../../branding/studio/pro/projectIO";
import {previewBytes} from "../../branding/studio/pro/businessModel";
import {BundlePricing} from "./BundlePricing";
import type {IssuedBundle} from "./bundleQuoteModel";
import type {QuoteImage} from "./bundleQuoteDocument";
import shared from "../Business.module.css";
import styles from "./BundleBusiness.module.css";
const labels={artwork:"Brand artwork",reference:"Product reference",front:"Front studio preview",back:"Back studio preview"};
export function BundleDetails({id,status,onIssued}:{id:number;status:string|null;onIssued:()=>void}){
 const [data,setData]=useState<{collection:string;lines:BundleLine[]}|null>(null),[files,setFiles]=useState<StoredAttachment[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false),[issued,setIssued]=useState<IssuedBundle|null>(null),[pricingReady,setPricingReady]=useState(false),[images,setImages]=useState<QuoteImage[]>([]);
 async function load(){
  setBusy(true);setError("");setPricingReady(false);
  try{
   const {data,error}=await supabase.from("tla_bundle_specs").select("collection,lines").eq("quote_id",id).maybeSingle();
   if(error||!data)throw Error("Structured collection request unavailable.");
   setData(data as {collection:string;lines:BundleLine[]});
   const result=await supabase.from("tla_bundle_artwork").select("attachments").eq("quote_id",id).maybeSingle();
   if(result.error)throw Error("Item list loaded, but attachments unavailable. Check the v7.2 migration and administrator access.");
   setFiles((result.data?.attachments??[]) as StoredAttachment[]);
   const q=await supabase.from("tla_issued_bundle_quotes").select("*").eq("quote_id",id).maybeSingle();
   if(q.error)throw Error("Commercial pricing unavailable. Verify the v8 migration and admin access.");
   setIssued(q.data as IssuedBundle|null);setPricingReady(true);
  }catch(e){setError(e instanceof Error?e.message:"Unable to load details.");}finally{setBusy(false);}
 }
 async function download(f:StoredAttachment){
  setBusy(true);setError("");
  try{const {data,error}=await supabase.storage.from("tla-private-branding").download(f.object);
   if(error||!data)throw Error("Private file could not be downloaded.");
   const name=f.name.replace(/\.[^.]*$/,"").replace(/[^a-zA-Z0-9 _-]/g,"_").slice(0,100)||"attachment";
   saveBlob(new Blob([data],{type:"application/octet-stream"}),"TLA-"+id+"-"+name+"."+FILE_TYPES[f.type]);
  }catch(e){setError(e instanceof Error?e.message:"Download failed.");}finally{setBusy(false);}
 }
 async function previews(){
  setBusy(true);setError("");const next:QuoteImage[]=[];let failed=0;
  try{for(const f of files.filter(f=>(f.kind==="front"||f.kind==="back")&&f.type==="image/jpeg")){
   try{
    const {data,error}=await supabase.storage.from("tla-private-branding").download(f.object);
    if(error||!data||data.size>250000)throw Error("Preview unavailable");
    const bytes=new Uint8Array(await data.arrayBuffer());let binary="";for(const b of bytes)binary+=String.fromCharCode(b);
    const url="data:image/jpeg;base64,"+btoa(binary);previewBytes(url);
    next.push({item:f.item,side:f.kind as "front"|"back",data:url});
   }catch{failed++;}
  }setImages(next);if(failed)setError(failed+" mockup(s) could not be safely previewed. Original download remains available.");
  }finally{setBusy(false);}
 }
 function attachments(item:string){return files.filter(f=>f.item===item).map(f=><div className={styles.attachment} key={f.object}><span>{labels[f.kind]} · {f.name} · {Math.ceil(f.size/1000)} KB</span><button type="button" disabled={busy} onClick={()=>void download(f)}>Download</button></div>);}
 return <section className={shared.quote}><div className={styles.heading}><h3>Collection enquiry</h3><button disabled={busy} onClick={()=>{if(!data||!pricingReady||issued||window.confirm("Refresh item list? Unsaved price entries will be cleared."))void load();}}>{data?"Refresh item list":"Review item list"}</button></div>{error&&<p role="status" className={styles.notice}>{error}</p>}{data&&<>
 <p>{collectionById(data.collection)?.title??data.collection} · {data.lines.length} products</p>
 {files.some(f=>f.kind==="front"||f.kind==="back")&&<button type="button" disabled={busy} onClick={()=>void previews()}>{busy?"Loading…":"View private mockups"}</button>}
 <details className={styles.shared}><summary>Shared artwork ({files.filter(f=>f.item==="shared").length})</summary>{files.some(f=>f.item==="shared")?attachments("shared"):<p>No shared artwork attached.</p>}</details>
 {data.lines.map(l=><article className={styles.product} key={l.item}><div className={styles.heading}><strong>{lineLabel(l)}</strong><span>{l.quantity} units</span></div><p>{l.spec||"Specification pending"}</p>{l.useShared&&<p>Use shared artwork</p>}{l.designHelp&&<p>Design assistance requested</p>}{l.studioColor&&<p><span className={styles.swatch} style={{background:l.studioColor}}/> Fabric {l.studioColor}{l.studioSleeveColor?" · Sleeves "+l.studioSleeveColor:""}</p>}
 {images.some(i=>i.item===l.item)&&<div className={styles.preview}>{images.filter(i=>i.item===l.item).map(i=><figure key={i.side}><img src={i.data} alt={lineLabel(l)+" "+i.side+" mockup"}/><figcaption>{i.side==="front"?"Front":"Back"}</figcaption></figure>)}</div>}{attachments(l.item)}</article>)}
 {files.length>0&&<p>Private customer files are untrusted. Download original artwork and references only when needed; scan before opening. Mockups are preview-only.</p>}
 {pricingReady&&<BundlePricing id={id} status={status} lines={data.lines} issued={issued} images={images} collectionName={collectionById(data.collection)?.title??data.collection} onIssued={async()=>{await load();onIssued();}}/>}
 </>}</section>;
}
