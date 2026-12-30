// New generated mockups share one canvas coordinate system per view.
export type CollectionSide = "front" | "back";
export type CollectionScene = "heritage" | "flat";
export type CollectionArea = {x:number;y:number;width:number;height:number};
export type CollectionTemplate = {
  id:string; name:string; width:number; height:number; sizes:readonly string[];
  views:Record<CollectionSide,{image:string;mask:string;area:CollectionArea}>;
};
export type CollectionProduct = {
  id:string; label:string; group:string; presets:"chest"|"area";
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
