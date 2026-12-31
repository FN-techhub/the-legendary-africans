"use client";

import type {CSSProperties} from "react";
import {useEffect,useRef,useState} from "react";
import {AttachmentPreview,BundleArtwork} from "./BundleArtwork";
import {MAX_ATTACH_BYTES,MAX_FILES,retryWaitSeconds,remainingRetrySeconds,fileMeta,validateAttachments,studioProduct,type Attachment,type Kind} from "./artworkModel";
import {ProStudio,type BundleStudioDraft,type BundleStudioProps} from "../studio/pro/ProStudio";
import {COLLECTIONS,ITEMS,MAX_BUNDLE_LINES,MAX_BUNDLE_UNITS,addItems,buildBundle,lineLabel,type ItemId,type BundleLine} from "./catalog";
import {productImage} from "./collectionVisuals";
import {artworkForStudio,canPreviewArtwork,markStalePreviews,PREVIEWABLE_MIMES} from "./collectionFlow";
import styles from "./Collections.module.css";
import {BusinessBrand} from "../../businesses/BusinessBrand";

function ProductPhoto({item,files=[],className}:{item:ItemId;files?:Attachment[];className?:string}){
 const saved=files.find(f=>f.item===item&&f.kind==="front"),src=productImage(item);
 return <div className={className??styles.productPhoto}>
  {saved?<AttachmentPreview attachment={saved}/>:src?<img src={src} alt={ITEMS[item]+" example"} loading="lazy"/>:<span className={styles.noPhoto}>Your reference</span>}
 </div>;
}

