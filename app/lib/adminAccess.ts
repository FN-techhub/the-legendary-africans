"use client";
import {supabase} from "./supabaseClient";

// The database is the authority; the UI only reflects its decision.
export async function checkTlaAdmin():Promise<boolean>{
  try{
    const {data:{user},error}=await supabase.auth.getUser();
    if(error||!user)return false;
    const {data,error:rpcError}=await supabase.rpc("tla_is_admin");
    return !rpcError&&data===true;
  }catch{return false;}
}
