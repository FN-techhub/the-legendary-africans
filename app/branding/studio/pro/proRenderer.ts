import {artworkDimensions,parseHex,printChannel,scenePixelChannel,shadeChannel,type PrintArea} from "../renderMath";
import type {PreparedGarment} from "../renderer";
import {positionInArea,type Layer,type TextStyle} from "./designState";

function surface(w:number,h:number){
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  if(!ctx)throw new Error("Canvas 2D unavailable.");
  return {canvas,ctx};
}
export function textRaster(style:TextStyle):HTMLCanvasElement {
  const measure=surface(1,1).ctx;
  const font=(style.bold?"bold ":"")+"100px "+style.font;
  measure.font=font;
  const lines=style.text.replace(/\r/g,"").split("\n").slice(0,4);
  const width=Math.max(1,...lines.map(line=>measure.measureText(line).width));
  const {canvas,ctx}=surface(Math.ceil(width)+28,lines.length*124+24);
  ctx.font=font;ctx.fillStyle=style.ink;ctx.textAlign="center";ctx.textBaseline="middle";
  lines.forEach((line,i)=>ctx.fillText(line,canvas.width/2,74+i*124));
  return canvas;
}
export function composeArtwork(width:number,height:number,area:PrintArea,layers:readonly Layer[]){
  const {canvas,ctx}=surface(width,height);
  ctx.save();ctx.beginPath();ctx.rect(area.x*width/100,area.y*height/100,area.width*width/100,area.height*height/100);ctx.clip();
  for(const layer of layers){
    if(layer.opacity<=0)continue;
    const raster=layer.kind==="image"?layer.image:textRaster(layer.style);
    const size=artworkDimensions(raster.width,raster.height,layer.scale,area,width,height);
    const point=positionInArea(layer.x,layer.y,area);
    ctx.save();ctx.translate(point.x*width/100,point.y*height/100);
    ctx.rotate(layer.rotation*Math.PI/180);ctx.globalAlpha=layer.opacity/100;
    ctx.drawImage(raster,-size.width/2,-size.height/2,size.width,size.height);
    ctx.restore();
  }
  ctx.restore();
  return {canvas,ctx};
}
export function renderPro(canvas:HTMLCanvasElement,garment:PreparedGarment,options:{color:string;sleeveColor?:string;background:string;area:PrintArea;layers:readonly Layer[]}){
  const {width,height,mask,lighting,source}=garment;
  if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
  const final=canvas.getContext("2d");if(!final)throw new Error("Canvas unavailable.");
  const {canvas:fabric,ctx}=surface(width,height);
  const data=ctx.createImageData(width,height);
  const rgb=parseHex(options.color);
  const natural=options.color.toUpperCase()==="#FFFFFF";
  const accent=options.sleeveColor?parseHex(options.sleeveColor):rgb;
  const accentNatural=(options.sleeveColor??options.color).toUpperCase()==="#FFFFFF";
  if(source)data.data.set(source);
  const artwork=options.layers.length?composeArtwork(width,height,options.area,options.layers).ctx.getImageData(0,0,width,height).data:undefined;
  for(let p=0,i=0;p<mask.length;p++,i+=4){
    const coverage=mask[p];if(!coverage)continue;
    const light=lighting[p],alpha=artwork?artwork[i+3]/255:0;
    const sleeve=garment.accentMask&&options.sleeveColor?garment.accentMask[p]/coverage:0;
    for(let c=0;c<3;c++){
      const ink=artwork?.[i+c]??0;
      if(source){
        const body=scenePixelChannel(source[i+c],rgb[c],light,coverage/255,ink,alpha,natural);
        const other=sleeve?scenePixelChannel(source[i+c],accent[c],light,coverage/255,ink,alpha,accentNatural):body;
        data.data[i+c]=Math.round(body*(1-sleeve)+other*sleeve);
      }else{
        const base=shadeChannel(rgb[c],light)*(1-sleeve)+shadeChannel(accent[c],light)*sleeve;
        data.data[i+c]=alpha?printChannel(ink,base,alpha,light):base;
      }
    }
    data.data[i+3]=source?source[i+3]:coverage;
  }
  if(source){final.putImageData(data,0,0);return;}
  ctx.putImageData(data,0,0);
  final.clearRect(0,0,width,height);
  if(options.background!=="transparent"){final.fillStyle=options.background;final.fillRect(0,0,width,height);}
  final.drawImage(fabric,0,0);
}
export async function decodeArtwork(file:File):Promise<HTMLCanvasElement>{
  if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>10*1024*1024)
    throw new Error("Choose a PNG, JPEG or WebP image up to 10 MB.");
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();
    await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(new Error("Artwork could not be decoded."));image.src=url;});
    if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>20_000_000)throw new Error("Artwork must be at most 20 megapixels.");
    const factor=Math.min(1,1536/Math.max(image.naturalWidth,image.naturalHeight));
    const {canvas,ctx}=surface(Math.max(1,Math.round(image.naturalWidth*factor)),Math.max(1,Math.round(image.naturalHeight*factor)));
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return canvas;
  }finally{URL.revokeObjectURL(url);}
}
export function downloadCanvas(canvas:HTMLCanvasElement,filename:string):Promise<void>{
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>{
    if(!blob){reject(new Error("PNG export failed."));return;}
    const url=URL.createObjectURL(blob),link=document.createElement("a");
    link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);resolve();
  },"image/png"));
}
