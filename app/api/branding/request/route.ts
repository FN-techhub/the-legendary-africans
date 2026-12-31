import {createClient} from "@supabase/supabase-js";
import {randomUUID,createHash} from "node:crypto";
import {NextResponse} from "next/server";
import {buildQuoteRequest,type RequestContact,type RequestOrder} from "../../../branding/studio/pro/quoteRequest";
import {MAX_REQUEST_BYTES,MAX_PROJECT_UPLOAD_BYTES,previewBytes} from "../../../branding/studio/pro/businessModel";
import {PRODUCTS} from "../../../branding/studio/pro/collection";
import {validateProject} from "../../../branding/studio/pro/projectFormat";

export const runtime="nodejs";
const bucket="tla-private-branding";
const reply=(message:string,status:number)=>NextResponse.json({message},{status,headers:{"Cache-Control":"no-store"}});
async function boundedJSON(request:Request):Promise<unknown>{
  const len=request.headers.get("content-length");
  if(len&&Number(len)>MAX_REQUEST_BYTES)throw Error("Request is too large.");
  const reader=request.body?.getReader();if(!reader)throw Error("Missing request.");
  const parts:Uint8Array[]=[];let size=0;
  try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>MAX_REQUEST_BYTES){await reader.cancel();throw Error("Request is too large.");}parts.push(value);}}
  finally{reader.releaseLock();}
  return JSON.parse(Buffer.concat(parts).toString("utf8"));
}
export async function POST(request:Request){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.TLA_SUPABASE_SERVER_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  // No client-supplied Supabase session or key is used.
  if(!url||!key)return reply("Artwork submission is not configured. Keep your local project and contact TLA.",503);
  if(!request.headers.get("content-type")?.startsWith("application/json"))return reply("Invalid request format.",415);
  let payload,order:RequestOrder,front:Uint8Array,back:Uint8Array,project:string|null=null;
  try{
    const body=await boundedJSON(request) as {contact:RequestContact;order:RequestOrder;front:unknown;back:unknown;project?:unknown};
    const raw=body.order;
    order={product:raw.product,color:raw.color,sleeveColor:raw.sleeveColor,designName:raw.designName,sizes:raw.sizes.map(s=>({size:s.size,quantity:s.quantity})),frontMethod:raw.frontMethod,backMethod:raw.backMethod};
    payload=buildQuoteRequest(body.contact,order);
    const product=PRODUCTS.find(p=>p.label===order.product);
    if(!product||order.sizes.some(s=>!product.scenes.heritage.sizes.includes(s.size)))throw Error("Invalid garment sizes.");
    front=previewBytes(body.front);back=previewBytes(body.back);
    if(body.project!==null&&body.project!==undefined){
      if(typeof body.project!=="string"||Buffer.byteLength(body.project)>MAX_PROJECT_UPLOAD_BYTES)throw Error("Editable artwork exceeds upload limit.");
      const p=validateProject(JSON.parse(body.project),PRODUCTS.map(p=>({id:p.id,sizes:p.scenes.heritage.sizes})));
      if(p.productId!==product.id||p.design.color.toLowerCase()!==order.color.toLowerCase()||(product.dualColor&&(p.design.sleeveColor??"#FFFFFF").toLowerCase()!==order.sleeveColor?.toLowerCase())||p.name!==order.designName||
         order.sizes.some(s=>(p.order.quantities[s.size]??0)!==s.quantity)||
         Object.values(p.order.quantities).reduce((a,b)=>a+b,0)!==Number(payload.quantity))throw Error("Artwork and request do not match.");
      project=body.project;
    }
  }catch{return reply("Invalid request, artwork or size limit. Check your contact details and retain your project.",400);}
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const emailHash=createHash("sha256").update(payload.email.toLowerCase()).digest("hex");
  const {data:permitted,error:limitError}=await db.rpc("tla_v6_reserve_upload",{p_key:emailHash});
  if(limitError)return reply("Submission unavailable. Please try later.",503);
  if(permitted!==true)return reply("Too many requests. Please try again later.",429);
  const prefix=randomUUID(),paths:string[]=[];
  const files:{name:string;body:Uint8Array|string;type:string}[]=[{name:"front.jpg",body:front,type:"image/jpeg"},{name:"back.jpg",body:back,type:"image/jpeg"}];
  if(project!==null)files.push({name:"design.json",body:project,type:"application/json"});
  for(const file of files){
    const path=prefix+"/"+file.name;
    const {error}=await db.storage.from(bucket).upload(path,new Blob([typeof file.body==="string"?file.body:new Uint8Array(file.body).buffer],{type:file.type}),{contentType:file.type,upsert:false});
    if(error){if(paths.length)await db.storage.from(bucket).remove(paths);return reply("Artwork could not be saved. Request was not submitted.",503);}
    paths.push(path);
  }
  const {data,error}=await db.rpc("tla_v6_create_request",{p_request:payload,p_spec:order,p_folder:prefix,p_project:project!==null});
  // Retain uploaded objects on ambiguous RPC failure; never delete a possibly committed attachment.
  if(error||!data)return reply("Request could not be confirmed. Contact TLA before resubmitting.",503);
  return NextResponse.json({reference:String(data)},{status:201,headers:{"Cache-Control":"no-store"}});
}
