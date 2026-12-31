export type Side = "front" | "back";
export type Placement = "center" | "left" | "right" | "full" | "upper";
export type LayerTransform = {x:number;y:number;scale:number;rotation:number;opacity:number};
export type TextStyle = {text:string;font:"sans-serif"|"serif"|"monospace";ink:string;bold:boolean};
export type ImageLayer = LayerTransform & {id:string;kind:"image";label:string;image:HTMLCanvasElement};
export type TextLayer = LayerTransform & {id:string;kind:"text";label:string;style:TextStyle};
export type Layer = ImageLayer|TextLayer;
export type Design = {color:string;sleeveColor?:string;front:Layer[];back:Layer[]};
export type History<T> = {past:T[];present:T;future:T[]};
export const MAX_LAYERS=8;
export const HISTORY_LIMIT=24;
export const blankDesign=():Design=>({color:"#FFFFFF",front:[],back:[]});
export const clamp01=(n:number)=>Math.max(0,Math.min(1,n));
export function placement(which:Placement):LayerTransform {
  // x/y are relative to the verified print zone. Left chest means wearer left, viewer right.
  const p:Record<Placement,[number,number,number]>={center:[.5,.30,55],left:[.76,.17,25],right:[.24,.17,25],full:[.5,.5,100],upper:[.5,.15,45]};
  const [x,y,scale]=p[which];
  return {x,y,scale,rotation:0,opacity:100};
}
export function positionInArea(x:number,y:number,area:{x:number;y:number;width:number;height:number}){
  return {x:area.x+clamp01(x)*area.width,y:area.y+clamp01(y)*area.height};
}
export function initialHistory<T>(value:T):History<T>{return {past:[],present:value,future:[]};}
export function commit<T>(history:History<T>,next:T):History<T>{
  if(Object.is(history.present,next)) return history;
  return {past:[...history.past,history.present].slice(-HISTORY_LIMIT),present:next,future:[]};
}
export function replacePresent<T>(history:History<T>,next:T):History<T>{return {...history,present:next,future:[]};}
export function undo<T>(history:History<T>):History<T>{
  if(!history.past.length)return history;
  return {past:history.past.slice(0,-1),present:history.past[history.past.length-1],future:[history.present,...history.future]};
}
export function redo<T>(history:History<T>):History<T>{
  if(!history.future.length)return history;
  return {past:[...history.past,history.present].slice(-HISTORY_LIMIT),present:history.future[0],future:history.future.slice(1)};
}
export function updateLayer(design:Design,side:Side,id:string,edit:(layer:Layer)=>Layer):Design{
  if(!design[side].some(l=>l.id===id))return design;
  return {...design,[side]:design[side].map(l=>l.id===id?edit(l):l)};
}
export function moveLayer(design:Design,side:Side,id:string,delta:-1|1):Design{
  const layers=[...design[side]],i=layers.findIndex(l=>l.id===id),j=i+delta;
  if(i<0||j<0||j>=layers.length)return design;
  [layers[i],layers[j]]=[layers[j],layers[i]];
  return {...design,[side]:layers};
}
export function addLayer(design:Design,side:Side,layer:Layer):Design{
  if(design[side].length>=MAX_LAYERS)return design;
  return {...design,[side]:[...design[side],layer]};
}
export function removeLayer(design:Design,side:Side,id:string):Design{
  if(!design[side].some(l=>l.id===id))return design;
  return {...design,[side]:design[side].filter(l=>l.id!==id)};
}
