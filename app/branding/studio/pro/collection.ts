import {TEMPLATES} from "../garmentTemplates";
import {EXTRA_PRODUCTS,SCHOOL_PRODUCTS,UNIFORM_PRODUCTS,type CollectionProduct} from "./collectionData";

export const PRODUCTS:readonly CollectionProduct[]=[
  {id:"tshirt",label:"Oversized cotton T-shirt",group:"Tops",presets:"chest",scenes:TEMPLATES},
  ...EXTRA_PRODUCTS,
  ...SCHOOL_PRODUCTS,
  ...UNIFORM_PRODUCTS,
];
export const DEFAULT_PRODUCT=PRODUCTS[0];
export function findProduct(id:string):CollectionProduct {
  return PRODUCTS.find(p=>p.id===id)??DEFAULT_PRODUCT;
}
export function defaultSize(product:CollectionProduct):string {
  return product.scenes.heritage.sizes.includes("L")?"L":product.scenes.heritage.sizes[0];
}
