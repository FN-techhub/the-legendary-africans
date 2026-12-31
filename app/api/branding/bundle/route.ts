import {createClient} from "@supabase/supabase-js";
import {createHash} from "node:crypto";
import {NextResponse} from "next/server";
import {buildBundle} from "../../../branding/collections/catalog";
export const runtime="nodejs";
const reply=(message:string,status:number)=>NextResponse.json({message},{status,headers:{"Cache-Control":"no-store"}});
async function readBounded(req:Request){
  if(Number(req.headers.get("content-length")||0)>24000)throw Error("Request too large.");
  const reader=req.body?.getReader();if(!reader)throw Error("Missing body.");
  const chunks:Uint8Array[]=[];let count=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;count+=value.length;if(count>24000){await reader.cancel();throw Error("Request too large.");}chunks.push(value);}}
  finally{reader.releaseLock();}
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
export async function POST(req:Request){
  if(!req.headers.get("content-type")?.startsWith("application/json"))return reply("Invalid request format.",415);
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.TLA_SUPABASE_SERVER_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)return reply("Collection enquiries are not configured yet.",503);
  let bundle:ReturnType<typeof buildBundle>;
  try{bundle=buildBundle(await readBounded(req));}catch(e){return reply(e instanceof Error?e.message:"Invalid request.",400);}
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:allowed,error:limitError}=await db.rpc("tla_v6_reserve_upload",{p_key:createHash("sha256").update(bundle.request.email.toLowerCase()).digest("hex")});
  if(limitError)return reply("Enquiries unavailable. Please try later.",503);
  if(allowed!==true)return reply("Too many requests. Please try again later.",429);
  const {data,error}=await db.rpc("tla_v71_create_bundle",{p_request:bundle.request,p_collection:bundle.collection,p_lines:bundle.lines});
  if(error||!data)return reply("Request could not be confirmed. Contact TLA before resubmitting.",503);
  return NextResponse.json({reference:String(data)},{status:201,headers:{"Cache-Control":"no-store"}});
}
