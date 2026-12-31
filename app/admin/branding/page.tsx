"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import {supabase} from "../../lib/supabaseClient";
import {checkTlaAdmin} from "../../lib/adminAccess";
import styles from "./Quotes.module.css";
import {QuoteBusiness} from "./QuoteBusiness";
import {BundleDetails} from "./BundleDetails";

type Quote={id:number;created_at:string;name:string|null;email:string|null;phone:string|null;service_type:string|null;quantity:string|null;details:string|null;status:string|null};
const statuses=["new","reviewing","quoted","closed"];
export default function AdminBrandingQuotes(){
  const router=useRouter(),[allowed,setAllowed]=useState(false),[rows,setRows]=useState<Quote[]>([]),[message,setMessage]=useState(""),[busy,setBusy]=useState(false),[filter,setFilter]=useState("all");
  async function load(){
    setBusy(true);setMessage("");
    try{
      const {data,error}=await supabase.from("branding_quotes").select("id,created_at,name,email,phone,service_type,quantity,details,status").order("created_at",{ascending:false}).limit(200);
      if(error)throw Error("Could not load branding requests. Check administrator access.");
      setRows((data??[]) as Quote[]);
    }catch(e){setMessage(e instanceof Error?e.message:"Unable to load requests.");}
    finally{setBusy(false);}
  }
  useEffect(()=>{let alive=true;void checkTlaAdmin().then(ok=>{if(!alive)return;if(!ok){router.replace("/admin/login");return;}setAllowed(true);void load();});return()=>{alive=false;};},[router]);
  async function update(id:number,status:string){
    if(!statuses.includes(status))return;
    setBusy(true);setMessage("");
    try{
      const {data,error}=await supabase.from("branding_quotes").update({status}).eq("id",id).select("id,status").single();
      if(error||!data)throw Error("Status change was not saved. Collection quotations must be issued before marking quoted; issued collections cannot return to new/reviewing.");
      setRows(old=>old.map(r=>r.id===id?{...r,status}:r));setMessage("Status updated.");
    }catch(e){setMessage(e instanceof Error?e.message:"Unable to save.");}
    finally{setBusy(false);}
  }
  if(!allowed)return <main className={styles.shell}><p>Checking administrator access...</p></main>;
  const visible=rows.filter(r=>filter==="all"||(r.status??"new")===filter);
  return <main className={styles.shell}><header className={styles.header}><div><h1>Branding requests</h1><p>Review customer enquiries and follow their quotation status.</p></div><Link href="/admin">Admin dashboard</Link></header><div className={styles.toolbar}><label>Status <select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All</option>{statuses.map(s=><option key={s}>{s}</option>)}</select></label><button type="button" onClick={()=>void load()} disabled={busy}>Refresh</button><span>{visible.length} of {rows.length} loaded (latest 200)</span></div>{message&&<p role="status">{message}</p>}{!busy&&!visible.length&&<p>No matching requests.</p>}<div className={styles.list}>{visible.map(r=><article key={r.id} className={styles.card}><div className={styles.header}><div><h2>{r.name||"Unnamed request"}</h2><p>#{r.id} · {new Date(r.created_at).toLocaleDateString("en-KE")}</p></div><label>Status <select value={r.status??"new"} disabled={busy} onChange={e=>void update(r.id,e.target.value)}>{r.status&&!statuses.includes(r.status)&&<option value={r.status}>{r.status}</option>}{statuses.map(s=><option key={s}>{s}</option>)}</select></label></div><p>{r.email||"No email"} · {r.phone||"No phone"}</p><p><strong>{r.service_type||"Service not specified"}</strong> · {r.quantity||"Quantity not specified"}</p><p className={styles.details}>{r.details||"No details"}</p>{r.details?.startsWith("TLA Collection enquiry\n")?<BundleDetails id={r.id} status={r.status} onIssued={()=>void load()}/>:<QuoteBusiness row={r} onIssued={()=>void load()}/>}</article>)}</div></main>;
}
