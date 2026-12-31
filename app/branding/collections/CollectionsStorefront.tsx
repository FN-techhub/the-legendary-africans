"use client";
import {useEffect,useRef,useState} from "react";
import {AttachmentPreview,BundleArtwork} from "./BundleArtwork";
import {MAX_ATTACH_BYTES,MAX_FILES,retryWaitSeconds,remainingRetrySeconds,fileMeta,validateAttachments,studioProduct,type Attachment,type Kind} from "./artworkModel";
import {ProStudio,type BundleStudioDraft,type BundleStudioProps} from "../studio/pro/ProStudio";
import {COLLECTIONS,ITEMS,STUDIO_ITEMS,MAX_BUNDLE_LINES,MAX_BUNDLE_UNITS,addItems,buildBundle,lineLabel,type ItemId,type BundleLine} from "./catalog";
import styles from "./Collections.module.css";

export function CollectionsStorefront(){
 const [id,setId]=useState("schools"),[lines,setLines]=useState<BundleLine[]>([]),[contact,setContact]=useState({name:"",email:"",phone:"",notes:"",budget:"",deadline:""}),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[sent,setSent]=useState(false);
 const [files,setFiles]=useState<Attachment[]>([]),[studio,setStudio]=useState<BundleStudioProps|null>(null);
 const drafts=useRef<Partial<Record<ItemId,BundleStudioDraft>>>({});
 const [attachmentError,setAttachmentError]=useState("");
 const [retryUntil,setRetryUntil]=useState(0),[retryRemaining,setRetryRemaining]=useState(0);
 useEffect(()=>{
   if(!retryUntil)return;
   const tick=()=>{const seconds=remainingRetrySeconds(retryUntil,Date.now());setRetryRemaining(seconds);if(!seconds)setRetryUntil(0);};
   tick();const timer=window.setInterval(tick,1000);return()=>window.clearInterval(timer);
 },[retryUntil]);
 const retryLabel=Math.floor(retryRemaining/60)+":"+String(retryRemaining%60).padStart(2,"0");
 const lock=useRef(false);const builder=useRef<HTMLElement|null>(null);
 const selected=COLLECTIONS.find(c=>c.id===id)!;
 const total=lines.reduce((sum,l)=>sum+l.quantity,0);
 function choose(value:string){
   if(busy||sent)return;
   if(value!==id&&(lines.length||files.length)&&!window.confirm("Start a new collection basket? Your current items and attachments will be cleared."))return;
   if(value!==id){setId(value);clearBasket();setMessage("");}
   builder.current?.scrollIntoView({behavior:"smooth",block:"start"});
 }
 function add(ids:readonly ItemId[]){if(busy||sent)return;const next=addItems(lines,ids);setLines(next);setMessage(next.length===MAX_BUNDLE_LINES?"Maximum 24 different products per request.":"");}
 function clearBasket(){setLines([]);setFiles([]);drafts.current={};setAttachmentError("");}
 function patch(item:ItemId,value:Partial<BundleLine>){setLines(old=>old.map(l=>l.item===item?{...l,...value}:l));}
 function removeItem(item:ItemId){setLines(old=>old.filter(l=>l.item!==item));setFiles(old=>old.filter(f=>f.item!==item));delete drafts.current[item];}
 function withinLimit(next:Attachment[]){if(next.length>MAX_FILES||next.reduce((n,f)=>n+f.size,0)>MAX_ATTACH_BYTES)throw Error("Maximum 12 attachments and 3.6 MB combined. Remove or reduce files before adding more.");}
 function attach(item:string,kind:Kind,newFiles:File[]){
   if(busy||sent)return;
   try{const next=[...files,...newFiles.map(file=>({...fileMeta(item,kind,file),file}))];withinLimit(next);setFiles(next);setAttachmentError("");}
   catch(e){setAttachmentError(e instanceof Error?e.message:"Attachment failed.");}
 }
 function removeFile(item:string,kind:Kind,index:number){
   const target=files.filter(f=>f.item===item&&f.kind===kind)[index];
   const next=files.filter(f=>f!==target);setFiles(next);
   if(item==="shared"&&!next.some(f=>f.item==="shared"))setLines(old=>old.map(l=>({...l,useShared:false})));
   setAttachmentError("");
 }
 function discardDesign(item:ItemId){delete drafts.current[item];setFiles(old=>old.filter(f=>f.item!==item||(f.kind!=="front"&&f.kind!=="back")));patch(item,{studioColor:undefined});}
 function openStudio(line:BundleLine){
   const productId=studioProduct(line.item);if(!productId)return;
   const artwork=files.filter(f=>f.kind==="artwork"&&(f.item===line.item||(line.useShared&&f.item==="shared"))&&f.type.startsWith("image/")).map(f=>f.file);
   const close=()=>{setStudio(null);requestAnimationFrame(()=>document.getElementById("item-"+line.item)?.scrollIntoView({block:"center"}));};
   setStudio({productId,artwork,draft:drafts.current[line.item],onCancel:close,onSave:(photos,draft)=>{
     const previews=(["front","back"] as const).map(kind=>{
       const bytes=Uint8Array.from(atob(photos[kind].split(",")[1]),c=>c.charCodeAt(0));
       const file=new File([bytes],line.item+"-"+kind+".jpg",{type:"image/jpeg"});
       return {...fileMeta(line.item,kind,file),file};
     });
     const next=[...files.filter(f=>f.item!==line.item||(f.kind!=="front"&&f.kind!=="back")),...previews];withinLimit(next);
     setFiles(next);drafts.current[line.item]=draft;patch(line.item,{studioColor:draft.design.color});setAttachmentError("");close();
   }});
   requestAnimationFrame(()=>window.scrollTo({top:0}));
 }
 async function submit(e:React.FormEvent){
   e.preventDefault();if(lock.current||sent||retryUntil>Date.now())return;
   lock.current=true;setBusy(true);setMessage("");
   try{
     const requestContact={name:contact.name,email:contact.email,phone:contact.phone,notes:[contact.notes,contact.budget?"Budget (customer estimate): "+contact.budget:"",contact.deadline?"Requested deadline: "+contact.deadline:""].filter(Boolean).join("\n")};
     const bundle=buildBundle({collection:id,lines,contact:requestContact});validateAttachments(files,bundle.lines);
     const form=new FormData();form.set("payload",JSON.stringify({collection:id,lines,contact:requestContact,attachments:files.map(({item,kind})=>({item,kind}))}));
     files.forEach((f,i)=>form.set("file"+i,f.file));
     const res=await fetch("/api/branding/bundle-artwork",{method:"POST",body:form});
     const result=await res.json();
     if(res.status===429){const seconds=retryWaitSeconds(res.headers.get("Retry-After"));setRetryUntil(Date.now()+seconds*1000);setRetryRemaining(seconds);setMessage("Submission limit reached. Your basket and attachments are retained while you wait. Nothing was uploaded for this attempt.");return;}
     if(!res.ok)throw Error(result.message||"Request not confirmed.");
     setSent(true);setMessage("Collection enquiry #"+result.reference+" submitted. TLA will confirm availability, design requirements and pricing. No payment has been made.");
   }catch(e){setMessage(e instanceof Error?e.message:"Unable to submit request.");}
   finally{lock.current=false;setBusy(false);}
 }
 return <><main className={styles.shell} hidden={!!studio}>
   <header className={styles.mast}><a href="/" className={styles.brand}>THE LEGENDARY AFRICANS</a><div><a href="/shop">Shop</a><a className={styles.studioLink} href="/branding/studio/pro">Design studio ↗</a></div></header>
   <section className={styles.hero}><div className={styles.heroText}><p className={styles.eyebrow}>BRANDING & MERCHANDISE</p><h1>Make your brand<br/><em>unmistakable.</em></h1><p>From school uniforms and corporate kits to celebrations and creator merchandise. Build a collection that speaks for you.</p><div className={styles.actions}><a href="#collections" className={styles.primary}>Explore collections</a><a href="/branding/studio/pro" className={styles.secondary}>Customize a garment</a></div></div><div className={styles.heroArt}><img src="/garments-v2/heritage-tshirt/front.png" alt="Blank premium cotton T-shirt on a wooden hanger in the TLA Heritage studio"/></div></section>
   <section id="collections" className={styles.section}><div className={styles.sectionHeading}><div><p className={styles.eyebrow}>TAILORED TO YOUR NEEDS</p><h2>Shop by collection</h2></div><p>Choose a ready-made idea or create your own list.</p></div>
   <div className={styles.grid}>{COLLECTIONS.map(c=><button key={c.id} disabled={busy||sent} onClick={()=>choose(c.id)} className={styles.card}><div className={styles.picture} style={{backgroundPosition:(c.image%4)*100/3+"% "+Math.floor(c.image/4)*100+"%"}} role="img" aria-label={c.title+" merchandise inspiration"}/><div className={styles.cardBody}><h3>{c.title}</h3><p>{c.description}</p><span>Explore collection <span aria-hidden="true">↗</span></span></div></button>)}</div>
   </section>
   <section className={styles.builder} ref={builder} id="bundle-builder">
    <div className={styles.sectionHeading}><div><p className={styles.eyebrow}>BUILD YOUR PACKAGE</p><h2>{selected.title}</h2></div><label className={styles.switch}>Collection<select value={id} disabled={busy||sent} onChange={e=>choose(e.target.value)}>{COLLECTIONS.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label></div>
    <div className={styles.layout}><div>
      <h3>Recommended packages</h3><div className={styles.packages}>{selected.packages.map(p=><button disabled={busy||sent} className={styles.package} key={p.name} onClick={()=>add(p.items)}><strong>{p.name}</strong><span>{p.items.map(i=>ITEMS[i]).join(" · ")}</span><b>+ Add package</b></button>)}</div>
      <h3>Choose individual products</h3><div className={styles.items}>{selected.items.map(item=><div key={item} className={styles.item}><div><strong>{ITEMS[item]}</strong>{STUDIO_ITEMS.includes(item)?<a href="#bundle-builder" onClick={()=>add([item])}>Add to customize</a>:<span>Design consultation</span>}</div><button disabled={busy||sent||lines.some(l=>l.item===item)} onClick={()=>add([item])}>{lines.some(l=>l.item===item)?"Added":"+ Add"}</button></div>)}</div>
      <div className={styles.custom}><h3>Can't find your product?</h3><p>Send a photo of the item you need, with your preferred materials and branding.</p><button type="button" className={styles.secondary} disabled={busy||sent||lines.some(l=>l.item==="custom")} onClick={()=>add(["custom"])}>+ Add a custom product</button></div>
    </div>
    <aside className={styles.basket}><h3>Your enquiry basket</h3><p>{lines.length} products · {total} units</p>
    <div className={styles.shared}><h4>Shared brand artwork</h4><p>Upload a logo once, then select which products should use it. Original files are sent privately to TLA. Saved studio previews do not automatically change when you replace artwork.</p><BundleArtwork item="shared" kind="artwork" label="School crest, logo or artwork" files={files} disabled={busy||sent} onAdd={attach} onRemove={removeFile}/><p>{files.length}/{MAX_FILES} files · {(files.reduce((n,f)=>n+f.size,0)/1_000_000).toFixed(2)}/3.6 MB used. PNG, JPG, WebP, PDF; 2.5 MB per file.</p></div>{lines.length===0?<div className={styles.empty}>Add products or a package to get started.</div>:<div className={styles.basketList}>{lines.map(line=><div className={styles.line} id={"item-"+line.item} key={line.item}><div className={styles.lineHeader}><strong>{lineLabel(line)}</strong><button disabled={busy||sent} onClick={()=>removeItem(line.item)} aria-label={"Remove "+lineLabel(line)}>Remove</button></div>{line.item==="custom"&&<label>Product name<input className={styles.fullInput} maxLength={100} placeholder="e.g. checked school uniform" value={line.customName??""} disabled={busy||sent} onChange={e=>patch(line.item,{customName:e.target.value})}/></label>}<label>Quantity<input type="number" min={1} max={10000} value={line.quantity} disabled={busy||sent} onChange={e=>setLines(old=>old.map(l=>l.item===line.item?{...l,quantity:Number(e.target.value)}:l))}/></label><label>Colour, sizes, material or design requirements<textarea rows={2} maxLength={240} value={line.spec} placeholder="e.g. navy blue, logo embroidered" disabled={busy||sent} onChange={e=>setLines(old=>old.map(l=>l.item===line.item?{...l,spec:e.target.value}:l))}/></label>
      <BundleArtwork item={line.item} kind="reference" label="Product reference photos / PDF (style, fabric or existing uniform)" files={files} disabled={busy||sent} onAdd={attach} onRemove={removeFile}/>
      <BundleArtwork item={line.item} kind="artwork" label="Item-specific logo or artwork" files={files} disabled={busy||sent} onAdd={attach} onRemove={removeFile}/>
      <label className={styles.tick}><input type="checkbox" disabled={busy||sent||!files.some(f=>f.item==="shared")} checked={!!line.useShared} onChange={e=>patch(line.item,{useShared:e.target.checked})}/> Use shared brand artwork</label>
      <label className={styles.tick}><input type="checkbox" disabled={busy||sent} checked={!!line.designHelp} onChange={e=>patch(line.item,{designHelp:e.target.checked})}/> I need TLA design assistance</label>
      {studioProduct(line.item)?<div className={styles.studioActions}><button className={styles.secondary} type="button" disabled={busy||sent} onClick={()=>openStudio(line)}>{line.studioColor?"Edit saved design":"Customize in Heritage Studio"}</button>{line.studioColor&&<><span>✓ Front & back previews saved · {line.studioColor}</span><div className={styles.savedPreviews}>{files.filter(f=>f.item===line.item&&(f.kind==="front"||f.kind==="back")).map(f=><figure key={f.kind}><AttachmentPreview attachment={f}/><figcaption>{f.kind==="front"?"Front":"Back"}</figcaption></figure>)}</div><button type="button" disabled={busy||sent} onClick={()=>discardDesign(line.item)}>Remove saved previews</button></>}</div>:<p className={styles.hint}>Reference and artwork will be reviewed by TLA. Visual template not available yet.</p>}
      </div>)}</div>}
    {attachmentError&&<p className={styles.notice} role="alert">{attachmentError}</p>}
    <form onSubmit={submit} className={styles.form}><h3>Request a custom quotation</h3><p>Prices and availability are confirmed by TLA after review. This is not an order or payment.</p><label>Name / organisation<input required maxLength={100} value={contact.name} disabled={busy||sent} onChange={e=>setContact({...contact,name:e.target.value})}/></label><label>Email<input type="email" required maxLength={200} value={contact.email} disabled={busy||sent} onChange={e=>setContact({...contact,email:e.target.value})}/></label><label>Phone<input type="tel" required maxLength={25} value={contact.phone} disabled={busy||sent} onChange={e=>setContact({...contact,phone:e.target.value})}/></label><label>Budget in KES (optional)<input maxLength={60} value={contact.budget} disabled={busy||sent} placeholder="e.g. 50,000–70,000" onChange={e=>setContact({...contact,budget:e.target.value})}/></label><label>Requested deadline (optional)<input type="date" value={contact.deadline} disabled={busy||sent} onChange={e=>setContact({...contact,deadline:e.target.value})}/></label><label>Delivery location or other instructions<textarea rows={3} maxLength={750} value={contact.notes} disabled={busy||sent} onChange={e=>setContact({...contact,notes:e.target.value})}/></label><button className={styles.primary} type="submit" disabled={busy||sent||retryRemaining>0||!lines.length||total>MAX_BUNDLE_UNITS}>{busy?"Sending…":sent?"Enquiry sent":retryRemaining?"Try again in "+retryLabel:"Send collection enquiry"}</button>{sent&&<button type="button" className={styles.secondary} onClick={()=>{setSent(false);clearBasket();setMessage("");}}>Start another enquiry</button>}{message&&<p role="status" aria-live="polite" className={styles.notice}>{message}</p>}</form></aside></div>
   </section>
   <section className={styles.footer}><h2>Want to see your design on a garment?</h2><p>Use our realistic Heritage studio for independent front and back artwork, fabric colours and mockup downloads.</p><a href="/branding/studio/pro" className={styles.primary}>Open Pro Studio ↗</a></section>
 </main>{studio&&<ProStudio bundle={studio}/>}</>;
}
