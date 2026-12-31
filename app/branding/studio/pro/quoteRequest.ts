// Customer requests are not commercial approvals. No rates, state or payment fields are accepted.
export type RequestContact={name:string;email:string;phone:string;notes:string};
export type RequestOrder={product:string;color:string;sleeveColor?:string;designName:string;sizes:readonly {size:string;quantity:number}[];frontMethod:string;backMethod:string};
export function buildQuoteRequest(contact:RequestContact,order:RequestOrder){
  const name=contact.name.trim(),email=contact.email.trim(),phone=contact.phone.trim(),notes=contact.notes.trim();
  if(name.length<2||name.length>100)throw Error("Enter your name (2-100 characters).");
  if(email.length>200||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email))throw Error("Enter a valid email address.");
  if(phone.length>25||!/^\+?[0-9 ()-]{7,24}$/.test(phone)||phone.replace(/\D/g,"").length<7)throw Error("Enter a valid phone number.");
  if(notes.length>1000)throw Error("Notes exceed 1,000 characters.");
  if(!order.product||order.product.length>100||!/^#[a-f0-9]{6}$/i.test(order.color)||order.designName.length>100)throw Error("Invalid product or design.");
  if(order.product==="College / varsity jacket"?typeof order.sleeveColor!=="string"||!/^#[a-f0-9]{6}$/i.test(order.sleeveColor):order.sleeveColor!==undefined)throw Error("Invalid sleeve colour.");
  if(order.sizes.length>7||new Set(order.sizes.map(r=>r.size)).size!==order.sizes.length||order.sizes.some(r=>!["XS","S","M","L","XL","2XL","3XL","One Size"].includes(r.size)||!Number.isInteger(r.quantity)||r.quantity<1||r.quantity>10000))throw Error("Invalid size breakdown.");
  const quantity=order.sizes.reduce((sum,row)=>sum+row.quantity,0);
  if(quantity<1||quantity>10000)throw Error("Order quantity must be 1-10,000.");
  const methods=["Unbranded","To be confirmed","DTF transfer","Screen printing","Embroidery","Heat transfer"];
  if(!methods.includes(order.frontMethod)||!methods.includes(order.backMethod))throw Error("Invalid branding method.");
  const details=["Heritage Pro Studio", "Design: "+order.designName, "Garment: "+order.product,  "Fabric: "+order.color,...(order.sleeveColor?["Sleeves: "+order.sleeveColor]:[]), "Sizes: "+order.sizes.map(r=>r.size+" × "+r.quantity).join(", "), "Front method: "+order.frontMethod, "Back method: "+order.backMethod, "Notes: "+notes, "Pricing and artwork approval pending."].join("\n");
  return {name,email,phone,service_type:order.product,quantity:String(quantity),details,status:"new" as const};
}
