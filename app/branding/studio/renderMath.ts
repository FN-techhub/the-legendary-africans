export type RGB = readonly [number, number, number];
export type Point = { x: number; y: number };
export type PrintArea = { x: number; y: number; width: number; height: number };
export type Transform = Point & { scale: number; rotation: number; opacity: number };

export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export const validHex = (s: string) => /^#[0-9a-f]{6}$/i.test(s);
export function parseHex(s: string): RGB {
  if (!validHex(s)) throw new Error("Enter a six-digit HEX colour.");
  return [parseInt(s.slice(1,3),16),parseInt(s.slice(3,5),16),parseInt(s.slice(5,7),16)];
}
export const luminance = (r: number,g: number,b: number) => .2126*r + .7152*g + .0722*b;

// White cotton reference; multiply shadows and gently lift highlights even on dark fabric.
export function shadeChannel(channel: number, light: number): number {
  const shade = clamp(light / 224, 0, 1);
  const highlight = clamp((light - 224) / 31, 0, 1) * .13;
  return Math.round(clamp(channel * shade + (255-channel)*highlight,0,255));
}
export function printChannel(ink: number, fabric: number, alpha: number, light: number): number {
  const a = clamp(alpha, 0, 1);
  return Math.round(fabric * (1-a) + shadeChannel(ink,light)*a);
}

export function centerInArea(p: Point, area: PrintArea): Point {
  return {x:clamp(p.x, area.x, area.x+area.width), y:clamp(p.y, area.y, area.y+area.height)};
}
// Scale is percentage of print-area width. Preserve artwork aspect ratio.
export function artworkDimensions(width: number, height: number, scale: number, area: PrintArea, canvasW:number, canvasH:number) {
  if (width <= 0 || height <= 0) throw new Error("Invalid artwork dimensions.");
  const maxW = area.width * canvasW / 100;
  const maxH = area.height * canvasH / 100;
  const fit = Math.min(maxW / width, maxH / height) * clamp(scale,5,100)/100;
  return {width: width * fit, height: height * fit};
}

export function defaultTransform(area: PrintArea): Transform {
  return {x:area.x+area.width/2,y:area.y+area.height/2,scale:60,rotation:0,opacity:100};
}

// A photographic scene is opaque: mask coverage controls modification, not output alpha.
export function sceneShadeChannel(channel: number, light: number): number {
  const shade = clamp(light / 255, 0, 1);
  const highlight = clamp((light - 170) / 85, 0, 1) * .13;
  return Math.round(clamp(channel * shade + (255-channel)*highlight, 0, 255));
}
export function scenePixelChannel(original: number, tint: number, light: number, coverage: number, ink: number, opacity: number, natural: boolean): number {
  const mask = clamp(coverage,0,1);
  if(mask === 0) return original;
  const fabric = natural ? original : sceneShadeChannel(tint,light);
  const a = clamp(opacity,0,1);
  const printed = fabric*(1-a) + sceneShadeChannel(ink,light)*a;
  return Math.round(original*(1-mask) + printed*mask);
}
export function remapPosition(point: Point, from: PrintArea, to: PrintArea): Point {
  const x=clamp((point.x-from.x)/from.width,0,1);
  const y=clamp((point.y-from.y)/from.height,0,1);
  return {x:to.x+x*to.width,y:to.y+y*to.height};
}
