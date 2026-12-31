// Currency values are integer Kenyan cents. Rate cards start empty.
export const PRODUCTS_V6=["Oversized cotton T-shirt","Pullover hoodie","Zip hoodie","Polo shirt","Crewneck sweatshirt","Classic cap","Canvas tote bag","College / varsity jacket","Embroidered school sweater","School blazer","School shirt","School PE kit","School trousers","Pleated school skirt","School tie"] as const;
export const PRINT_METHODS=["DTF transfer","Screen printing","Embroidery","Heat transfer"] as const;
export type RateCard={product:string;garment:number;dtf:number;screen:number;embroidery:number;heat:number;setup:number;bulk_min:number;discount_bps:number};
export const MAX_RATE=100_000_000;
export function cents(input:string):number {
  if(!/^\d{1,7}(\.\d{1,2})?$/.test(input))throw Error("Enter a valid KES amount.");
  const [w,f=""]=input.split(".");const value=Number(w)*100+Number(f.padEnd(2,"0"));
  if(value>MAX_RATE)throw Error("Rate exceeds KES 1,000,000.");
  return value;
}
export function calculatePrice(r:RateCard,q:number,front:string,back:string){
  if(!PRODUCTS_V6.some(p=>p===r.product)||!Number.isInteger(q)||q<1||q>10000)throw Error("Invalid item or quantity.");
  for(const k of ["garment","dtf","screen","embroidery","heat","setup"] as const)if(!Number.isInteger(r[k])||r[k]<0||r[k]>MAX_RATE)throw Error("Invalid rate.");
  if(!Number.isInteger(r.bulk_min)||r.bulk_min<1||r.bulk_min>10000||!Number.isInteger(r.discount_bps)||r.discount_bps<0||r.discount_bps>10000)throw Error("Invalid bulk rule.");
  const method=(m:string)=>{switch(m){case "Unbranded":return 0;case "DTF transfer":return r.dtf;case "Screen printing":return r.screen;case "Embroidery":return r.embroidery;case "Heat transfer":return r.heat;default:throw Error("Confirm printing methods first.");}};
  const garment=q*r.garment,front_total=q*method(front),back_total=q*method(back),setup=front==="Unbranded"&&back==="Unbranded"?0:r.setup;
  const subtotal=garment+front_total+back_total,discount=q>=r.bulk_min?Number((BigInt(subtotal)*BigInt(r.discount_bps)+BigInt(5000))/BigInt(10000)):0;
  return {garment,front_total,back_total,setup,discount,total:subtotal-discount+setup};
}
export const MAX_REQUEST_BYTES=3_500_000;
export const MAX_PROJECT_UPLOAD_BYTES=2_500_000;
export const MAX_PREVIEW_BYTES=250_000;
export function previewBytes(url:unknown):Uint8Array {
  if(typeof url!=="string"||url.length>Math.ceil(MAX_PREVIEW_BYTES/3)*4+30||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(url))throw Error("Invalid mockup.");
  const b=Uint8Array.from(atob(url.slice(23)),s=>s.charCodeAt(0));
  if(b.length<4||b.length>MAX_PREVIEW_BYTES||b[0]!==255||b[1]!==216||b[b.length-2]!==255||b[b.length-1]!==217)throw Error("Invalid mockup JPEG.");
  // Read SOF dimensions before any preview is given to a browser.
  let i=2;
  while(i+8<b.length){
    if(b[i++]!==255)break;
    while(b[i]===255)i++;
    const marker=b[i++];if(marker===218||marker===217)break;
    const len=b[i]*256+b[i+1];if(len<2||i+len>b.length)break;
    if([192,193,194].includes(marker)){
      const h=b[i+3]*256+b[i+4],w=b[i+5]*256+b[i+6];
      if(w!==400||h<1||h>1000)throw Error("Unexpected preview dimensions.");
      return b;
    }
    i+=len;
  }
  throw Error("Invalid JPEG header.");
}
