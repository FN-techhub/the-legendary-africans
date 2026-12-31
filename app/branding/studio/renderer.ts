import { artworkDimensions, luminance, parseHex, printChannel, shadeChannel, scenePixelChannel, type Transform, type PrintArea } from "./renderMath";

export type PreparedGarment = { width: number; height: number; lighting: Float32Array; mask: Uint8ClampedArray; source?: Uint8ClampedArray; accentMask?: Uint8ClampedArray };
export type Artwork = Transform & { image: HTMLImageElement | null };
export type RenderOptions = { color: string; background: string | "transparent"; artwork: Artwork; area: PrintArea };

function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", {willReadFrequently:true});
  if (!ctx) throw new Error("Canvas 2D is unavailable.");
  return {canvas,ctx};
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve,reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Image could not be decoded."));
    image.src = src;
  });
}

export async function prepareGarment(imageURL: string, maskURL: string, preserveScene = false, accentURL?:string): Promise<PreparedGarment> {
  const [image,maskImage] = await Promise.all([loadImage(imageURL),loadImage(maskURL)]);
  const width = image.naturalWidth, height = image.naturalHeight;
  if (!width || !height || maskImage.naturalWidth !== width || maskImage.naturalHeight !== height) {
    throw new Error("Garment and mask dimensions must match.");
  }
  const {ctx} = surface(width,height);
  ctx.drawImage(image,0,0);
  const base = ctx.getImageData(0,0,width,height).data;
  ctx.clearRect(0,0,width,height);
  ctx.drawImage(maskImage,0,0);
  const maskPixels = ctx.getImageData(0,0,width,height).data;
  const mask = new Uint8ClampedArray(width*height);
  const lighting = new Float32Array(width*height);
  for(let p=0,i=0;p<mask.length;p++,i+=4) {
    mask[p]=Math.min(base[i+3],maskPixels[i]);
    lighting[p]=luminance(base[i],base[i+1],base[i+2]);
  }
  let accentMask:Uint8ClampedArray|undefined;
  if(accentURL){
    const accent=await loadImage(accentURL);
    if(accent.naturalWidth!==width||accent.naturalHeight!==height)throw Error("Sleeve mask dimensions must match.");
    ctx.clearRect(0,0,width,height);ctx.drawImage(accent,0,0);const pixels=ctx.getImageData(0,0,width,height).data;
    accentMask=new Uint8ClampedArray(width*height);
    for(let p=0,i=0;p<mask.length;p++,i+=4)accentMask[p]=Math.min(mask[p],pixels[i]);
  }
  return {width,height,lighting,mask,source:preserveScene ? base : undefined,accentMask};
}

// The same pixel pipeline is used for preview and the downloaded PNG.
export function renderGarment(canvas: HTMLCanvasElement, garment: PreparedGarment, opts: RenderOptions) {
  const {width,height,lighting,mask,source}=garment;
  if(canvas.width!==width) canvas.width=width;
  if(canvas.height!==height) canvas.height=height;
  const final=canvas.getContext("2d");
  if(!final) throw new Error("Canvas unavailable.");
  const {ctx,canvas:fabric}=surface(width,height);
  const result=ctx.createImageData(width,height);
  const rgb=parseHex(opts.color);
  if (source) result.data.set(source);
  const natural = opts.color.toUpperCase()==="#FFFFFF";
  let artworkPixels: Uint8ClampedArray | undefined;
  const a=opts.artwork;
  if(a.image) {
    const art=surface(width,height);
    const dimensions=artworkDimensions(a.image.naturalWidth,a.image.naturalHeight,a.scale,opts.area,width,height);
    art.ctx.save();
    art.ctx.beginPath();
    art.ctx.rect(opts.area.x*width/100,opts.area.y*height/100,opts.area.width*width/100,opts.area.height*height/100);
    art.ctx.clip();
    art.ctx.translate(a.x*width/100,a.y*height/100);
    art.ctx.rotate(a.rotation*Math.PI/180);
    art.ctx.globalAlpha=a.opacity/100;
    art.ctx.drawImage(a.image,-dimensions.width/2,-dimensions.height/2,dimensions.width,dimensions.height);
    art.ctx.restore();
    artworkPixels=art.ctx.getImageData(0,0,width,height).data;
  }
  for(let p=0,i=0;p<mask.length;p++,i+=4) {
    const coverage=mask[p];
    if(!coverage) continue;
    const light=lighting[p];
    const alpha=artworkPixels ? artworkPixels[i+3]/255 : 0;
    for(let c=0;c<3;c++) {
      if(source){
        result.data[i+c]=scenePixelChannel(source[i+c],rgb[c],light,coverage/255,artworkPixels?.[i+c] ?? 0,alpha,natural);
      }else{
        const base=shadeChannel(rgb[c],light);
        result.data[i+c]=artworkPixels && alpha>0 ? printChannel(artworkPixels[i+c],base,alpha,light) : base;
      }
    }
    result.data[i+3]=source ? source[i+3] : coverage;
  }
  if(source){final.putImageData(result,0,0);return;}
  ctx.putImageData(result,0,0);
  final.clearRect(0,0,width,height);
  if(opts.background!=="transparent") {
    final.fillStyle=opts.background;
    final.fillRect(0,0,width,height);
  }
  final.drawImage(fabric,0,0);
}
