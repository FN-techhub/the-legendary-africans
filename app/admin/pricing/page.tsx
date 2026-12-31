"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {supabase} from "../../lib/supabaseClient";
import {checkTlaAdmin} from "../../lib/adminAccess";
import {cents,PRODUCTS_V6,type RateCard} from "../../branding/studio/pro/businessModel";
import styles from "../Business.module.css";
const fields=[["garment","Blank garment / unit"],["dtf","DTF transfer / side / unit"],["screen","Screen printing / side / unit"],["embroidery","Embroidery / side / unit"],["heat","Heat transfer / side / unit"],["setup","One-time branding setup"]] as const;
const empty=()=>({garment:"",dtf:"",screen:"",embroidery:"",heat:"",setup:"",bulk_min:"10000",discount:"0"});
export default function PricingPage(){
 const router=useRouter(),[allowed,setAllowed]=useState(false),[rows,setRows]=useState<RateCard[]>([]),[product,setProduct]=useState<string>(PRODUCTS_V6[0]),[draft,setDraft]=useState(empty),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function load(){setBusy(true);const {data,error}=await supabase.from("tla_rate_cards").select("*");setBusy(false);if(error){setMessage("Rate cards unavailable. Apply v6 migration.");return;}const next=(data??[]) as RateCard[];setRows(next);fill(product,next);}
 function fill(id:string,list:RateCard[]){const r=list.find(r=>r.product===id);setDraft(r?{garment:(r.garment/100).toFixed(2),dtf:(r.dtf/100).toFixed(2),screen:(r.screen/100).toFixed(2),embroidery:(r.embroidery/100).toFixed(2),heat:(r.heat/100).toFixed(2),setup:(r.setup/100).toFixed(2),bulk_min:String(r.bulk_min),discount:(r.discount_bps/100).toFixed(2)}:empty());}
 useEffect(()=>{void checkTlaAdmin().then(ok=>{if(!ok){router.replace("/admin/login");return;}setAllowed(true);void load();});},[router]);
 async function save(e:React.FormEvent){e.preventDefault();setMessage("");setBusy(true);try{
   const bulk=Number(draft.bulk_min),discount=cents(draft.discount);
   if(!/^\d+$/.test(draft.bulk_min)||bulk<1||bulk>10000||discount>10000)throw Error("Invalid bulk threshold or discount percentage.");
   const r={product,garment:cents(draft.garment),dtf:cents(draft.dtf),screen:cents(draft.screen),embroidery:cents(draft.embroidery),heat:cents(draft.heat),setup:cents(draft.setup),bulk_min:bulk,discount_bps:discount,updated_at:new Date().toISOString()};
   const {error}=await supabase.from("tla_rate_cards").upsert(r,{onConflict:"product"});if(error)throw Error("Rate card was not saved.");
   setRows(old=>[...old.filter(x=>x.product!==product),r]);setMessage("Rate card saved. Existing issued quotations remain unchanged.");
 }catch(err){setMessage(err instanceof Error?err.message:"Could not save rates.");}finally{setBusy(false);}}
 if(!allowed)return <main className={styles.shell}>Checking administrator access...</main>;
 return <main className={styles.shell}><header className={styles.header}><div><h1>Commercial rate cards</h1><p>Official KES rates for quotations. No prices have been assumed.</p></div><Link href="/admin">Admin dashboard</Link></header>
 <div className={styles.grid}>{PRODUCTS_V6.map(p=><button key={p} className={styles.panel} disabled={busy} onClick={()=>{setProduct(p);fill(p,rows);setMessage("");}} aria-pressed={p===product}>{p} · {rows.some(r=>r.product===p)?"Configured":"Not set"}</button>)}</div>
 <form className={styles.panel} onSubmit={save}><h2>{product}</h2><p>Only enter approved rates. Enter 0 only when the service is genuinely free. Rates do not encode material compatibility; confirm each method with production before issuing.</p><div className={styles.fields}>{fields.map(([k,label])=><label key={k}>{label} (KES)<input required inputMode="decimal" value={draft[k]} disabled={busy} onChange={e=>setDraft({...draft,[k]:e.target.value})}/></label>)}<label>Bulk discount starts at units<input required inputMode="numeric" value={draft.bulk_min} onChange={e=>setDraft({...draft,bulk_min:e.target.value})} disabled={busy}/></label><label>Bulk discount % (0–100)<input required inputMode="decimal" value={draft.discount} onChange={e=>setDraft({...draft,discount:e.target.value})} disabled={busy}/></label></div><button className={styles.primary} disabled={busy} type="submit">Save rate card</button>{message&&<p role="status">{message}</p>}<p>Discount covers garment and per-side branding charges, not setup. Taxes and delivery remain subject to separate confirmation.</p></form></main>;
}
