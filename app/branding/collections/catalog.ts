export const ITEMS = {
  "custom":"Custom product",
  "tee":"Oversized cotton T-shirt","polo":"Polo shirt","hoodie":"Pullover hoodie","zip":"Zip hoodie","crewneck":"Crewneck sweatshirt","cap":"Classic cap","tote":"Canvas tote bag",
  "varsity":"College / varsity jacket","uniform":"School uniforms","blazer":"School blazer","shirt":"School shirt","trousers":"School trousers","skirt":"Pleated school skirt","tie":"School tie","sweater":"Embroidered school sweater","pe":"School PE kit","schoolbag":"School backpack","book":"Exercise book","pen":"Branded pen","diary":"Diary","calendar":"Calendar","badge":"School badge","bottle":"Drinking bottle","banner":"Banner","vehicle":"Vehicle branding","sign":"Signage","notebook":"Notebook","keyring":"Keyholder","mug":"Mug","tumbler":"Insulated tumbler","candle":"Personalised candle","giftbox":"Gift box","partybag":"Party bag","magnet":"Photo magnet","cards":"Personalised playing cards","umbrella":"Umbrella","laptop":"Laptop sleeve","powerbank":"Power bank","mousepad":"Mousepad","businesscard":"Business cards","deskcalendar":"Desk calendar","lanyard":"Lanyard","wristband":"Wristband","flag":"Teardrop flag","gazebo":"Gazebo","stand":"Exhibition stand","sampling":"Sampling station","jersey":"Sports jersey","tracksuit":"Tracksuit","scarf":"Team scarf","gymbag":"Gym bag","medal":"Medal","trophy":"Trophy","robe":"Bridal robe","glass":"Personalised glass","invitation":"Invitation","keepsake":"Keepsake","apron":"Apron","chef":"Chef jacket","menu":"Menu","coaster":"Coaster","packaging":"Takeaway packaging","napkin":"Napkin","table":"Table signage","delivery":"Delivery bag","poster":"Poster","sticker":"Sticker","album":"Album merchandise","patch":"Embroidered patch",
} as const;
export type ItemId=keyof typeof ITEMS;
export const STUDIO_ITEMS:readonly ItemId[]=["tee","polo","hoodie","zip","crewneck","cap","tote","varsity","sweater","blazer","shirt","pe","trousers","skirt","tie"];
type Package={name:string;items:readonly ItemId[]};
type Collection={id:string;title:string;description:string;image:number;items:readonly ItemId[];packages:readonly Package[]};
export const COLLECTIONS:readonly Collection[]=[
 {id:"schools",title:"Schools & institutions",description:"A unified identity for students, staff and the school community.",image:0,items:["uniform","blazer","shirt","tie","trousers","skirt","sweater","polo","varsity","pe","schoolbag","book","pen","diary","calendar","badge","bottle","banner","vehicle","sign","tee","cap"],packages:[{name:"Formal uniform – trousers",items:["blazer","shirt","tie","trousers","sweater"]},{name:"Formal uniform – skirt",items:["blazer","shirt","tie","skirt","sweater"]},{name:"Sports & PE",items:["pe","bottle","cap"]},{name:"Back-to-school",items:["uniform","sweater","schoolbag","book","pen","bottle"]},{name:"School identity",items:["polo","badge","banner","vehicle","sign"]},{name:"Graduation",items:["varsity","diary","pen","bottle","badge"]},{name:"Complete school branding",items:["uniform","sweater","varsity","pe","schoolbag","book","pen","calendar","banner","vehicle"]}]},
 {id:"birthdays",title:"Birthdays & celebrations",description:"Memorable personalised gifts for every guest and every occasion.",image:1,items:["tee","notebook","pen","bottle","keyring","diary","mug","tumbler","candle","giftbox","partybag","magnet","cards"],packages:[{name:"Birthday essentials",items:["tee","keyring","partybag"]},{name:"Celebration plus",items:["notebook","pen","bottle","keyring","giftbox"]},{name:"Signature gift box",items:["tumbler","diary","candle","magnet","giftbox"]}]},
 {id:"corporate",title:"Corporate & business",description:"Premium branded essentials for teams, clients and corporate events.",image:2,items:["polo","tee","varsity","zip","diary","notebook","pen","umbrella","laptop","powerbank","mousepad","businesscard","deskcalendar","tumbler","giftbox","cap","banner"],packages:[{name:"Employee welcome kit",items:["polo","notebook","pen","tumbler","giftbox"]},{name:"Executive gift box",items:["diary","powerbank","laptop","umbrella","giftbox"]},{name:"Corporate identity",items:["polo","cap","businesscard","deskcalendar","banner"]}]},
 {id:"events",title:"Events & brand activations",description:"Make your campaign visible, memorable and consistent.",image:3,items:["tee","polo","cap","tote","banner","flag","gazebo","stand","lanyard","wristband","sampling","vehicle","bottle","pen"],packages:[{name:"Activation starter",items:["tee","cap","lanyard","banner"]},{name:"Exhibition pro",items:["stand","flag","polo","tote","pen"]},{name:"Complete activation",items:["gazebo","sampling","vehicle","banner","tee","wristband"]}]},
 {id:"sports",title:"Sports & teams",description:"Build a strong club identity, from matchday to supporter merchandise.",image:4,items:["jersey","pe","tracksuit","varsity","scarf","cap","tee","bottle","gymbag","medal","trophy","banner"],packages:[{name:"Player kit",items:["jersey","tracksuit","bottle","gymbag"]},{name:"Supporter pack",items:["tee","scarf","cap"]},{name:"Full club branding",items:["jersey","varsity","tracksuit","banner","medal","trophy"]}]},
 {id:"weddings",title:"Weddings & occasions",description:"Thoughtful personalised details that guests will want to keep.",image:5,items:["robe","glass","invitation","sign","tote","keepsake","giftbox","candle","keyring","magnet","mug"],packages:[{name:"Guest keepsakes",items:["keepsake","keyring","magnet"]},{name:"Bridal party",items:["robe","glass","giftbox"]},{name:"Signature wedding",items:["invitation","sign","glass","candle","giftbox","keepsake"]}]},
 {id:"hospitality",title:"Hospitality & restaurants",description:"Bring your brand to life at every customer touchpoint.",image:6,items:["polo","cap","apron","chef","menu","mug","coaster","packaging","napkin","table","delivery","sign"],packages:[{name:"Staff essentials",items:["polo","apron","chef","cap"]},{name:"Restaurant launch",items:["menu","mug","coaster","table","sign"]},{name:"Complete hospitality",items:["polo","apron","menu","packaging","napkin","delivery","table"]}]},
 {id:"creators",title:"Music, creators & lifestyle",description:"Launch merchandise that carries your creative identity.",image:7,items:["tee","hoodie","zip","crewneck","varsity","cap","tote","poster","sticker","album","patch","giftbox"],packages:[{name:"Artist starter",items:["tee","cap","sticker"]},{name:"Album launch",items:["tee","hoodie","album","poster","tote"]},{name:"Signature merch drop",items:["varsity","crewneck","cap","patch","giftbox"]}]},
];
// Packages reference the same catalog and can be customised by item and quantity.
export function collectionById(id:string){return COLLECTIONS.find(c=>c.id===id);}
export function itemExists(id:unknown):id is ItemId{return typeof id==="string"&&Object.prototype.hasOwnProperty.call(ITEMS,id);}
export const MAX_BUNDLE_LINES=24;
export const MAX_BUNDLE_UNITS=10000;
export type BundleLine={item:ItemId;quantity:number;spec:string;customName?:string;useShared?:boolean;designHelp?:boolean;studioColor?:string;studioSleeveColor?:string};
export function lineLabel(l:BundleLine){return l.item==="custom"?l.customName||ITEMS.custom:ITEMS[l.item];}
export type CartLine=BundleLine;
export type BundleContact={name:string;email:string;phone:string;notes:string};
export function addItems(lines:readonly CartLine[],ids:readonly ItemId[]):CartLine[]{
  const existing=new Set(lines.map(l=>l.item));
  return [...lines,...[...new Set(ids)].filter(id=>!existing.has(id)).map(item=>({item,quantity:1,spec:""}))].slice(0,MAX_BUNDLE_LINES);
}
export function buildBundle(value:unknown){
  if(!value||typeof value!=="object")throw Error("Invalid request.");
  const raw=value as {collection:unknown;lines:unknown;contact:unknown};
  const collection=typeof raw.collection==="string"?collectionById(raw.collection):undefined;
  if(!collection||!Array.isArray(raw.lines)||raw.lines.length<1||raw.lines.length>MAX_BUNDLE_LINES||!raw.contact||typeof raw.contact!=="object")throw Error("Invalid collection or basket.");
  const contact=raw.contact as Record<string,unknown>;
  const field=(v:unknown,max:number)=>{if(typeof v!=="string"||v.length>max)throw Error("Invalid contact details.");return v.trim();};
  const name=field(contact.name,100),email=field(contact.email,200),phone=field(contact.phone,25),notes=field(contact.notes,1000);
  if(name.length<2||!/^\S+@[^\s@]+\.[^\s@]+$/.test(email)||!/^\+?[0-9 ()-]{7,24}$/.test(phone)||phone.replace(/\D/g,"").length<7)throw Error("Enter a valid name, email and phone.");
  const seen=new Set<string>();
  const lines:BundleLine[]=raw.lines.map((v:unknown)=>{
    if(!v||typeof v!=="object")throw Error("Invalid item.");
    const l=v as Record<string,unknown>;
    if(!itemExists(l.item)||seen.has(l.item)||(l.item!=="custom"&&!collection.items.includes(l.item))||typeof l.quantity!=="number"||!Number.isInteger(l.quantity)||l.quantity<1||l.quantity>MAX_BUNDLE_UNITS||typeof l.spec!=="string"||l.spec.length>240)throw Error("Invalid item, quantity or specification.");
    const line:BundleLine={item:l.item,quantity:l.quantity,spec:l.spec.trim()};
    if(l.item==="custom"){if(typeof l.customName!=="string"||l.customName.trim().length<2||l.customName.length>100)throw Error("Name your custom product.");line.customName=l.customName.trim();}
    if(l.useShared!==undefined){if(typeof l.useShared!=="boolean")throw Error("Invalid shared artwork preference.");line.useShared=l.useShared;}
    if(l.designHelp!==undefined){if(typeof l.designHelp!=="boolean")throw Error("Invalid design preference.");line.designHelp=l.designHelp;}
    if(l.studioColor!==undefined){if(!STUDIO_ITEMS.includes(l.item)||typeof l.studioColor!=="string"||!/^#[0-9a-fA-F]{6}$/.test(l.studioColor))throw Error("Invalid studio colour.");line.studioColor=l.studioColor.toUpperCase();}
    if(l.studioSleeveColor!==undefined){if(l.item!=="varsity"||!line.studioColor||typeof l.studioSleeveColor!=="string"||!/^#[0-9a-fA-F]{6}$/.test(l.studioSleeveColor))throw Error("Invalid sleeve colour.");line.studioSleeveColor=l.studioSleeveColor.toUpperCase();}
    if(l.item==="varsity"&&line.studioColor&&!line.studioSleeveColor)throw Error("Save the jacket sleeve colour.");
    seen.add(l.item);return line;
  });
  const total=lines.reduce((sum,l)=>sum+l.quantity,0);
  if(total>MAX_BUNDLE_UNITS)throw Error("Maximum total is 10,000 units.");
  const details=["TLA Collection enquiry", "Collection: "+collection.title,"Notes: "+notes,"Pricing, artwork and availability pending.",...lines.map(l=>lineLabel(l)+" × "+l.quantity+(l.spec?" — "+l.spec:""))].join("\n");
  // Existing branding quote schema stores human readable summary; protected table stores canonical lines.
  return {collection:collection.id,lines,request:{name,email,phone,service_type:collection.title,quantity:String(total),details:details.slice(0,5000),status:"new"}};
}
