"use client";

import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from "react";

import { TEMPLATES, type Side, type Scene } from "./garmentTemplates";
import { defaultTransform, centerInArea, validHex, remapPosition } from "./renderMath";
import { prepareGarment, renderGarment, loadImage, type Artwork, type PreparedGarment } from "./renderer";
import styles from "./Studio.module.css";

const SWATCHES = ["#FFFFFF","#171717","#78716C","#172554","#2563EB","#166534","#D4AF37","#DC2626","#F472B6","#7C2D12"];
const BACKGROUNDS = [{label:"Heritage - Lifestyle",value:"heritage"},{label:"Studio - Flat lay",value:"#e9e5df"},{label:"Dark",value:"#252528"},{label:"White",value:"#ffffff"},{label:"Transparent",value:"transparent"}];
const initialArtwork=(side:Side,scene:Scene):Artwork=>({...defaultTransform(TEMPLATES[scene].views[side].area),image:null});
const SIZES=TEMPLATES.heritage.sizes;

export function PremiumStudio() {
  const [side,setSide]=useState<Side>("front");
  const [color,setColor]=useState("#FFFFFF");
  const [hex,setHex]=useState("#FFFFFF");
  const [size,setSize]=useState<string>("L");
  const [background,setBackground]=useState("heritage");
  const [art,setArt]=useState<Record<Side,Artwork>>(()=>({front:initialArtwork("front","heritage"),back:initialArtwork("back","heritage")}));
  const [assets,setAssets]=useState<Record<Scene,Record<Side,PreparedGarment>>|null>(null);
  const [assetError,setAssetError]=useState("");
  const [error,setError]=useState("");
  const [uploading,setUploading]=useState<Record<Side,boolean>>({front:false,back:false});
  const [showGuide,setShowGuide]=useState(true);
  const [zoom,setZoom]=useState(100);
  const [exporting,setExporting]=useState(false);
  const canvas=useRef<HTMLCanvasElement>(null);
  const stage=useRef<HTMLDivElement>(null);
  const drag=useRef<{pointer:number;side:Side;dx:number;dy:number}|null>(null);
  const uploadVersion=useRef({front:0,back:0});
  const mounted=useRef(false);
  const scene:Scene=background==="heritage"?"heritage":"flat";
  const sceneRef=useRef<Scene>("heritage");
  const template=TEMPLATES[scene];
  const view=template.views[side];
  const active=art[side];

  useEffect(()=>{
    mounted.current=true;
    let ignore=false;
    const prepare=(kind:Scene)=>Promise.all((["front","back"] as const).map(s=>prepareGarment(TEMPLATES[kind].views[s].image,TEMPLATES[kind].views[s].mask,kind==="heritage")));
    Promise.all([prepare("heritage"),prepare("flat")])
      .then(([[hf,hb],[ff,fb]])=>{if(!ignore)setAssets({heritage:{front:hf,back:hb},flat:{front:ff,back:fb}});})
      .catch(()=>{if(!ignore)setAssetError("Garment assets failed to load. Check that all eight PNG files are installed, then reload.");});
    return ()=>{ignore=true;mounted.current=false;uploadVersion.current.front++;uploadVersion.current.back++;};
  },[]);

  useEffect(()=>{
    if(!canvas.current||!assets)return;
    try{renderGarment(canvas.current,assets[scene][side],{color,background,artwork:active,area:view.area});}
    catch{setAssetError("The preview could not be rendered. Please reload.");}
  },[assets,scene,side,color,background,active,view]);

  function chooseBackground(value:string){
    const next:Scene=value==="heritage"?"heritage":"flat";
    const previous=sceneRef.current;
    if(next!==previous){
      drag.current=null;
      setArt(p=>({
        front:{...p.front,...remapPosition(p.front,TEMPLATES[previous].views.front.area,TEMPLATES[next].views.front.area)},
        back:{...p.back,...remapPosition(p.back,TEMPLATES[previous].views.back.area,TEMPLATES[next].views.back.area)},
      }));
      sceneRef.current=next;
    }
    setBackground(value);
  }
  function chooseColor(value:string){
    setColor(value.toUpperCase());setHex(value.toUpperCase());
  }
  function update(value:Partial<Artwork>,target:Side=side){
    setArt(previous=>({...previous,[target]:{...previous[target],...value}}));
  }

  async function upload(event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0];
    event.target.value="";
    if(!file)return;
    const target=side;
    const token=++uploadVersion.current[target];
    setUploading(p=>({...p,[target]:false}));
    setError("");
    if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>10*1024*1024){
      setError("Choose a PNG, JPEG or WebP image up to 10 MB.");return;
    }
    setUploading(p=>({...p,[target]:true}));
    const url=URL.createObjectURL(file);
    try{
      const image=await loadImage(url);
      if(image.naturalWidth*image.naturalHeight>20_000_000)throw new Error("Artwork exceeds 20 megapixels.");
      if(mounted.current&&uploadVersion.current[target]===token)
        setArt(p=>({...p,[target]:{...initialArtwork(target,sceneRef.current),image}}));
    }catch(e){
      if(mounted.current&&uploadVersion.current[target]===token)
        setError(e instanceof Error?e.message:"Artwork upload failed.");
    }finally{
      URL.revokeObjectURL(url);
      if(mounted.current&&uploadVersion.current[target]===token)setUploading(p=>({...p,[target]:false}));
    }
  }

  function removeArtwork(){
    uploadVersion.current[side]++;
    setUploading(p=>({...p,[side]:false}));
    update(initialArtwork(side,scene));
  }
  function stagePoint(e:PointerEvent<HTMLCanvasElement>){
    const rect=e.currentTarget.getBoundingClientRect();
    return {x:(e.clientX-rect.left)/rect.width*100,y:(e.clientY-rect.top)/rect.height*100};
  }
  function startDrag(e:PointerEvent<HTMLCanvasElement>){
    if(!active.image||e.button!==0||drag.current)return;
    const point=stagePoint(e);
    if(point.x<view.area.x||point.x>view.area.x+view.area.width||point.y<view.area.y||point.y>view.area.y+view.area.height)return;
    drag.current={pointer:e.pointerId,side,dx:active.x-point.x,dy:active.y-point.y};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function moveDrag(e:PointerEvent<HTMLCanvasElement>){
    const d=drag.current;
    if(!d||d.pointer!==e.pointerId||d.side!==side)return;
    const p=stagePoint(e);
    update(centerInArea({x:p.x+d.dx,y:p.y+d.dy},view.area));
  }
  function stopDrag(e:PointerEvent<HTMLCanvasElement>){
    if(drag.current?.pointer===e.pointerId)drag.current=null;
  }

  async function exportMockup(){
    if(!assets||!canvas.current||exporting||assetError)return;
    setExporting(true);setError("");
    try{
      // Render to a separate canvas from the exact same state and function.
      const output=document.createElement("canvas");
      renderGarment(output,assets[scene][side],{color,background,artwork:active,area:view.area});
      const blob=await new Promise<Blob>((resolve,reject)=>output.toBlob(b=>b?resolve(b):reject(new Error("PNG export failed.")),"image/png"));
      const url=URL.createObjectURL(blob);
      const link=document.createElement("a");
      link.href=url;link.download=`TLA-${template.id}-${side}-${size}-${color.slice(1)}.png`;
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
    }catch(e){setError(e instanceof Error?e.message:"Export failed.");}
    finally{setExporting(false);}
  }
  const fields=[{key:"scale",label:"Artwork size",min:5,max:100,unit:"%"},{key:"rotation",label:"Rotation",min:-180,max:180,unit:"Ã‚Â°"},{key:"opacity",label:"Ink opacity",min:0,max:100,unit:"%"},{key:"x",label:"Horizontal position",min:view.area.x,max:view.area.x+view.area.width,unit:"%"},{key:"y",label:"Vertical position",min:view.area.y,max:view.area.y+view.area.height,unit:"%"}] as const;

  return <main className={styles.shell}>
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>THE LEGENDARY AFRICANS</p><h1>Branding Studio</h1><p className={styles.subtitle}>Oversized essentials - custom print preview</p></div>
      <div className={styles.actions}><a href="/branding">Existing studio</a><button type="button" className={styles.primary} onClick={exportMockup} disabled={!assets||!!assetError||exporting||uploading[side]}>{exporting?"ExportingÃ¢â‚¬Â¦":"Download PNG"}</button></div>
    </header>
    <div className={styles.workspace}>
      <aside className={styles.panel} aria-label="Garment controls">
        <h2>Garment</h2><p className={styles.productName}>{template.name}</p>
        <label htmlFor="tla-size">Size</label>
        <select id="tla-size" value={size} onChange={e=>setSize(e.target.value)}>{SIZES.map(s=><option key={s}>{s}</option>)}</select>
        <p className={styles.hint}>Size is an order preference; the photographic template does not change fit.</p>
        <label htmlFor="tla-color">Fabric colour</label>
        <div className={styles.colorRow}><input type="color" aria-label="Fabric colour picker" value={color} onChange={e=>chooseColor(e.target.value)}/><input id="tla-color" value={hex} maxLength={7} aria-invalid={!validHex(hex)} onChange={e=>{setHex(e.target.value);if(validHex(e.target.value))setColor(e.target.value.toUpperCase());}} onBlur={()=>setHex(color)} /></div>
        {!validHex(hex)&&<p className={styles.hint}>Use # followed by six hexadecimal digits.</p>}
        <div className={styles.swatches}>{SWATCHES.map(c=><button key={c} type="button" aria-label={`Fabric colour ${c}`} aria-pressed={color===c} style={{background:c}} onClick={()=>chooseColor(c)}/>)}</div>
        <label htmlFor="tla-background">Background</label><select id="tla-background" value={background} onChange={e=>chooseBackground(e.target.value)}>{BACKGROUNDS.map(b=><option key={b.value} value={b.value}>{b.label}</option>)}</select>
        <p className={styles.hint}>{scene==="heritage"?"White preserves the original ivory fabric. Heritage decor remains unchanged.":"Flat-lay backgrounds can be changed or transparent."} Colours are visual approximations.</p>
      </aside>
      <section className={styles.preview} aria-label="Live mockup">
        <div className={styles.toolbar}><div className={styles.tabs}>{(["front","back"] as const).map(s=><button key={s} type="button" aria-pressed={side===s} onClick={()=>{drag.current=null;setSide(s);}}>{s==="front"?"Front":"Back"}{art[s].image?" Ã¢â‚¬Â¢":""}</button>)}</div><label className={styles.checkbox}><input type="checkbox" checked={showGuide} onChange={e=>setShowGuide(e.target.checked)}/> Print guide</label></div>
        <div className={styles.zoomBar}>
    <button type="button" onClick={()=>setZoom(z=>Math.max(100,z-25))} disabled={zoom===100} aria-label="Zoom out">-</button>
    <span>{zoom}%</span>
    <button type="button" onClick={()=>setZoom(z=>Math.min(200,z+25))} disabled={zoom===200} aria-label="Zoom in">+</button>
    <button type="button" onClick={()=>setZoom(100)}>Fit to screen</button>
  </div>
  <div className={styles.viewport}>
  <div ref={stage} className={styles.stage} style={{
    aspectRatio: template.width + " / " + template.height,
    width: "min(" + zoom + "%, " + (zoom * (scene==="heritage"?0.54:0.72)) + "vh, " + (zoom * (scene==="heritage"?5.85:7.8)) + "px)"
  }}>
          <canvas ref={canvas} width={template.width} height={template.height} aria-label={`${side} T-shirt mockup`} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag}/>
          {showGuide&&assets&&!assetError&&<div className={styles.guide} style={{left:`${view.area.x}%`,top:`${view.area.y}%`,width:`${view.area.width}%`,height:`${view.area.height}%`}}/>}
          {!assets&&!assetError&&<div className={styles.status}>Preparing garmentÃ¢â‚¬Â¦</div>}
          {assetError&&<div role="alert" className={styles.status}>{assetError}</div>}
        </div>
        </div>
        <p className={styles.hint}>Drag artwork inside the guide, or use the position sliders. The guide is never exported.</p>
      </section>
      <aside className={styles.panel} aria-label="Artwork controls">
        <h2>{side==="front"?"Front":"Back"} artwork</h2>
        <label htmlFor="tla-upload">Upload design</label><input id="tla-upload" type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading[side]} onChange={upload}/>
        <p className={styles.hint}>PNG with transparency recommended - 10 MB max</p>
        {uploading[side]&&<p role="status">Decoding artworkÃ¢â‚¬Â¦</p>}
        {active.image?<><div className={styles.sliders}>{fields.map(f=><div key={f.key}><label htmlFor={`tla-${f.key}`}>{f.label}<span>{Math.round(active[f.key])}{f.unit}</span></label><input id={`tla-${f.key}`} type="range" min={f.min} max={f.max} step={1} value={active[f.key]} onChange={e=>update({[f.key]:Number(e.target.value)})}/></div>)}</div><button type="button" onClick={()=>update(defaultTransform(view.area))}>Reset placement</button><button type="button" onClick={removeArtwork}>Remove artwork</button></>:<div className={styles.empty}>Upload a design for this side. Front and back are edited separately.</div>}
        {error&&<p role="alert" className={styles.error}>{error}</p>}
        <p className={styles.hint}>Artwork outside the printable region is clipped. Preview uses fabric lighting, not a physical embroidery or displacement simulation.</p>
      </aside>
    </div>
  </main>;
}


