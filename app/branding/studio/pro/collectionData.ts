// New generated mockups share one canvas coordinate system per view.
export type CollectionSide = "front" | "back";
export type CollectionScene = "heritage" | "flat";
export type CollectionArea = {x:number;y:number;width:number;height:number};
export type CollectionTemplate = {
  id:string; name:string; width:number; height:number; sizes:readonly string[];
  views:Record<CollectionSide,{image:string;mask:string;area:CollectionArea;accentMask?:string}>;
};
export type CollectionProduct = {
  id:string; label:string; group:string; presets:"chest"|"area"; dualColor?:boolean; note?:string;
  scenes:Record<CollectionScene,CollectionTemplate>;
};
const SIZES=["XS","S","M","L","XL","2XL","3XL"] as const;
const ONE_SIZE=["One Size"] as const;

function product(id:string,label:string,group:string,front:CollectionArea,back:CollectionArea,sizes:readonly string[]=SIZES,presets:CollectionProduct["presets"]="area"):CollectionProduct {
  const scene=(kind:CollectionScene):CollectionTemplate=>{
    const view=(side:CollectionSide,area:CollectionArea)=>({
      image:`/garments-v2/${id}/${side}${kind==="heritage"?".jpg":"-flat.png"}`,
      mask:`/garments-v2/${id}/${side}-mask.png`,area,
    });
    return {id,name:label,width:1086,height:1448,sizes,views:{front:view("front",front),back:view("back",back)}};
  };
  return {id,label,group,presets,scenes:{heritage:scene("heritage"),flat:scene("flat")}};
}

export const EXTRA_PRODUCTS:readonly CollectionProduct[]=[
  product("pullover-hoodie","Pullover hoodie","Hoodies",{x:34,y:42,width:32,height:6},{x:32,y:36,width:36,height:25}),
  product("zip-hoodie","Zip hoodie","Hoodies",{x:58,y:35,width:9,height:10},{x:32,y:38,width:36,height:25}),
  product("polo-shirt","Polo shirt","Tops",{x:33,y:40,width:34,height:26},{x:32,y:27,width:36,height:39}),
  product("crewneck","Crewneck sweatshirt","Tops",{x:32,y:27,width:36,height:37},{x:32,y:26,width:36,height:38},SIZES,"chest"),
  product("cap","Classic cap","Accessories",{x:34,y:30,width:32,height:12},{x:39,y:28,width:22,height:9},ONE_SIZE),
  product("tote-bag","Canvas tote bag","Accessories",{x:32,y:32,width:36,height:21},{x:32,y:32,width:36,height:21},ONE_SIZE),
];

// School apparel is an extension of the original six products, not a replacement.
function schoolProduct(id:string,label:string,front:CollectionArea,back:CollectionArea,dualColor=false):CollectionProduct {
 const scene=(kind:CollectionScene):CollectionTemplate=>{
  const view=(side:CollectionSide,area:CollectionArea)=>({image:`/garments-v2/${id}/${side}${kind==="heritage"?".jpg":"-flat.png"}`,mask:`/garments-v2/${id}/${side}-mask.png`,area,...(dualColor?{accentMask:`/garments-v2/${id}/${side}-sleeves.png`}:{})});
  return {id,name:label,width:1086,height:1448,sizes:SIZES,views:{front:view("front",front),back:view("back",back)}};
 };
 return {id,label,group:"School & college",presets:dualColor?"area":"chest",dualColor,scenes:{heritage:scene("heritage"),flat:scene("flat")}};
}
export const SCHOOL_PRODUCTS:readonly CollectionProduct[]=[
 schoolProduct("varsity-jacket","College / varsity jacket",{x:55,y:30,width:14,height:17},{x:34,y:30,width:32,height:36},true),
 schoolProduct("school-sweater","Embroidered school sweater",{x:35,y:38,width:30,height:31},{x:34,y:30,width:32,height:36}),
];

// Uniform items use verified garment-specific branding rectangles (percent of the canvas).
// Sizes are planning preferences; final school measurements are confirmed during consultation.
export const UNIFORM_PRODUCTS:readonly CollectionProduct[]=[
 {...product("school-blazer","School blazer","School & college",{x:59,y:40,width:9,height:8},{x:32,y:28,width:36,height:35}),note:"Front crest area is on the wearer's left chest below the welt pocket. Confirm actual fabric, buttons and school measurements with TLA."},
 {...product("school-shirt","School shirt","School & college",{x:57,y:38,width:10,height:8},{x:32,y:29,width:36,height:35}),note:"Front branding is on the chest pocket, away from the buttons. Confirm collar, sleeve length and school measurements with TLA."},
 {...product("school-pe-kit","School PE kit","School & college",{x:38,y:22,width:24,height:22},{x:38,y:22,width:24,height:22},SIZES,"chest"),note:"One unit is a matching shirt and shorts set. Both pieces share one colour; artwork is placed on the shirt only."},
 {...product("school-trousers","School trousers","School & college",{x:53,y:25,width:11,height:13},{x:53,y:25,width:11,height:13}),note:"Preview includes small upper-leg branding. Confirm waist, inseam and fabric with TLA."},
 {...product("school-skirt","Pleated school skirt","School & college",{x:63,y:65,width:12,height:9},{x:63,y:65,width:12,height:9}),note:"Preview includes a small lower-skirt logo. Confirm waist, length, pleat style and fabric with TLA."},
 {...product("school-tie","School tie","School & college",{x:44,y:57,width:12,height:18},{x:44,y:57,width:12,height:13},ONE_SIZE),note:"One-size preview with branding on the blade. Confirm actual length, width and branding feasibility with TLA; custom woven stripes require consultation."},
];
