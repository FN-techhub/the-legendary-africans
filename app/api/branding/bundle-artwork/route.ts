import {createClient} from "@supabase/supabase-js";
import {randomUUID,createHash} from "node:crypto";
import {NextResponse} from "next/server";
import {buildBundle} from "../../../branding/collections/catalog";
import {MAX_FORM_BYTES,MAX_FILES,RETRY_WAIT_SECONDS,FILE_TYPES,KINDS,fileMeta,validateAttachments,matchesSignature,type Kind,type StoredAttachment} from "../../../branding/collections/artworkModel";
export const runtime="nodejs";
const bucket="tla-private-branding";
const reply=(message:string,status:number)=>NextResponse.json({message},{status,headers:{"Cache-Control":"no-store"}});
async function boundedForm(req:Request){
 if(Number(req.headers.get("content-length")||0)>MAX_FORM_BYTES)throw Error("Request too large.");
 const reader=req.body?.getReader();if(!reader)throw Error("Missing body.");
 const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>MAX_FORM_BYTES){await reader.cancel();throw Error("Request too large.");}chunks.push(value);}}finally{reader.releaseLock();}
 return new Response(Buffer.concat(chunks),{headers:{"Content-Type":req.headers.get("content-type")!}}).formData();
}
export async function POST(req:Request){
 if(!req.headers.get("content-type")?.startsWith("multipart/form-data;"))return reply("Invalid request format.",415);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.TLA_SUPABASE_SERVER_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return reply("Enquiries are not configured yet.",503);
 let bundle:ReturnType<typeof buildBundle>;
 const files:{metadata:StoredAttachment;file:File}[]=[];
 const folder=randomUUID();
 try{
  const form=await boundedForm(req),payload=form.get("payload");if(typeof payload!=="string"||payload.length>24000||form.getAll("payload").length!==1)throw Error("Invalid enquiry details.");
  const body=JSON.parse(payload);bundle=buildBundle(body);
  if(!Array.isArray(body.attachments)||body.attachments.length>MAX_FILES)throw Error("Invalid attachments.");
  if([...form.keys()].length!==body.attachments.length+1)throw Error("Unexpected attachment fields.");
  for(let i=0;i<body.attachments.length;i++){
   const a=body.attachments[i],file=form.get("file"+i);
   if(!a||typeof a.item!=="string"||!KINDS.includes(a.kind)||!(file instanceof File)||form.getAll("file"+i).length!==1)throw Error("Invalid attachment.");
   const meta=fileMeta(a.item,a.kind as Kind,file);
   if(!matchesSignature(meta.type,new Uint8Array(await file.arrayBuffer())))throw Error("File content does not match "+meta.name+".");
   files.push({metadata:{...meta,object:folder+"/"+i+"."+FILE_TYPES[meta.type]},file});
  }
  validateAttachments(files.map(f=>f.metadata),bundle.lines);
 }catch(e){return reply(e instanceof Error?e.message:"Invalid enquiry.",400);}
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:allowed,error:limitError}=await db.rpc("tla_v6_reserve_upload",{p_key:createHash("sha256").update(bundle.request.email.toLowerCase()).digest("hex")});
 if(limitError)return reply("Enquiries unavailable. Please try later.",503);
 if(allowed!==true)return NextResponse.json({message:"The enquiry limit has been reached. Nothing was uploaded for this attempt. Wait 10 minutes before trying again."},{status:429,headers:{"Cache-Control":"no-store","Retry-After":String(RETRY_WAIT_SECONDS)}});
 const paths:string[]=[];
 for(const {metadata,file} of files){
  const {error}=await db.storage.from(bucket).upload(metadata.object,file,{contentType:metadata.type,upsert:false});
  if(error){if(paths.length)await db.storage.from(bucket).remove(paths);return reply("Attachments could not be saved. Your enquiry was not submitted.",503);}
  paths.push(metadata.object);
 }
 const {data,error}=await db.rpc("tla_v72_create_bundle",{p_request:bundle.request,p_collection:bundle.collection,p_lines:bundle.lines,p_folder:folder,p_attachments:files.map(f=>f.metadata)});
 if(error||!data)return reply("Request could not be confirmed. Contact TLA before resubmitting.",503);
 return NextResponse.json({reference:String(data)},{status:201,headers:{"Cache-Control":"no-store"}});
}
