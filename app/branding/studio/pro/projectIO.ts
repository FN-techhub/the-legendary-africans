import type {Design,Layer} from "./designState";
import {MAX_PROJECT_BYTES,pngDimensions,validateProject,type SavedLayer,type StudioProject} from "./projectFormat";
import {PRODUCTS} from "./collection";
const catalog=PRODUCTS.map(p=>({id:p.id,sizes:p.scenes.heritage.sizes}));
export function snapshotProject(meta:Omit<StudioProject,"format"|"version"|"design">,design:Design):StudioProject{
  const layer=(l:Layer):SavedLayer=>{
    if(l.kind==="text")return {...l,style:{...l.style}};
    const {image,...rest}=l;
    return {...rest,png:image.toDataURL("image/png")};
  };
  return validateProject({format:"TLA-Heritage",version:1,...meta,design:{color:design.color,...(design.sleeveColor?{sleeveColor:design.sleeveColor}:{}),front:design.front.map(layer),back:design.back.map(layer)}},catalog);
}
export function projectJSON(project:StudioProject):string{
  const data=JSON.stringify(project);
  if(new Blob([data]).size>MAX_PROJECT_BYTES)throw Error("Project exceeds 48 MB. Remove or simplify some artwork.");
  return data;
}
export async function parseProject(data:string){
  if(new Blob([data]).size>MAX_PROJECT_BYTES)throw Error("Project exceeds 48 MB.");
  const project=validateProject(JSON.parse(data),catalog);
  const decode=async(l:SavedLayer):Promise<Layer>=>{
    if(l.kind==="text")return {...l,style:{...l.style}};
    // Check PNG IHDR dimensions before browser decoding, preventing oversized images.
    const {w,h}=pngDimensions(l.png);
    const image=new Image();
    await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(Error("Unable to decode saved artwork."));image.src=l.png;});
    if(image.naturalWidth!==w||image.naturalHeight!==h)throw Error("Artwork dimensions mismatch.");
    const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext("2d");if(!ctx)throw Error("Canvas unavailable.");ctx.drawImage(image,0,0);
    const {png:_,...rest}=l;void _;
    return {...rest,image:canvas};
  };
  const front=await Promise.all(project.design.front.map(decode)),back=await Promise.all(project.design.back.map(decode));
  return {project,design:{color:project.design.color,...(project.design.sleeveColor?{sleeveColor:project.design.sleeveColor}:{}),front,back}};
}
export function saveBlob(blob:Blob,name:string){
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function database():Promise<IDBDatabase>{
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open("tla-heritage-projects",1);
    request.onupgradeneeded=()=>{request.result.createObjectStore("drafts");};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error??Error("Local storage unavailable."));
    request.onblocked=()=>reject(Error("Local storage is blocked by another tab."));
  });
}
export async function saveLocal(data:string){
  const db=await database();
  try{await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction("drafts","readwrite");tx.objectStore("drafts").put(data,"latest");
    tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error??Error("Local save failed."));tx.onabort=()=>reject(tx.error??Error("Local save aborted."));
  });}finally{db.close();}
}
export async function readLocal():Promise<string>{
  const db=await database();
  try{return await new Promise<string>((resolve,reject)=>{
    const tx=db.transaction("drafts","readonly"),request=tx.objectStore("drafts").get("latest");
    request.onsuccess=()=>typeof request.result==="string"?resolve(request.result):reject(Error("No saved local design found."));
    request.onerror=()=>reject(request.error??Error("Could not read saved design."));
  });}finally{db.close();}
}
