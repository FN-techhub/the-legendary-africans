"use client";

import type {CSSProperties} from "react";
import {useEffect,useRef,useState,type ChangeEvent,type PointerEvent} from "react";
import type {Scene} from "../garmentTemplates";
import {DEFAULT_PRODUCT,PRODUCTS,defaultSize,findProduct} from "./collection";
import {prepareGarment,type PreparedGarment} from "../renderer";
import {validHex} from "../renderMath";
import {addLayer,blankDesign,clamp01,commit,initialHistory,MAX_LAYERS,moveLayer,placement,redo,removeLayer,replacePresent,undo,updateLayer,type Design,type Layer,type LayerTransform,type Placement,type Side,type TextLayer} from "./designState";
import {decodeArtwork,downloadCanvas,renderPro} from "./proRenderer";
import styles from "./ProStudio.module.css";
import {BusinessBrand} from "../../../businesses/BusinessBrand";
import commerce from "./Commerce.module.css";
import {CommercePanel} from "./CommercePanel";
import {blankOrder,type OrderDraft} from "./commerceModel";
import {MAX_PROJECT_BYTES} from "./projectFormat";
import {parseProject,projectJSON,readLocal,saveBlob,saveLocal,snapshotProject} from "./projectIO";

const SIDES=["front","back"] as const;
const COLORS=["#FFFFFF","#171717","#78716C","#172554","#2563EB","#166534","#D4AF37","#DC2626","#F472B6","#7C2D12"];
const ENVIRONMENTS=[["heritage","Heritage lifestyle"],["#e9e5df","Neutral flat lay"],["#252528","Dark flat lay"],["#ffffff","White flat lay"],["transparent","Transparent flat lay"]];
const PRESETS:{id:Placement;label:string}[]=[{id:"center",label:"Centre chest"},{id:"left",label:"Left chest"},{id:"right",label:"Right chest"},{id:"upper",label:"Upper centre"},{id:"full",label:"Full print"}];
type Assets=Record<Scene,Record<Side,PreparedGarment>>;
type RenderCache={canvas:HTMLCanvasElement;asset:PreparedGarment;layers:Layer[];color:string;sleeveColor?:string;background:string};

