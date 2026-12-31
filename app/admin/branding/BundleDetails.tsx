"use client";
import {useState} from "react";
import {supabase} from "../../lib/supabaseClient";
import {lineLabel,collectionById,type BundleLine} from "../../branding/collections/catalog";
import {FILE_TYPES,type StoredAttachment} from "../../branding/collections/artworkModel";
import {saveBlob} from "../../branding/studio/pro/projectIO";
import styles from "../Business.module.css";
const labels={artwork:"Brand artwork",reference:"Product reference",front:"Front studio preview",back:"Back studio preview"};
export function BundleDetails({id}:{id:number}){
 const [data,setData]=useState<{collection:string;lines:BundleLine[]}|null>(null),[files,setFiles]=useState<StoredAttachment[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function load(){
  setBusy(true);setError("");
  try{
   const {data,error}=await supabase.from("tla_bundle_specs").select("collection,lines").eq("quote_id",id).maybeSingle();
   if(error||!data)throw Error("Structured collection request unavailable.");
   setData(data as {collection:string;lines:BundleLine[]});setFiles([]);
   const result=await supabase.from("tla_bundle_artwork").select("attachments").eq("quote_id",id).maybeSingle();
   if(result.error)throw Error("Item list loaded, but attachments unavailable. Check the v7.2 migration and administrator access.");
   setFiles((result.data?.attachments??[]) as StoredAttachment[]);
  }catch(e){setError(e instanceof Error?e.message:"Unable to load details.");}finally{setBusy(false);}
 }
 async function download(f:StoredAttachment){
  setBusy(true);setError("");
  try{
   const {data,error}=await supabase.storage.from("tla-private-branding").download(f.object);
   if(error||!data)throw Error("Private file could not be downloaded.");
   const name=f.name.replace(/\.[^.]*$/,"").replace(/[^a-zA-Z0-9 _-]/g,"_").slice(0,100)||"attachment";
   saveBlob(new Blob([data],{type:"application/octet-stream"}),"TLA-"+id+"-"+name+"."+FILE_TYPES[f.type]);
  }catch(e){setError(e instanceof Error?e.message:"Download failed.");}finally{setBusy(false);}
 }
 function attachments(item:string){return files.filter(f=>f.item===item).map(f=><div className={styles.line} key={f.object}><span>{labels[f.kind]} · {f.name} · {Math.ceil(f.size/1000)} KB</span><button type="button" disabled={busy} onClick={()=>void download(f)}>Download</button></div>);}
 return <section className={styles.quote}><h3>Collection enquiry</h3><button disabled={busy} onClick={()=>void load()}>{data?"Refresh item list":"Review item list"}</button>{error&&<p role="status">{error}</p>}{data&&<>
  <p>{collectionById(data.collection)?.title??data.collection}</p>
  <h4>Shared brand artwork</h4>{files.some(f=>f.item==="shared")?attachments("shared"):<p>No shared artwork attached.</p>}
  {data.lines.map(l=><div key={l.item}><div className={styles.line}><div><strong>{lineLabel(l)}</strong><p>{l.spec||"Specification pending"}</p>{l.useShared&&<p>Use shared brand artwork</p>}{l.designHelp&&<p>TLA design assistance requested</p>}{l.studioColor&&<p>Studio colour: {l.studioColor}{l.studioSleeveColor?" · Sleeves "+l.studioSleeveColor:""} · Front/back previews</p>}</div><span>{l.quantity} units</span></div>{attachments(l.item)}</div>)}
  {files.length>0&&<p>Customer files are private, untrusted uploads. Download only when needed and scan before opening. Mockups are preview-only, not print-ready files.</p>}
  <p>Manual pricing and design review required. Do not use single-garment pricing to price this bundle.</p>
 </>}</section>;
}
