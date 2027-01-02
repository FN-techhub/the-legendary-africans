"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import {checkTlaAdmin} from "../lib/adminAccess";
import {supabase} from "../lib/supabaseClient";
import styles from "./Business.module.css";

const links=[["Customer access links","Share quotations and track customer responses","/admin/customer-links"],["Commercial operations","Approvals, orders, payments, production and delivery","/admin/operations"],["Business profiles","Manage Hometime identity and private payment details","/admin/businesses"],["Branding requests","Review enquiries, artwork and quotations","/admin/branding"],["Rate cards","Manage garment and printing rates","/admin/pricing"],["Shop orders","Review existing customer orders","/admin/orders"],["Products","Manage shop inventory and listings","/admin/products"],["Music","Manage tracks and releases","/admin/tracks"],["Culture","Manage cultural content","/admin/culture"]] as const;
export default function AdminDashboard(){
 const router=useRouter(),[allowed,setAllowed]=useState(false),[metrics,setMetrics]=useState<(number|null)[]>([null,null,null,null]),[recent,setRecent]=useState<{id:number;service_type:string|null;status:string|null;quantity:string|null}[]>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
 async function load(){setBusy(true);setMessage("");
   try{
     const results=await Promise.all([
       supabase.from("branding_quotes").select("id",{count:"exact",head:true}),
       supabase.from("branding_quotes").select("id",{count:"exact",head:true}).or("status.eq.new,status.is.null"),
       supabase.from("tla_issued_quotes").select("quote_id",{count:"exact",head:true}),
       supabase.from("orders").select("id",{count:"exact",head:true}),
       supabase.from("tla_issued_bundle_quotes").select("quote_id",{count:"exact",head:true}),
       supabase.from("branding_quotes").select("id,service_type,status,quantity").order("created_at",{ascending:false}).limit(5)
     ]);
     setMetrics([results[0].error?null:results[0].count,results[1].error?null:results[1].count,results[2].error||results[4].error?null:(results[2].count??0)+(results[4].count??0),results[3].error?null:results[3].count]);
     const last=results[5];setRecent(last.error?[]:(last.data??[]) as typeof recent);
     if(results.some(r=>r.error))setMessage("Some information is unavailable. Check migration and administrator access.");
   }catch{setMessage("Dashboard could not be refreshed.");}finally{setBusy(false);}
 }
 useEffect(()=>{let active=true;void checkTlaAdmin().then(ok=>{if(!active)return;if(!ok){router.replace("/admin/login");return;}setAllowed(true);void load();});return()=>{active=false;};},[router]);
 if(!allowed)return <main className={styles.shell}>Checking administrator access...</main>;
 return <main className={styles.shell}><header className={styles.header}><div><h1>TLA Business dashboard</h1><p>Branding operations and website management</p></div><div className={styles.row}><button disabled={busy} onClick={()=>void load()}>Refresh</button><button onClick={async()=>{await supabase.auth.signOut();router.replace("/admin/login");}}>Log out</button></div></header>
 {message&&<p role="status" className={styles.warning}>{message}</p>}
 <section className={styles.grid}>{["Branding requests","New enquiries","Issued quotations","Shop orders"].map((label,i)=><div className={styles.panel} key={label}>{label}<span className={styles.metric}>{metrics[i]===null?"—":metrics[i].toLocaleString("en-KE")}</span></div>)}</section>
 <h2>Manage your business</h2><nav className={styles.nav}>{links.map(([label,desc,href])=><Link key={href} href={href}>{label}<p>{desc}</p></Link>)}</nav>
 <section className={styles.panel} style={{marginTop:24}}><h2>Recent branding activity</h2>{recent.length===0?<p>No recent requests loaded.</p>:<div className={styles.list}>{recent.map(r=><div className={styles.line} key={r.id}><Link href="/admin/branding">#{r.id} · {r.service_type||"Request"}</Link><span>{r.quantity||"—"} units · {r.status||"new"}</span></div>)}</div>}<p>Shop order counts are recorded orders, not verified sales or revenue.</p></section></main>;
}
