"use client";
import {useEffect,useState} from "react";
import type {Attachment,Kind} from "./artworkModel";
import {FILE_TYPES} from "./artworkModel";
import styles from "./Collections.module.css";

export function AttachmentPreview({attachment}:{attachment:Attachment}){
 const [preview,setPreview]=useState("");const [failed,setFailed]=useState(false);
 useEffect(()=>{
  setPreview("");setFailed(false);
  if(!attachment.type.startsWith("image/"))return;
  const url=URL.createObjectURL(attachment.file);setPreview(url);
  return ()=>URL.revokeObjectURL(url);
 },[attachment.file,attachment.type]);
 const title=attachment.kind==="front"?"Front mockup":attachment.kind==="back"?"Back mockup":attachment.name;
 return <span className={styles.attachmentThumb}>{preview&&!failed?<img src={preview} alt={title} onError={()=>setFailed(true)} loading="lazy"/>:<span>{attachment.type==="application/pdf"?"PDF":"Image"}</span>}</span>;
}

export function BundleArtwork({item,kind,label,files,disabled,onAdd,onRemove}:{item:string;kind:Kind;label:string;files:Attachment[];disabled:boolean;onAdd:(item:string,kind:Kind,files:File[])=>void;onRemove:(item:string,kind:Kind,index:number)=>void}){
 const group=files.filter(f=>f.item===item&&f.kind===kind);
 return <div className={styles.attach}>
  <label>{label}<span className={styles.filePicker}>{group.length?"Add more files":label.includes("opens live studio")?"Upload & preview":"Choose files"}<input aria-label={label} type="file" accept={Object.keys(FILE_TYPES).join(",")} multiple disabled={disabled} onChange={e=>{const list=Array.from(e.target.files??[]);e.target.value="";if(list.length)onAdd(item,kind,list);}}/></span></label>
  {group.map((f,i)=><div className={styles.fileRow} key={i}><AttachmentPreview attachment={f}/><span className={styles.fileName}>{f.name}<small>{Math.ceil(f.size/1000)} KB · Attached</small></span><button type="button" disabled={disabled} aria-label={"Remove "+f.name} onClick={()=>onRemove(item,kind,i)}>Remove</button></div>)}
 </div>;
}
