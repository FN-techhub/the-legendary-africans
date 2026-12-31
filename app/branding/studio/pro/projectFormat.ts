import type {LayerTransform,TextStyle} from "./designState";
import type {OrderDraft} from "./commerceModel";
export type SavedLayer=LayerTransform&{id:string;label:string}&({kind:"image";png:string}|{kind:"text";style:TextStyle});
export type StudioProject={format:"TLA-Heritage";version:1;name:string;productId:string;size:string;background:string;design:{color:string;sleeveColor?:string;front:SavedLayer[];back:SavedLayer[]};order:OrderDraft};
export const MAX_PROJECT_BYTES=48*1024*1024;
const ENVIRONMENTS=["heritage","#e9e5df","#252528","#ffffff","transparent"];
const METHODS=["To be confirmed","DTF transfer","Screen printing","Embroidery","Heat transfer"];
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const text=(v:unknown,max:number):v is string=>typeof v==="string"&&v.length<=max;
const hex=(v:unknown):v is string=>typeof v==="string"&&/^#[0-9a-fA-F]{6}$/.test(v);
const range=(v:unknown,min:number,max:number):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
const png=(v:unknown):v is string=>typeof v==="string"&&v.length<=16*1024*1024&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(v);
export function pngDimensions(data:string):{w:number;h:number}{
  if(!data.startsWith("data:image/png;base64,"))throw Error("Invalid PNG artwork.");
  const header=atob(data.slice(22,58));
  if(header.length<24||header.slice(0,8)!=="\x89PNG\r\n\x1a\n"||header.slice(12,16)!=="IHDR")throw Error("Invalid PNG artwork.");
  const n=(i:number)=>header.charCodeAt(i)*16777216+header.charCodeAt(i+1)*65536+header.charCodeAt(i+2)*256+header.charCodeAt(i+3);
  const w=n(16),h=n(20);
  if(w<1||h<1||w>1536||h>1536)throw Error("Saved artwork exceeds supported dimensions.");
  return {w,h};
}
export function validateProject(value:unknown,catalog:readonly {id:string; sizes:readonly string[]}[]):StudioProject{
  const invalid=()=>{throw Error("Invalid or unsupported TLA project file.");};
  if(!object(value)||value.format!=="TLA-Heritage"||value.version!==1||!text(value.name,100)||!value.name.trim()||!text(value.productId,50)||!text(value.size,20)||!text(value.background,32)||!ENVIRONMENTS.includes(value.background))return invalid();
  const product=catalog.find(p=>p.id===value.productId);
  if(!product||!product.sizes.includes(value.size))return invalid();
  if(!object(value.design)||!hex(value.design.color)||(value.design.sleeveColor!==undefined&&!hex(value.design.sleeveColor)))return invalid();
  const ids=new Set<string>();
  for(const side of ["front","back"] as const){
    const layers=value.design[side];
    if(!Array.isArray(layers)||layers.length>8)return invalid();
    for(const layer of layers){
      if(!object(layer)||!text(layer.id,100)||!layer.id||ids.has(layer.id)||!text(layer.label,80)||!range(layer.x,0,1)||!range(layer.y,0,1)||!range(layer.scale,5,100)||!range(layer.rotation,-180,180)||!range(layer.opacity,0,100))return invalid();
      ids.add(layer.id);
      if(layer.kind==="image"){if(!png(layer.png))return invalid();pngDimensions(layer.png);}
      else if(layer.kind==="text"){
        if(!object(layer.style)||!text(layer.style.text,120)||layer.style.text.split("\n").length>4||typeof layer.style.font!=="string"||!["sans-serif","serif","monospace"].includes(layer.style.font)||!hex(layer.style.ink)||typeof layer.style.bold!=="boolean")return invalid();
      }else return invalid();
    }
  }
  const order=value.order;
  if(!object(order)||!object(order.quantities)||typeof order.frontMethod!=="string"||typeof order.backMethod!=="string"||!METHODS.includes(order.frontMethod)||!METHODS.includes(order.backMethod))return invalid();
  for(const [size,q] of Object.entries(order.quantities))if(!product.sizes.includes(size)||!range(q,0,10000)||!Number.isInteger(q))return invalid();
  for(const key of ["garmentRate","frontRate","backRate","setupRate"])if(!text(order[key],12)||!(order[key]===""||/^\d{1,7}(?:\.\d{0,2})?$/.test(order[key] as string)))return invalid();
  return value as unknown as StudioProject;
}
