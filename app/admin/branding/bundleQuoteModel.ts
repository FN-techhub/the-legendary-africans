// All money is integer Kenyan cents. Every amount must be explicitly entered or confirmed by an administrator.
export const MAX_BUNDLE_RATE=100_000_000;
export type QuoteSource={item:string;quantity:number;spec:string;studioColor?:string;studioSleeveColor?:string;useShared?:boolean;designHelp?:boolean;customName?:string};
export type PriceLine={item:string;label:string;method:string;unit:number;branding:number;setup:number;discount:number};
export type QuoteTerms={packageDiscount:number;delivery:number;tax:number;leadDays:number;validDays:number;notes:string};
export type LockedLine=PriceLine&{source:QuoteSource;merchandise:number;brandingTotal:number;total:number};
export type BundleTotals={merchandise:number;branding:number;setup:number;lineDiscount:number;packageDiscount:number;delivery:number;tax:number;total:number};
import type {BusinessIdentity} from "../../businesses/identity";
export type IssuedBundle={issuer_snapshot?:BusinessIdentity|null;quote_id:number;issued_at:string;collection:string;customer:{name:string;email:string;phone:string};lines:LockedLine[];terms:QuoteTerms;totals:BundleTotals;total:number};
export const BUNDLE_METHODS=["Unbranded","Embroidery","DTF transfer","Screen printing","Heat transfer","Sublimation","UV printing","Laser engraving","Digital printing","Vinyl / vehicle branding","Other confirmed method"] as const;
export function bundleCents(value:string){if(!/^\d{1,7}(\.\d{1,2})?$/.test(value))throw Error("Enter each KES amount, using 0 only when confirmed.");const [w,f=""]=value.split(".");const n=Number(w)*100+Number(f.padEnd(2,"0"));if(n>MAX_BUNDLE_RATE)throw Error("Amount exceeds KES 1,000,000.");return n;}
const amount=(n:number)=>{if(!Number.isSafeInteger(n)||n<0||n>MAX_BUNDLE_RATE)throw Error("Invalid amount.");return n;};
function days(n:number){if(!Number.isInteger(n)||n<1||n>365)throw Error("Enter 1–365 days.");return n;}
export function calculateBundleQuote(source:readonly QuoteSource[],prices:readonly PriceLine[],terms:QuoteTerms){
 if(!source.length||source.length>24||prices.length!==source.length||new Set(source.map(s=>s.item)).size!==source.length||new Set(prices.map(p=>p.item)).size!==prices.length)throw Error("Price every requested product exactly once.");
 if(source.reduce((a,b)=>a+b.quantity,0)>10000)throw Error("Quantity limit exceeded.");
 const t:BundleTotals={merchandise:0,branding:0,setup:0,lineDiscount:0,packageDiscount:amount(terms.packageDiscount),delivery:amount(terms.delivery),tax:amount(terms.tax),total:0};
 days(terms.leadDays);days(terms.validDays);if(typeof terms.notes!=="string"||terms.notes.length>1000)throw Error("Quotation notes are too long.");
 const lines=source.map(s=>{
  if(!Number.isInteger(s.quantity)||s.quantity<1||s.quantity>10000)throw Error("Invalid requested quantity.");
  const p=prices.find(l=>l.item===s.item);if(!p||!p.label.trim()||p.label.length>100||!BUNDLE_METHODS.some(m=>m===p.method))throw Error("Confirm each product and branding method.");
  const merchandise=s.quantity*amount(p.unit),brandingTotal=s.quantity*amount(p.branding),setup=amount(p.setup),discount=amount(p.discount);
  if(p.method==="Unbranded"&&(brandingTotal!==0||setup!==0))throw Error("Unbranded items cannot have branding or setup charges.");
  if(discount>merchandise+brandingTotal)throw Error("Line discount exceeds product and branding charges.");
  t.merchandise+=merchandise;t.branding+=brandingTotal;t.setup+=setup;t.lineDiscount+=discount;
  return {...p,source:s,merchandise,brandingTotal,total:merchandise+brandingTotal+setup-discount};
 });
 if(t.packageDiscount>t.merchandise+t.branding-t.lineDiscount)throw Error("Package discount exceeds remaining product and branding charges.");
 t.total=t.merchandise+t.branding+t.setup-t.lineDiscount-t.packageDiscount+t.delivery+t.tax;
 if(!Number.isSafeInteger(t.total)||t.total<=0)throw Error("Quotation total must be positive.");
 return {lines,totals:t};
}
