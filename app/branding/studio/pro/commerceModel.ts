// Integer minor units prevent floating-point money drift. No commercial rates are assumed.
export const METHODS=["To be confirmed","DTF transfer","Screen printing","Embroidery","Heat transfer"] as const;
export type Method=typeof METHODS[number];
export type OrderDraft={quantities:Record<string,number>;frontMethod:Method;backMethod:Method;garmentRate:string;frontRate:string;backRate:string;setupRate:string};
export const blankOrder=():OrderDraft=>({quantities:{},frontMethod:"To be confirmed",backMethod:"To be confirmed",garmentRate:"",frontRate:"",backRate:"",setupRate:""});
export const MAX_QUANTITY=10000;
export function moneyMinor(value:string):number|null {
  if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(value))return null;
  const [whole,fraction=""]=value.split(".");
  return Number(whole)*100+Number(fraction.padEnd(2,"0"));
}
export function isMethod(value:unknown):value is Method{return typeof value==="string"&&(METHODS as readonly string[]).includes(value);}
export function validateQuantity(value:unknown):value is number{return typeof value==="number"&&Number.isInteger(value)&&value>=0&&value<=MAX_QUANTITY;}
export function orderSummary(order:OrderDraft,sizes:readonly string[],front:boolean,back:boolean){
  if(Object.keys(order.quantities).some(s=>!sizes.includes(s))||Object.values(order.quantities).some(q=>!validateQuantity(q)))throw Error("Invalid size quantities.");
  const rows=sizes.map(size=>({size,quantity:order.quantities[size]??0})).filter(r=>r.quantity>0);
  const quantity=rows.reduce((sum,r)=>sum+r.quantity,0);
  const garment=moneyMinor(order.garmentRate),frontRate=front?moneyMinor(order.frontRate):0,backRate=back?moneyMinor(order.backRate):0,setup=moneyMinor(order.setupRate);
  const validQuantity=quantity>0&&quantity<=MAX_QUANTITY;
  const methodsConfirmed=(!front||order.frontMethod!=="To be confirmed")&&(!back||order.backMethod!=="To be confirmed");
  const estimate=validQuantity&&methodsConfirmed&&garment!==null&&frontRate!==null&&backRate!==null&&setup!==null
    ?{garment:quantity*garment,front:quantity*frontRate,back:quantity*backRate,setup,total:quantity*(garment+frontRate+backRate)+setup}
    :null;
  return {rows,quantity,validQuantity,estimate};
}
export function formatKES(minor:number):string{return "KES "+(minor/100).toLocaleString("en-KE",{minimumFractionDigits:2,maximumFractionDigits:2});}
export function escapeHTML(value:string):string{return value.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));}
