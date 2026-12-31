export type BusinessIdentity={id:string;displayName:string;registeredName:string;phone:string;email:string;logoKey:string;deliveryOnly:boolean};
export const HOMETIME:BusinessIdentity={id:"hometime",displayName:"Hometime Branding Garage",registeredName:"Hometime Branding Garage",phone:"0708403952",email:"hometimebranding@gmail.com",logoKey:"hometime-v1",deliveryOnly:true};
export const HOMETIME_LOGO="/branding-businesses/hometime/logo.jpg";
export function issuerName(snapshot?:BusinessIdentity|null){return snapshot?.registeredName??"The Legendary Africans";}
export function issuerHeader(snapshot:BusinessIdentity|null|undefined,logo:string|undefined,e:(s:string)=>string){
 if(!snapshot)return "<h1>The Legendary Africans</h1>";
 if(snapshot.id!=="hometime"||snapshot.logoKey!=="hometime-v1"||!logo||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(logo)||logo.length>1000000)throw Error("Issuer logo unavailable. Cannot generate branded document.");
 return '<img alt="Hometime logo" style="width:160px;height:auto;display:block;margin-bottom:10px" src="'+logo+'"><h1 style="color:#1b1b1b">'+e(snapshot.registeredName)+'</h1><p>'+e(snapshot.phone)+' · '+e(snapshot.email)+'</p><p>Online branding &amp; delivery · A TLA business</p>';
}