export function CollectionsStorefront(){
 const [id,setId]=useState("schools"),[lines,setLines]=useState<BundleLine[]>([]),[contact,setContact]=useState({name:"",email:"",phone:"",notes:"",budget:"",deadline:""}),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[sent,setSent]=useState(false);
 const [files,setFiles]=useState<Attachment[]>([]),[studio,setStudio]=useState<BundleStudioProps|null>(null);
 const drafts=useRef<Partial<Record<ItemId,BundleStudioDraft>>>({});
 const pending=useRef<Partial<Record<ItemId,File[]>>>({});
 const [attachmentError,setAttachmentError]=useState(""),[activity,setActivity]=useState("");
 const [expanded,setExpanded]=useState<ItemId|null>(null),[stale,setStale]=useState<ItemId[]>([]);
 const [search,setSearch]=useState(""),[filter,setFilter]=useState<"all"|"studio"|"consultation">("all");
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
 const visible=selected.items.filter(item=>ITEMS[item].toLowerCase().includes(search.trim().toLowerCase())&&(filter==="all"||(filter==="studio"&&!!studioProduct(item))||(filter==="consultation"&&!studioProduct(item))));
 const disabled=busy||sent;
 function choose(value:string){
   if(disabled)return;
   if(value!==id&&(lines.length||files.length)&&!window.confirm("Start a new collection basket? Your current items and attachments will be cleared."))return;
   if(value!==id){setId(value);clearBasket();setMessage("");setSearch("");setFilter("all");}
   builder.current?.scrollIntoView({behavior:"smooth",block:"start"});
 }
 function add(ids:readonly ItemId[]){
   if(disabled)return;
   const next=addItems(lines,ids);setLines(next);
   setActivity(next.length>lines.length?(next.length-lines.length)+" product"+(next.length-lines.length===1?"":"s")+" added to your enquiry.": "Already in your enquiry.");
   if(next.length===MAX_BUNDLE_LINES)setActivity("Maximum 24 products per enquiry. Edit your basket before adding more.");
 }
 function ensureLine(item:ItemId):BundleLine|undefined{
   if(disabled)return;
   const existing=lines.find(l=>l.item===item);if(existing){setExpanded(item);return existing;}
   const next=addItems(lines,[item]),line=next.find(l=>l.item===item);
   if(!line){setActivity("Your basket is full. Remove an item before adding another.");return;}
   setLines(next);setExpanded(item);setActivity(ITEMS[item]+" added to your enquiry.");return line;
 }
 function clearBasket(){setLines([]);setFiles([]);drafts.current={};pending.current={};setExpanded(null);setStale([]);setAttachmentError("");setActivity("");}
 function patch(item:ItemId,value:Partial<BundleLine>){setLines(old=>old.map(l=>l.item===item?{...l,...value}:l));}
 function clearStale(item:ItemId){delete pending.current[item];setStale(old=>old.filter(i=>i!==item));}
 function removeItem(item:ItemId){setLines(old=>old.filter(l=>l.item!==item));setFiles(old=>old.filter(f=>f.item!==item));delete drafts.current[item];clearStale(item);if(expanded===item)setExpanded(null);}
 function withinLimit(next:Attachment[]){if(next.length>MAX_FILES||next.reduce((n,f)=>n+f.size,0)>MAX_ATTACH_BYTES)throw Error("Maximum 12 attachments and 3.6 MB combined. Remove or reduce files before adding more.");}
 function appendFiles(item:string,kind:Kind,newFiles:File[]){
   const next=[...files,...newFiles.map(file=>({...fileMeta(item,kind,file),file}))];withinLimit(next);return next;
 }
 function attach(item:string,kind:Kind,newFiles:File[]){
   if(disabled)return;
   try{
    const next=appendFiles(item,kind,newFiles);setFiles(next);setAttachmentError("");
    if(kind==="artwork"){setStale(old=>markStalePreviews(old,lines,item));const line=lines.find(l=>l.item===item);
     if(line&&studioProduct(line.item)&&newFiles.some(f=>canPreviewArtwork(f.type))){openStudio(line,next,newFiles);return;}
    }
    setActivity(kind==="artwork"?"Artwork attached. PDF files are reviewed by TLA rather than rendered in the studio.":"Reference attached to your enquiry.");
   }catch(e){setAttachmentError(e instanceof Error?e.message:"Attachment failed.");}
 }
 function removeFile(item:string,kind:Kind,index:number){
   const target=files.filter(f=>f.item===item&&f.kind===kind)[index];const next=files.filter(f=>f!==target);setFiles(next);
   if(kind==="artwork")setStale(old=>markStalePreviews(old,lines,item));
   if(item==="shared"&&!next.some(f=>f.item==="shared"))setLines(old=>old.map(l=>({...l,useShared:false})));
   setAttachmentError("");
 }
 function discardDesign(item:ItemId){delete drafts.current[item];setFiles(old=>old.filter(f=>f.item!==item||(f.kind!=="front"&&f.kind!=="back")));patch(item,{studioColor:undefined,studioSleeveColor:undefined});clearStale(item);}
 function openStudio(line:BundleLine,sourceFiles=files,newArtwork:readonly File[]=[]){
   const productId=studioProduct(line.item);if(!productId||disabled)return;
   setExpanded(line.item);
   const draft=drafts.current[line.item];
   if(draft&&newArtwork.length)pending.current[line.item]=[...new Set([...(pending.current[line.item]??[]),...newArtwork.filter(f=>canPreviewArtwork(f.type))])];
   const remembered=(pending.current[line.item]??[]).filter(file=>sourceFiles.some(f=>f.file===file&&f.kind==="artwork"&&(f.item===line.item||(line.useShared&&f.item==="shared"))));
   const artwork=artworkForStudio(sourceFiles,line,!!draft,remembered);
   const close=()=>{setStudio(null);requestAnimationFrame(()=>{const el=document.getElementById("item-"+line.item);el?.scrollIntoView({block:"center"});el?.querySelector<HTMLButtonElement>("button")?.focus({preventScroll:true});});};
   setStudio({productId,artwork,draft,onCancel:close,onSave:(photos,nextDraft)=>{
     const previews=(["front","back"] as const).map(kind=>{
       const bytes=Uint8Array.from(atob(photos[kind].split(",")[1]),c=>c.charCodeAt(0));
       const file=new File([bytes],line.item+"-"+kind+".jpg",{type:"image/jpeg"});
       return {...fileMeta(line.item,kind,file),file};
     });
     const next=[...sourceFiles.filter(f=>f.item!==line.item||(f.kind!=="front"&&f.kind!=="back")),...previews];withinLimit(next);
     setFiles(next);drafts.current[line.item]=nextDraft;patch(line.item,{studioColor:nextDraft.design.color,studioSleeveColor:line.item==="varsity"?(nextDraft.design.sleeveColor??"#FFFFFF"):undefined});clearStale(line.item);setAttachmentError("");setActivity(lineLabel(line)+" design saved to your package.");close();
   }});
   requestAnimationFrame(()=>window.scrollTo({top:0}));
 }
 function addToEnquiry(item:ItemId){const line=ensureLine(item);if(line)requestAnimationFrame(()=>document.getElementById("item-"+item)?.scrollIntoView({block:"center",behavior:"smooth"}));}
 function customize(item:ItemId){const line=ensureLine(item);if(line)openStudio(line);}
 function uploadAndPreview(item:ItemId,newFiles:File[]){
   if(disabled||!newFiles.length||!studioProduct(item))return;
   try{
    if(newFiles.some(f=>!canPreviewArtwork(f.type)))throw Error("Choose PNG, JPEG or WebP for a live preview. Attach PDFs in your enquiry basket.");
    const next=appendFiles(item,"artwork",newFiles);
    const line=ensureLine(item);if(!line)return;
    setFiles(next);setAttachmentError("");setStale(old=>markStalePreviews(old,lines,item));openStudio(line,next,newFiles);
   }catch(e){const error=e instanceof Error?e.message:"Unable to attach artwork.";setAttachmentError(error);setActivity(error);}
 }
 function useSharedArtwork(line:BundleLine,checked:boolean){
   patch(line.item,{useShared:checked});if(line.studioColor)setStale(old=>[...new Set([...old,line.item])]);
 }
 async function submit(e:React.FormEvent){
   e.preventDefault();if(lock.current||sent||retryUntil>Date.now())return;
   if(stale.length){setMessage("Update the affected designs, keep the previous preview explicitly, or remove their saved previews first.");return;}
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
 return <><main className={styles.shell} style={{"--gold":"#ffcb05"} as CSSProperties} hidden={!!studio}>
   <header className={styles.mast}><BusinessBrand/><div><a href="/shop">Shop</a><a className={styles.studioLink} href="/branding/studio/pro">Design studio ↗</a></div></header>
   <section className={styles.hero}><div className={styles.heroText}><p className={styles.eyebrow}>HOMETIME · BRANDING &amp; MERCHANDISE</p><h1>Make your brand<br/><em style={{color:"#ffcb05"}}>unmistakable.</em></h1><p>From school uniforms and corporate kits to celebrations and creator merchandise. Build a collection that speaks for you.</p><div className={styles.actions}><a href="#collections" className={styles.primary}>Explore collections</a><a href="/branding/studio/pro" className={styles.secondary}>Customize a garment</a></div></div><div className={styles.heroArt}><img src="/garments-v2/heritage-tshirt/front.png" alt="Blank premium cotton T-shirt in the TLA Heritage studio"/></div></section>
   <section id="collections" className={styles.section}><div className={styles.sectionHeading}><div><h2>Shop by collection</h2></div><p>Choose a package or build your own.</p></div>
   <div className={styles.grid}>{COLLECTIONS.map(c=><button key={c.id} disabled={disabled} aria-pressed={c.id===id} onClick={()=>choose(c.id)} className={styles.card}><div className={styles.picture} style={{backgroundPosition:(c.image%4)*100/3+"% "+Math.floor(c.image/4)*100+"%"}} role="img" aria-label={c.title+" merchandise inspiration"}/><div className={styles.cardBody}><h3>{c.title}</h3><p>{c.description}</p><span>Explore collection <span aria-hidden="true">↗</span></span></div></button>)}</div>
   </section>
   <section className={styles.builder} ref={builder} id="bundle-builder">
    <div className={styles.sectionHeading}><div><h2>{selected.title}</h2><p className={styles.lead}>{selected.description}</p></div><label className={styles.switch}>Collection<select value={id} disabled={disabled} onChange={e=>choose(e.target.value)}>{COLLECTIONS.map(c=><option value={c.id} key={c.id}>{c.title}</option>)}</select></label></div>
    <div className={styles.quickbar}><div><strong>{selected.items.length} products</strong><span>{selected.items.filter(i=>!!studioProduct(i)).length} live studio templates</span></div><a href="#enquiry-basket" className={styles.primary}>View enquiry · {lines.length}</a></div>
    {activity&&<p className={styles.activity} role="status" aria-live="polite">{activity}</p>}
    <div className={styles.layout}><div className={styles.catalogue}>
      <h3>Recommended packages</h3>
      <div className={styles.packages}>{selected.packages.map(p=><article className={styles.package} key={p.name}><div className={styles.packagePhotos}>{p.items.slice(0,3).map(i=><ProductPhoto key={i} item={i}/>)}</div><div className={styles.packageBody}><strong>{p.name}</strong><span>{p.items.map(i=>ITEMS[i]).join(" · ")}</span><button type="button" className={styles.secondary} disabled={disabled} onClick={()=>add(p.items)}>+ Add package</button></div></article>)}</div>
      <div className={styles.galleryHeading}><div><h3>Explore products</h3><p>Choose a product, upload your logo and preview it live where a studio template is available.</p></div><label className={styles.search}><span>Find a product</span><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products…"/></label></div>
      <div className={styles.filters} aria-label="Product filters">{([{id:"all",label:"All products"},{id:"studio",label:"Live studio"},{id:"consultation",label:"Design consultation"}] as const).map(f=><button key={f.id} type="button" aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}>{f.label}</button>)}</div>
      {!visible.length?<p className={styles.empty}>No products match your search.</p>:<div className={styles.items}>{visible.map(item=>{const live=!!studioProduct(item),line=lines.find(l=>l.item===item),saved=!!line?.studioColor;return <article key={item} className={styles.itemCard}>
        <div className={styles.imageWrap}><ProductPhoto item={item} files={files}/><span className={styles.itemTag}>{saved?(stale.includes(item)?"Previous preview":"Your design"):live?"Live studio":"Example product"}</span></div>
        <div className={styles.itemBody}><strong>{ITEMS[item]}</strong><span className={styles.itemMeta}>{saved?"Preview saved":live?"Front & back customization":"Send artwork or a product reference"}</span>
        {live?<><button type="button" className={styles.primary} disabled={disabled} onClick={()=>customize(item)}>{saved?"Edit design":"Customize"}</button><label className={styles.uploadAction}>Upload artwork &amp; preview<input type="file" accept={PREVIEWABLE_MIMES.join(",")} aria-label={"Upload artwork and preview "+ITEMS[item]} multiple disabled={disabled} onChange={e=>{const chosen=Array.from(e.target.files??[]);e.target.value="";if(chosen.length)uploadAndPreview(item,chosen);}}/></label><button type="button" className={styles.addSmall} disabled={disabled||!!line} onClick={()=>addToEnquiry(item)}>{line?"✓ In enquiry":"+ Add without design"}</button></>:<button type="button" className={styles.secondary} disabled={disabled||!!line} onClick={()=>addToEnquiry(item)}>{line?"✓ In enquiry":"+ Add to enquiry"}</button>}</div>
      </article>;})}</div>}
      <p className={styles.hint}>Product photography is illustrative. Availability, materials and final artwork are confirmed by TLA.</p>
      <div className={styles.custom}><h3>Can't find your product?</h3><p>Send a photo of the item you need, with your preferred materials and branding.</p><button type="button" className={styles.secondary} disabled={disabled||lines.some(l=>l.item==="custom")} onClick={()=>addToEnquiry("custom")}>+ Add a custom product</button></div>
    </div>
    <aside className={styles.basket} id="enquiry-basket"><div className={styles.basketTitle}><h3>Your enquiry</h3><span>{lines.length} products · {total} units</span></div>
    {activity&&<p className={styles.activity}>{activity}</p>}
    <details className={styles.shared}><summary>Shared logo or artwork <span>{files.filter(f=>f.item==="shared").length} files</span></summary><p>Upload your logo once, then select which products should use it.</p><BundleArtwork item="shared" kind="artwork" label="School crest, logo or artwork" files={files} disabled={disabled} onAdd={attach} onRemove={removeFile}/></details>
    {lines.length===0?<div className={styles.empty}>Add a package or choose a product to begin.</div>:<div className={styles.basketList}>{lines.map(line=>{const live=!!studioProduct(line.item),open=expanded===line.item;return <div className={styles.line} id={"item-"+line.item} key={line.item}>
      <button type="button" className={styles.lineToggle} aria-expanded={open} onClick={()=>setExpanded(open?null:line.item)}><ProductPhoto item={line.item} files={files} className={styles.basketPhoto}/><span><strong>{lineLabel(line)}</strong><small>{line.quantity} units · {line.studioColor?(stale.includes(line.item)?"Preview needs review":"Design saved"):live?"Ready to customize":"Design consultation"}</small></span><b aria-hidden="true">{open?"−":"+"}</b></button>
      {open&&<div className={styles.lineDetails}>
      {live&&<div className={styles.studioActions}>{line.studioColor?<><div className={styles.savedPreviews}>{files.filter(f=>f.item===line.item&&(f.kind==="front"||f.kind==="back")).map(f=><figure key={f.kind}><AttachmentPreview attachment={f}/><figcaption>{f.kind==="front"?"Front":"Back"}</figcaption></figure>)}</div><span>Fabric {line.studioColor}{line.studioSleeveColor?" · Sleeves "+line.studioSleeveColor:""}</span></>:<div className={styles.readyPreview}><ProductPhoto item={line.item}/><div><strong>See your logo on this product</strong><p>Choose colours and position your artwork before saving both views.</p></div></div>}
      <button className={styles.primary} type="button" disabled={disabled} onClick={()=>openStudio(line)}>{line.studioColor?"Edit saved design":"Open live studio"}</button>
      {line.studioColor&&<button type="button" disabled={disabled} onClick={()=>discardDesign(line.item)}>Remove saved previews</button>}
      {stale.includes(line.item)&&<div className={styles.previewWarning}>Artwork has changed since this preview was saved. <button type="button" disabled={disabled} onClick={()=>clearStale(line.item)}>Keep previous preview</button></div>}</div>}
      {line.item==="custom"&&<label>Product name<input className={styles.fullInput} maxLength={100} placeholder="e.g. checked school uniform" value={line.customName??""} disabled={disabled} onChange={e=>patch(line.item,{customName:e.target.value})}/></label>}
      <label>Quantity<input type="number" min={1} max={10000} value={line.quantity} disabled={disabled} onChange={e=>patch(line.item,{quantity:Number(e.target.value)})}/></label>
      <label>Colour, sizes, material or design requirements<textarea rows={2} maxLength={240} value={line.spec} placeholder="e.g. navy blue, logo embroidered" disabled={disabled} onChange={e=>patch(line.item,{spec:e.target.value})}/></label>
      <BundleArtwork item={line.item} kind="artwork" label={live?"Upload logo or artwork — opens live studio for images":"Item-specific logo or artwork"} files={files} disabled={disabled} onAdd={attach} onRemove={removeFile}/>
      <BundleArtwork item={line.item} kind="reference" label="Product reference (photos or PDF)" files={files} disabled={disabled} onAdd={attach} onRemove={removeFile}/>
      <label className={styles.tick}><input type="checkbox" disabled={disabled||!files.some(f=>f.item==="shared")} checked={!!line.useShared} onChange={e=>useSharedArtwork(line,e.target.checked)}/> Use shared brand artwork</label>
      {live&&line.useShared&&files.some(f=>f.item==="shared"&&canPreviewArtwork(f.type))&&<button className={styles.secondary} type="button" disabled={disabled} onClick={()=>openStudio(line,files,files.filter(f=>f.item==="shared"&&canPreviewArtwork(f.type)).map(f=>f.file))}>Preview shared artwork</button>}
      <label className={styles.tick}><input type="checkbox" disabled={disabled} checked={!!line.designHelp} onChange={e=>patch(line.item,{designHelp:e.target.checked})}/> I need TLA design assistance</label>
      {!live&&<p className={styles.hint}>TLA will review your reference and artwork; live editing is not available for this item yet.</p>}
      <button className={styles.removeItem} type="button" disabled={disabled} onClick={()=>removeItem(line.item)}>Remove product</button></div>}
    </div>;})}</div>}
    <p className={styles.uploadCount}>{files.length}/{MAX_FILES} files · {(files.reduce((n,f)=>n+f.size,0)/1_000_000).toFixed(2)}/3.6 MB used.</p>
    {attachmentError&&<p className={styles.notice} role="alert">{attachmentError}</p>}
    <form onSubmit={submit} className={styles.form}><h3>Request a custom quotation</h3><p>TLA confirms pricing and availability. No payment is collected here.</p>
    <label>Name / organisation<input required maxLength={100} value={contact.name} disabled={disabled} onChange={e=>setContact({...contact,name:e.target.value})}/></label><label>Email<input type="email" required maxLength={200} value={contact.email} disabled={disabled} onChange={e=>setContact({...contact,email:e.target.value})}/></label><label>Phone<input type="tel" required maxLength={25} value={contact.phone} disabled={disabled} onChange={e=>setContact({...contact,phone:e.target.value})}/></label><label>Budget in KES (optional)<input maxLength={60} value={contact.budget} disabled={disabled} placeholder="e.g. 50,000–70,000" onChange={e=>setContact({...contact,budget:e.target.value})}/></label><label>Requested deadline (optional)<input type="date" value={contact.deadline} disabled={disabled} onChange={e=>setContact({...contact,deadline:e.target.value})}/></label><label>Delivery location or other instructions<textarea rows={3} maxLength={750} value={contact.notes} disabled={disabled} onChange={e=>setContact({...contact,notes:e.target.value})}/></label>
    {stale.length>0&&<p className={styles.notice}>Review the {stale.length} changed design preview{stale.length===1?"":"s"} before submitting.</p>}
    <button className={styles.primary} type="submit" disabled={disabled||retryRemaining>0||!lines.length||total>MAX_BUNDLE_UNITS||stale.length>0}>{busy?"Sending…":sent?"Enquiry sent":retryRemaining?"Try again in "+retryLabel:"Send collection enquiry"}</button>{sent&&<button type="button" className={styles.secondary} onClick={()=>{setSent(false);clearBasket();setMessage("");}}>Start another enquiry</button>}{message&&<p role="status" aria-live="polite" className={styles.notice}>{message}</p>}</form></aside></div>
   </section>
 </main>{studio&&<ProStudio bundle={studio}/>}</>;
}
