export const MAX_FILE_BYTES=2_500_000;
export const MAX_ATTACH_BYTES=3_600_000;
export const MAX_FORM_BYTES=4_000_000;
export const MAX_FILES=12;
export const FILE_TYPES={"image/png":"png","image/jpeg":"jpg","image/webp":"webp","application/pdf":"pdf"} as const;
export type FileType=keyof typeof FILE_TYPES;
export const STUDIO_PRODUCTS={tee:"tshirt",polo:"polo-shirt",hoodie:"pullover-hoodie",zip:"zip-hoodie",crewneck:"crewneck",cap:"cap",tote:"tote-bag",varsity:"varsity-jacket",sweater:"school-sweater",blazer:"school-blazer",shirt:"school-shirt",pe:"school-pe-kit",trousers:"school-trousers",skirt:"school-skirt",tie:"school-tie"} as const;
export const KINDS=["artwork","reference","front","back"] as const;
export type Kind=typeof KINDS[number];
export type AttachmentMeta={item:string;kind:Kind;name:string;size:number;type:FileType};
export type Attachment=AttachmentMeta&{file:File};
export type StoredAttachment=AttachmentMeta&{object:string};
export function studioProduct(item:string){return Object.prototype.hasOwnProperty.call(STUDIO_PRODUCTS,item)?STUDIO_PRODUCTS[item as keyof typeof STUDIO_PRODUCTS]:undefined;}
export function validFileType(t:string):t is FileType{return Object.prototype.hasOwnProperty.call(FILE_TYPES,t);}
export function fileMeta(item:string,kind:Kind,file:Pick<File,"name"|"size"|"type">):AttachmentMeta{
 if(!validFileType(file.type)||!Number.isInteger(file.size)||file.size<1||file.size>MAX_FILE_BYTES)throw Error("Choose PNG, JPG, WebP or PDF files up to 2.5 MB each.");
 const name=file.name.replace(/[\x00-\x1f\x7f/\\]/g,"_").slice(0,120);
 return {item,kind,name:name||"attachment",size:file.size,type:file.type};
}
export function validateAttachments(files:AttachmentMeta[],lines:{item:string;useShared?:boolean;studioColor?:string}[]){
 if(files.length>MAX_FILES||files.reduce((n,f)=>n+f.size,0)>MAX_ATTACH_BYTES)throw Error("Maximum 12 attachments and 3.6 MB combined per enquiry.");
 for(const f of files){
  if(!KINDS.includes(f.kind)||!validFileType(f.type)||!Number.isInteger(f.size)||f.size<1||f.size>MAX_FILE_BYTES)throw Error("Invalid attachment.");
  if(f.item==="shared"){if(f.kind!=="artwork")throw Error("Shared files must be artwork.");}
  else if(!lines.some(l=>l.item===f.item))throw Error("Attachment must belong to an item in the basket.");
  if((f.kind==="front"||f.kind==="back")&&(!studioProduct(f.item)||f.type!=="image/jpeg"))throw Error("Invalid studio preview.");
 }
 for(const l of lines){
  if(l.useShared&&!files.some(f=>f.item==="shared"))throw Error("Add shared artwork or untick the shared artwork option.");
  const front=files.filter(f=>f.item===l.item&&f.kind==="front").length,back=files.filter(f=>f.item===l.item&&f.kind==="back").length;
  if(front!==back||front>1||Boolean(l.studioColor)!==(front===1))throw Error("Save both studio previews or remove the saved design.");
 }
}
export function matchesSignature(type:FileType,b:Uint8Array){
 const word=(offset:number,s:string)=>[...s].every((c,i)=>b[offset+i]===c.charCodeAt(0));
 if(type==="image/png")return b.length>=24&&b[0]===137&&word(1,"PNG")&&b[4]===13&&b[5]===10&&b[6]===26&&b[7]===10&&word(12,"IHDR");
 if(type==="image/jpeg")return b.length>=5&&b[0]===255&&b[1]===216&&b[2]===255&&b[b.length-2]===255&&b[b.length-1]===217;
 if(type==="image/webp")return b.length>=16&&word(0,"RIFF")&&word(8,"WEBP");
 return b.length>=8&&word(0,"%PDF-");
}

// Server gives a conservative full quota-window delay, not an exact unlock time.
export const RETRY_WAIT_SECONDS=600;
export function retryWaitSeconds(header:string|null){
 const n=header===null?NaN:Number(header);
 return Number.isFinite(n)&&n>=1&&n<=RETRY_WAIT_SECONDS?Math.ceil(n):RETRY_WAIT_SECONDS;
}
export function remainingRetrySeconds(deadline:number,now:number){return Math.max(0,Math.ceil((deadline-now)/1000));}
