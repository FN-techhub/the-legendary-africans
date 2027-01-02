"use client";
import {useState} from "react";
import {validDelivery,type Delivery,type DeliveryDraft} from "./deliveryModel";
import styles from "../Business.module.css";
import local from "./Operations.module.css";
export default function DeliveryEditor({delivery,name,phone,stage,busy,onSave}:{delivery:Delivery|null;name:string;phone:string;stage:string;busy:boolean;onSave:(d:DeliveryDraft)=>void}){
 const [draft,setDraft]=useState<DeliveryDraft>(delivery??{recipient:name,phone,destination:"",courier:"",tracking_reference:"",share_tracking:false});
 const locked=["dispatched","delivered"].includes(stage);
 const fields:[Exclude<keyof DeliveryDraft,"share_tracking">,string,number][]=[["recipient","Recipient",120],["phone","Delivery phone",24],["destination","Delivery destination / address",300],["courier","Courier or delivery service",100],["tracking_reference","Tracking / dispatch reference (optional)",80]];
 return <section><h3>Delivery details</h3>
 {locked&&!delivery?<p>Legacy order: no structured delivery details were recorded before dispatch.</p>:<>
 <p>{locked?"Saved dispatch details are locked.":"Confirm the recipient and destination before dispatch. Save your changes before advancing the order. Delivery details remain private."}</p>
 <div className={styles.fields}>{fields.map(([key,label,max])=><label key={key}>{label}<input disabled={busy||locked} value={draft[key]} maxLength={max} onChange={e=>setDraft(p=>({...p,[key]:e.target.value}))}/></label>)}</div>
 <label className={local.check}><input type="checkbox" disabled={busy||locked} checked={draft.share_tracking} onChange={e=>setDraft(p=>({...p,share_tracking:e.target.checked}))}/> Share only the courier name and tracking reference on the private customer portal after dispatch.</label>
 {!locked&&<button disabled={busy||!validDelivery(draft)} onClick={()=>onSave(draft)}>Save delivery details</button>}
 {delivery&&<p>Delivery details saved{delivery.dispatched_at?" · Dispatch recorded":""}{delivery.delivered_at?" · Delivery confirmed":""}.</p>}
 </>}
 </section>;
}