export type BundleStudioDraft={design:Design;background:string;size:string};
export type BundleStudioProps={productId:string;artwork:File[];draft?:BundleStudioDraft;onSave:(photos:{front:string;back:string},draft:BundleStudioDraft)=>void;onCancel:()=>void};
export function ProStudio({bundle}:{bundle?:BundleStudioProps}={}){
  const [history,setHistory]=useState(()=>initialHistory(bundle?.draft?.design??blankDesign()));
  const design=history.present;
  const [side,setSide]=useState<Side>("front");
  const [background,setBackground]=useState(bundle?.draft?.background??"heritage");
  const scene:Scene=background==="heritage"?"heritage":"flat";
  const [productId,setProductId]=useState(bundle?.productId??DEFAULT_PRODUCT.id);
  const product=findProduct(productId);
  const sleeveColor=product.dualColor?(design.sleeveColor??"#FFFFFF"):undefined;
  const template=product.scenes[scene],view=template.views[side];
  const [size,setSize]=useState(bundle?.draft?.size??(bundle?defaultSize(findProduct(bundle.productId)):"L"));
  const [selected,setSelected]=useState<Record<Side,string>>({front:"",back:""});
  const layers=design[side];
  const active=layers.find(l=>l.id===selected[side])??layers[layers.length-1];
  const [hex,setHex]=useState<string|null>(null);
  const [zoom,setZoom]=useState(100);
  const [guide,setGuide]=useState(false);
  const [loaded,setLoaded]=useState<{id:string;assets:Assets}|null>(null);
  const assets=loaded?.id===productId?loaded.assets:null;
  const [assetError,setAssetError]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState<Record<Side,boolean>>({front:false,back:false});
  const [exporting,setExporting]=useState(false);
  const [textDraft,setTextDraft]=useState("");
  const [projectName,setProjectName]=useState("Untitled design");
  const [order,setOrder]=useState<OrderDraft>(blankOrder);
  const [projectBusy,setProjectBusy]=useState(false);
  const [projectMessage,setProjectMessage]=useState("");
  const projectInput=useRef<HTMLInputElement>(null);
  const stage=useRef<HTMLCanvasElement>(null),frontThumb=useRef<HTMLCanvasElement>(null),backThumb=useRef<HTMLCanvasElement>(null);
  const cache=useRef<Partial<Record<Side,RenderCache>>>({});
  const drag=useRef<{pointer:number;side:Side;id:string;dx:number;dy:number;changed:boolean}|null>(null);
  const sequence=useRef(0),mounted=useRef(false);
  const [bundleLoading,setBundleLoading]=useState(Boolean(bundle?.artwork.length));
  useEffect(()=>{
    if(!bundle||!bundle.artwork.length)return;
    let cancelled=false;
    async function seed(){
      const initial=bundle?.draft?.design??blankDesign(),files=bundle?.artwork??[];
      const remaining=Math.max(0,MAX_LAYERS-initial.front.length);
      try{
        const results=await Promise.allSettled(files.slice(0,remaining).map(async(file,i)=>({id:"bundle-new-"+(globalThis.crypto?.randomUUID?.()??Date.now()+"-"+i),kind:"image" as const,label:file.name.slice(0,80),image:await decodeArtwork(file),...placement("center")})));
        if(cancelled)return;
        const images=results.flatMap(r=>r.status==="fulfilled"?[r.value]:[]);
        if(images.length){const next={...initial,front:[...initial.front,...images]};setHistory(bundle?.draft?commit(initialHistory(initial),next):initialHistory(next));}
        if(files.length>remaining||images.length<Math.min(files.length,remaining))setError("Some attached images could not be placed (invalid image or front layer limit). Original files remain attached; remove a layer or add supported images manually.");
      }finally{if(!cancelled)setBundleLoading(false);}
    }
    void seed();return()=>{cancelled=true;};
  },[bundle]);

  useEffect(()=>{
    mounted.current=true;return ()=>{mounted.current=false;};
  },[]);

  useEffect(()=>{
    let cancelled=false;setAssetError("");setLoaded(null);cache.current={};
    async function init(){
      try{
        const load=(kind:Scene)=>Promise.all(SIDES.map(s=>prepareGarment(product.scenes[kind].views[s].image,product.scenes[kind].views[s].mask,kind==="heritage",product.scenes[kind].views[s].accentMask)));
        const [[hf,hb],[ff,fb]]=await Promise.all([load("heritage"),load("flat")]);
        if(!cancelled)setLoaded({id:product.id,assets:{heritage:{front:hf,back:hb},flat:{front:ff,back:fb}}});
      }catch{if(!cancelled)setAssetError("Garment files could not be loaded. Check the installed Heritage and flat-lay assets.");}
    }
    void init();
    return ()=>{cancelled=true;};
  },[product]);

  useEffect(()=>{
    if(!assets)return;
    const frame=requestAnimationFrame(()=>{
      try{
        for(const s of SIDES){
          const asset=assets[scene][s],list=design[s],old=cache.current[s];
          if(!old||old.asset!==asset||old.layers!==list||old.color!==design.color||old.sleeveColor!==sleeveColor||old.background!==background){
            const canvas=old?.canvas??document.createElement("canvas");
            renderPro(canvas,asset,{color:design.color,sleeveColor,background,area:template.views[s].area,layers:list});
            cache.current[s]={canvas,asset,layers:list,color:design.color,sleeveColor,background};
          }
          const rendered=cache.current[s]?.canvas,thumb=s==="front"?frontThumb.current:backThumb.current;
          if(rendered&&thumb){
            thumb.width=112;thumb.height=Math.round(112*rendered.height/rendered.width);
            const ctx=thumb.getContext("2d");ctx?.drawImage(rendered,0,0,thumb.width,thumb.height);
          }
        }
        const source=cache.current[side]?.canvas,output=stage.current;
        if(source&&output){output.width=source.width;output.height=source.height;output.getContext("2d")?.drawImage(source,0,0);}
        setAssetError("");
      }catch(e){setAssetError(e instanceof Error?e.message:"Render failed.");}
    });
    return ()=>cancelAnimationFrame(frame);
  },[assets,scene,template,design,side,background,sleeveColor]);

  function change(fn:(d:Design)=>Design,record=true){setHistory(h=>record?commit(h,fn(h.present)):replacePresent(h,fn(h.present)));}
  function chooseColor(value:string){if(validHex(value)){setHex(null);change(d=>d.color===value.toUpperCase()?d:{...d,color:value.toUpperCase()});}}
  function selectLayer(id:string,s:Side=side){setSelected(p=>({...p,[s]:id}));}
  function setView(s:Side){drag.current=null;setSide(s);}
  function chooseProduct(id:string){
    if(id===productId)return;
    const next=findProduct(id);drag.current=null;setAssetError("");setError("");setLoaded(null);setProductId(next.id);setSize(defaultSize(next));setZoom(100);setOrder(blankOrder());
  }
  function editTransform(patch:Partial<LayerTransform>){if(active)change(d=>updateLayer(d,side,active.id,l=>({...l,...patch})));}
  function editText(patch:Partial<TextLayer["style"]>){if(active?.kind==="text")change(d=>updateLayer(d,side,active.id,l=>l.kind==="text"?{...l,style:{...l.style,...patch}}:l));}
  function applyPreset(p:Placement){editTransform({...placement(p),opacity:active?.opacity??100});}
  function append(layer:Layer,target:Side){change(d=>addLayer(d,target,layer));selectLayer(layer.id,target);}
  function makeID(){return "layer-"+(globalThis.crypto?.randomUUID?.()??Date.now()+"-"+(++sequence.current));}
  function addText(){
    if(layers.length>=MAX_LAYERS||busy[side])return;
    const text=textDraft.trim().slice(0,120);if(!text){setError("Enter text before adding a text layer.");return;}
    append({id:makeID(),kind:"text",label:"Text",style:{text,font:"sans-serif",ink:"#202020",bold:true},...placement("center")},side);
    setTextDraft("");setError("");
  }
  async function upload(e:ChangeEvent<HTMLInputElement>){
    const file=e.target.files?.[0];e.target.value="";
    const target=side;if(!file||busy[target]||design[target].length>=MAX_LAYERS)return;
    setBusy(p=>({...p,[target]:true}));setError("");
    try{
      const image=await decodeArtwork(file);
      if(mounted.current)append({id:makeID(),kind:"image",label:file.name.slice(0,80),image,...placement("center")},target);
    }catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Upload failed.");}
    finally{if(mounted.current)setBusy(p=>({...p,[target]:false}));}
  }
  function point(e:PointerEvent<HTMLCanvasElement>){
    const bounds=e.currentTarget.getBoundingClientRect(),area=view.area;
    return {x:((e.clientX-bounds.left)/bounds.width*100-area.x)/area.width,y:((e.clientY-bounds.top)/bounds.height*100-area.y)/area.height};
  }
  function pointerDown(e:PointerEvent<HTMLCanvasElement>){
    if(!assets||assetError||!active||e.button!==0||drag.current)return;
    const p=point(e);if(p.x<0||p.x>1||p.y<0||p.y>1)return;
    drag.current={pointer:e.pointerId,side,id:active.id,dx:active.x-p.x,dy:active.y-p.y,changed:false};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointerMove(e:PointerEvent<HTMLCanvasElement>){
    const d=drag.current;if(!d||d.pointer!==e.pointerId||d.side!==side)return;
    const p=point(e),x=clamp01(p.x+d.dx),y=clamp01(p.y+d.dy);
    const first=!d.changed;d.changed=true;
    change(state=>updateLayer(state,d.side,d.id,l=>({...l,x,y})),first);
  }
  function pointerEnd(e:PointerEvent<HTMLCanvasElement>){if(drag.current?.pointer===e.pointerId)drag.current=null;}
  function doUndo(){drag.current=null;setHex(null);setHistory(undo);}
  function doRedo(){drag.current=null;setHex(null);setHistory(redo);}
  async function exportDesign(pair:boolean){
    if(!assets||exporting||assetError)return;setExporting(true);setError("");
    try{
      const render=(s:Side)=>{const c=document.createElement("canvas");renderPro(c,assets[scene][s],{color:design.color,sleeveColor,background,area:template.views[s].area,layers:design[s]});return c;};
      let output:HTMLCanvasElement;
      if(pair){
        const f=render("front"),b=render("back");output=document.createElement("canvas");output.width=f.width+b.width;output.height=Math.max(f.height,b.height);
        const ctx=output.getContext("2d");if(!ctx)throw Error("Canvas unavailable.");ctx.drawImage(f,0,0);ctx.drawImage(b,f.width,0);
      }else output=render(side);
      await downloadCanvas(output,"TLA-"+template.id+"-"+(pair?"front-back":side)+"-"+size+"-"+design.color.slice(1)+".png");
    }catch(e){setError(e instanceof Error?e.message:"Export failed.");}
    finally{setExporting(false);}
  }
  async function saveProject(local:boolean){
    if(projectBusy||busy.front||busy.back||exporting)return;
    setProjectBusy(true);setProjectMessage("");
    try{
      const name=projectName.trim()||"Untitled design";
      const snapshot=snapshotProject({name,productId,size,background,order},design);
      const data=projectJSON(snapshot);
      if(local){await saveLocal(data);setProjectMessage("Saved latest design to this browser. Download a project file for a portable backup.");}
      else{saveBlob(new Blob([data],{type:"application/json"}),"TLA-design.tla.json");setProjectMessage("Editable design downloaded.");}
    }catch(e){setProjectMessage(e instanceof Error?e.message:"Unable to save project.");}
    finally{setProjectBusy(false);}
  }
  async function openProject(file?:File){
    if(projectBusy||busy.front||busy.back||exporting)return;
    if(!window.confirm("Open a saved design? This replaces the current design and order draft. Save your changes first."))return;
    setProjectBusy(true);setProjectMessage("");
    try{
      if(file&&file.size>MAX_PROJECT_BYTES)throw Error("Project exceeds 48 MB.");
      const {project,design:restored}=await parseProject(file?await file.text():await readLocal());
      if(!mounted.current)return;
      drag.current=null;setHistory(initialHistory(restored));setSelected({front:"",back:""});setSide("front");setHex(null);setTextDraft("");setError("");setZoom(100);
      if(project.productId!==productId){setLoaded(null);setAssetError("");setProductId(project.productId);}
      setSize(project.size);setBackground(project.background);setProjectName(project.name);setOrder(project.order);
      setProjectMessage("Saved design opened. Front and back artwork and order draft restored.");
    }catch(e){setProjectMessage(e instanceof Error?e.message:"Unable to open project.");}
    finally{setProjectBusy(false);}
  }
  function quoteMockups(){
    if(!assets||assetError)throw Error("Wait until the mockup is ready.");
    const render=(s:Side)=>{
      const c=document.createElement("canvas");
      renderPro(c,assets[scene][s],{color:design.color,sleeveColor,background,area:template.views[s].area,layers:design[s]});
      const thumbnail=document.createElement("canvas");thumbnail.width=400;thumbnail.height=Math.round(c.height/c.width*400);
      const ctx=thumbnail.getContext("2d");if(!ctx)throw Error("Canvas unavailable.");
      ctx.fillStyle="#ffffff";ctx.fillRect(0,0,thumbnail.width,thumbnail.height);ctx.drawImage(c,0,0,thumbnail.width,thumbnail.height);
      return thumbnail.toDataURL("image/jpeg",.87);
    };
    return {front:render("front"),back:render("back")};
  }
  const projectBlocked=projectBusy||busy.front||busy.back||exporting||bundleLoading;
  const zoomWidth="min("+zoom+"%, "+(zoom*(scene==="heritage"?.54:.72))+"vh, "+(zoom*(scene==="heritage"?5.85:7.8))+"px)";
  const blocked=!assets||!!assetError||exporting||busy.front||busy.back||bundleLoading;
  const activeIndex=layers.findIndex(l=>l.id===active?.id);

  return <main className={styles.shell} style={{"--gold":"#ffcb05"} as CSSProperties}>
    <header className={styles.header} inert={projectBusy}>
      <div><BusinessBrand compact/><h1>Heritage Design Studio</h1></div>
      <div className={styles.actions}>
        {bundle?<><button type="button" onClick={bundle.onCancel}>Return without saving</button><button type="button" className={styles.primary} disabled={blocked||projectBusy} onClick={()=>{try{bundle.onSave(quoteMockups(),{design,background,size});}catch(e){setError(e instanceof Error?e.message:"Unable to save previews.");}}}>Save preview & return to package</button></>:<a href="/branding/studio">Classic editor</a>}
        <button type="button" onClick={doUndo} disabled={!history.past.length}>Undo</button>
        <button type="button" onClick={doRedo} disabled={!history.future.length}>Redo</button>
        <button type="button" disabled={blocked} onClick={()=>void exportDesign(false)}>Download {side}</button>
        <button className={styles.primary} type="button" disabled={blocked} onClick={()=>void exportDesign(true)}>{exporting?"Exporting...":"Download both"}</button>
      </div>
    </header>
    <div className={commerce.project} aria-label="Design files">
      <label>Design name<input value={projectName} maxLength={100} onChange={e=>setProjectName(e.target.value)} disabled={projectBusy}/></label>
      {!bundle&&<button type="button" disabled={projectBlocked} onClick={()=>void saveProject(true)}>Save on device</button>}
      {!bundle&&<button type="button" disabled={projectBlocked} onClick={()=>void openProject()}>Open last saved</button>}
      <button type="button" disabled={projectBlocked} onClick={()=>void saveProject(false)}>Download design file</button>
      {!bundle&&<button type="button" disabled={projectBlocked} onClick={()=>projectInput.current?.click()}>Open design file</button>}
      <input ref={projectInput} className={commerce.file} type="file" accept=".json,application/json" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void openProject(file);}}/>
      {bundle?<p>{bundleLoading?"Loading attached artwork…":"Save both previews to your collection enquiry. Download the editable design for a permanent local copy."}</p>:<a href="#tla-order">Prepare order</a>}
      <p>{projectBusy?"Working on design file...":"Local save stays in this browser. Download the editable file to transfer or back up your design."}</p>
      {projectMessage&&<p role="status">{projectMessage}</p>}
    </div>
    <div className={styles.workspace} inert={projectBusy||bundleLoading}>
      <aside className={styles.panel}>
        <h2>Garment</h2><label htmlFor="pro-product">Product</label>
        <select id="pro-product" value={productId} onChange={e=>chooseProduct(e.target.value)} disabled={exporting||!!bundle}>{["Tops","Hoodies","Accessories","School & college"].map(group=><optgroup key={group} label={group}>{PRODUCTS.filter(p=>p.group===group).map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</optgroup>)}</select>
        <p className={styles.hint}>Your front and back designs carry across products. Placement scales to each print area.</p>{product.note&&<p className={styles.hint}>{product.note}</p>}
        <label htmlFor="pro-size">Size</label><select id="pro-size" value={size} onChange={e=>setSize(e.target.value)}>{template.sizes.map(s=><option key={s}>{s}</option>)}</select>
        <label htmlFor="pro-hex">{product.dualColor?"Jacket body colour":"Fabric colour"}</label>
        <div className={styles.colorRow}><input type="color" aria-label="Garment colour" value={design.color} onChange={e=>chooseColor(e.target.value)}/><input id="pro-hex" value={hex??design.color} maxLength={7} onChange={e=>{setHex(e.target.value);if(validHex(e.target.value))chooseColor(e.target.value);}} onBlur={()=>setHex(null)}/></div>
        <div className={styles.swatches}>{COLORS.map(c=><button key={c} type="button" aria-label={"Fabric "+c} aria-pressed={design.color===c} style={{background:c}} onClick={()=>chooseColor(c)}/>)}</div>
        {product.dualColor&&<><label htmlFor="pro-sleeve">Sleeve colour</label><div className={styles.colorRow}><input id="pro-sleeve" type="color" value={sleeveColor} onChange={e=>change(d=>({...d,sleeveColor:e.target.value.toUpperCase()}))}/><span>{sleeveColor}</span></div><div className={styles.swatches}>{COLORS.map(c=><button key={c} type="button" aria-label={"Sleeves "+c} aria-pressed={sleeveColor===c} style={{background:c}} onClick={()=>change(d=>({...d,sleeveColor:c}))}/>)}</div></>}
        <label htmlFor="pro-scene">Environment</label><select id="pro-scene" value={background} onChange={e=>{drag.current=null;setBackground(e.target.value);setZoom(100);}}>{ENVIRONMENTS.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>
        <p className={styles.hint}>{product.dualColor?"White retains the original light body and sleeve tones in Heritage scenes. Artwork is placed on the body; sleeve artwork is not available yet.":"Select white to retain the original ivory fabric in Heritage scenes."} Size is a preference; physical fit is unchanged.</p>
        <h2>Views</h2>
        <div className={styles.thumbnails}>
          <button type="button" aria-pressed={side==="front"} onClick={()=>setView("front")}><canvas ref={frontThumb} aria-hidden="true" style={{visibility:assets?"visible":"hidden"}}/><span>Front</span></button>
          <button type="button" aria-pressed={side==="back"} onClick={()=>setView("back")}><canvas ref={backThumb} aria-hidden="true" style={{visibility:assets?"visible":"hidden"}}/><span>Back</span></button>
        </div>
      </aside>
      <section className={styles.preview} aria-label="Mockup preview">
        <div className={styles.toolbar}>
          <div className={styles.tabs}>{SIDES.map(s=><button key={s} type="button" aria-pressed={side===s} onClick={()=>setView(s)}>{s==="front"?"Front":"Back"}</button>)}</div>
          <div className={styles.zoom}>
            <button type="button" disabled={zoom===100} aria-label="Zoom out" onClick={()=>setZoom(z=>Math.max(100,z-25))}>-</button><span>{zoom}%</span>
            <button type="button" disabled={zoom===200} aria-label="Zoom in" onClick={()=>setZoom(z=>Math.min(200,z+25))}>+</button><button type="button" onClick={()=>setZoom(100)}>Fit</button>
          </div>
          <label className={styles.check}><input type="checkbox" checked={guide} onChange={e=>setGuide(e.target.checked)}/> Print guide</label>
        </div>
        <div className={styles.viewport}>
          <div className={styles.stage} style={{aspectRatio:template.width+" / "+template.height,width:zoomWidth}}>
            <canvas ref={stage} width={template.width} height={template.height} aria-label={side+" custom garment"} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd} onLostPointerCapture={pointerEnd}/>
            {guide&&assets&&<div className={styles.guide} style={{left:view.area.x+"%",top:view.area.y+"%",width:view.area.width+"%",height:view.area.height+"%"}}/>}
            {!assets&&!assetError&&<div className={styles.status}>Preparing garments...</div>}
            {assetError&&<div role="alert" className={styles.status}>{assetError}</div>}
          </div>
        </div>
        <p className={styles.hint}>Select a layer, then drag in the printable area. The print guide is not included in exports.</p>
        {error&&<p role="alert" className={styles.error}>{error}</p>}
      </section>
      <aside className={styles.panel}>
        <h2>{side==="front"?"Front":"Back"} design <small>{layers.length}/{MAX_LAYERS}</small></h2>
        <label htmlFor="pro-upload">Add artwork</label><input id="pro-upload" type="file" accept="image/png,image/jpeg,image/webp" disabled={busy[side]||layers.length>=MAX_LAYERS} onChange={upload}/>
        <p className={styles.hint}>PNG, JPEG, WebP. Max 10 MB.</p>
        <label htmlFor="pro-text">Add text</label><textarea id="pro-text" value={textDraft} maxLength={120} rows={2} placeholder="Type your design" onChange={e=>setTextDraft(e.target.value.split("\n").slice(0,4).join("\n"))}/>
        <button type="button" onClick={addText} disabled={layers.length>=MAX_LAYERS||busy[side]||!textDraft.trim()}>Add text layer</button>
        <h3>Layers</h3>
        {layers.length===0?<div className={styles.empty}>Add artwork or text to start.</div>:<div className={styles.layers}>{[...layers].reverse().map(l=><button key={l.id} type="button" aria-pressed={active?.id===l.id} onClick={()=>selectLayer(l.id)}><span>{l.kind==="text"?"T":"IMG"}</span><span>{l.kind==="text"?l.style.text:l.label}</span></button>)}</div>}
        {active&&<>
          <div className={styles.layerActions}><button type="button" disabled={activeIndex===layers.length-1} onClick={()=>change(d=>moveLayer(d,side,active.id,1))}>Raise</button><button type="button" disabled={activeIndex===0} onClick={()=>change(d=>moveLayer(d,side,active.id,-1))}>Lower</button><button type="button" onClick={()=>change(d=>removeLayer(d,side,active.id))}>Remove</button></div>
          {active.kind==="text"&&<>
            <label htmlFor="edit-text">Edit text</label><textarea id="edit-text" rows={2} maxLength={120} value={active.style.text} onChange={e=>editText({text:e.target.value.split("\n").slice(0,4).join("\n")})}/>
            <div className={styles.colorRow}><select aria-label="Text font" value={active.style.font} onChange={e=>editText({font:e.target.value as TextLayer["style"]["font"]})}><option value="sans-serif">Sans</option><option value="serif">Serif</option><option value="monospace">Mono</option></select><input type="color" aria-label="Text ink colour" value={active.style.ink} onChange={e=>editText({ink:e.target.value})}/></div>
            <label className={styles.check}><input type="checkbox" checked={active.style.bold} onChange={e=>editText({bold:e.target.checked})}/> Bold text</label>
          </>}
          <h3>Placement</h3>{product.dualColor&&<p>{side==="front"?"Front artwork is placed on the wearer’s left chest, clear of the button placket.":"Back artwork uses the torso print area."} Sleeve artwork is not supported yet.</p>}<div className={styles.presets}>{PRESETS.filter(p=>(side==="front"&&product.presets==="chest")||!(p.id==="left"||p.id==="right")).map(p=><button type="button" key={p.id} onClick={()=>applyPreset(p.id)}>{p.id==="center"?(product.presets==="area"?"Centre print":side==="back"?"Centre back":p.label):p.label}</button>)}</div>
          <div className={styles.sliders}>
            {([{key:"scale",label:"Size",min:5,max:100,unit:"%"},{key:"rotation",label:"Rotation",min:-180,max:180,unit:" deg"},{key:"opacity",label:"Opacity",min:0,max:100,unit:"%"},{key:"x",label:"Horizontal",min:0,max:100,unit:"%"},{key:"y",label:"Vertical",min:0,max:100,unit:"%"}] as const).map(f=>{
              const normalized=f.key==="x"||f.key==="y";const value=normalized?Math.round(active[f.key]*100):active[f.key];
              return <div key={f.key}><label htmlFor={"pro-"+f.key}>{f.label}<span>{value}{f.unit}</span></label><input id={"pro-"+f.key} type="range" min={f.min} max={f.max} value={value} onChange={e=>editTransform({[f.key]:Number(e.target.value)/(normalized?100:1)})}/></div>;
            })}
          </div>
          <button type="button" onClick={()=>editTransform(placement("center"))}>Reset placement</button>
        </>}
      </aside>
    </div>
    {!bundle&&<div inert={projectBusy}>
      <CommercePanel key={productId} product={product.label} sizes={template.sizes} color={design.color} sleeveColor={sleeveColor} name={projectName.trim()||"Untitled design"} front={design.front.some(l=>l.opacity>0&&(l.kind==="image"||l.style.text.trim().length>0))} back={design.back.some(l=>l.opacity>0&&(l.kind==="image"||l.style.text.trim().length>0))} order={order} setOrder={setOrder} disabled={blocked||projectBusy} mockups={quoteMockups} editableProject={()=>projectJSON(snapshotProject({name:projectName.trim()||"Untitled design",productId,size,background,order},design))}/>
    </div>}
  </main>;
}
