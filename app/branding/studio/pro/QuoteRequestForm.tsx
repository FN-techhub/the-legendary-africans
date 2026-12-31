"use client";
import {useRef,useState} from "react";
import {MAX_PROJECT_UPLOAD_BYTES} from "./businessModel";
import {buildQuoteRequest,type RequestOrder} from "./quoteRequest";
import styles from "./Commerce.module.css";
import formStyles from "./RequestForm.module.css";

export function QuoteRequestForm({order,disabled,mockups,editableProject}:{order:RequestOrder;disabled:boolean;mockups:()=>{front:string;back:string};editableProject:()=>string}){
  const [contact,setContact]=useState({name:"",email:"",phone:"",notes:""}),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[sent,setSent]=useState(false);
  const lock=useRef(false); const [attach,setAttach]=useState(true);
  async function submit(e:React.FormEvent){
    e.preventDefault();
    if(disabled||lock.current||sent)return;
    lock.current=true;setBusy(true);setNotice("");
    try{
      buildQuoteRequest(contact,order);
      const photos=mockups(),project=attach?editableProject():null;
      if(project&&new Blob([project]).size>MAX_PROJECT_UPLOAD_BYTES)throw Error("Editable design exceeds 2.5 MB. Download it locally, then uncheck editable artwork to submit the two previews only.");
      const response=await fetch("/api/branding/request",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contact,order,...photos,project})});
      const result=await response.json();
      if(!response.ok)throw Error(result.message||"Request not confirmed.");
      setSent(true);setNotice("Request #"+result.reference+" submitted. TLA will review it and contact you. No payment has been made.");
    }catch(e){setNotice(e instanceof Error?e.message:"Unable to submit request.");}
    finally{lock.current=false;setBusy(false);}
  }
  return <form className={`${styles.card} ${formStyles.form}`} onSubmit={submit}>
    <h3>Send quotation request to TLA</h3>
    <p className={styles.hint}>Your contact details, garment, colour, sizes and printing preferences will be sent to TLA for review. Front and back previews are sent privately to TLA. Editable artwork is optional; retain your local design download. This is not a confirmed order or payment.</p>
    <div className={formStyles.fields}>
      <label>Full name<input required maxLength={100} value={contact.name} onChange={e=>setContact({...contact,name:e.target.value})} disabled={busy||sent}/></label>
      <label>Email<input required type="email" maxLength={200} value={contact.email} onChange={e=>setContact({...contact,email:e.target.value})} disabled={busy||sent}/></label>
      <label>Phone<input required type="tel" maxLength={25} value={contact.phone} onChange={e=>setContact({...contact,phone:e.target.value})} disabled={busy||sent}/></label>
      <label className={formStyles.notes}>Additional instructions<textarea maxLength={1000} rows={3} value={contact.notes} onChange={e=>setContact({...contact,notes:e.target.value})} disabled={busy||sent}/></label>
    </div>
    <label><input type="checkbox" checked={attach} disabled={busy||sent} onChange={e=>setAttach(e.target.checked)}/> Include editable design (up to 2.5 MB)</label>
    <div className={formStyles.actions}><button type="submit" disabled={disabled||busy||sent}>{busy?"Submitting...":sent?"Request sent":"Submit quotation request"}</button>{sent&&<button type="button" onClick={()=>{setSent(false);setNotice("");}}>Prepare another request</button>}</div>
    {notice&&<p role="status">{notice}</p>}
  </form>;
}
