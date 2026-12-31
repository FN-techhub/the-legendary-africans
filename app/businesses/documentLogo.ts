import {HOMETIME_LOGO,type BusinessIdentity} from "./identity";
export async function loadIssuerLogo(snapshot?:BusinessIdentity|null):Promise<string|undefined>{
 if(!snapshot)return undefined;
 if(snapshot.id!=="hometime"||snapshot.logoKey!=="hometime-v1")throw Error("Unrecognized issuer logo.");
 const response=await fetch(HOMETIME_LOGO);if(!response.ok)throw Error("Business logo cannot be loaded.");
 const bytes=new Uint8Array(await response.arrayBuffer());
 if(bytes.length<3||bytes.length>500000||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)throw Error("Invalid logo file.");
 let binary="";for(const b of bytes)binary+=String.fromCharCode(b);
 return "data:image/jpeg;base64,"+btoa(binary);
}
