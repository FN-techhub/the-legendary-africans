import test from "node:test";
import assert from "node:assert/strict";
import {buildBundle,lineLabel} from "../app/branding/collections/catalog.ts";
import {fileMeta,validateAttachments,matchesSignature,studioProduct,MAX_ATTACH_BYTES} from "../app/branding/collections/artworkModel.ts";
import {readFileSync} from "node:fs";
const contact={name:"Internal test",email:"test@example.org",phone:"0700000000",notes:"Budget pending"};
const line={item:"uniform",quantity:30,spec:"Grey"};
const base={collection:"schools",contact,lines:[line]};
const f=(item,kind="artwork",size=10,type="image/png")=>({item,kind,name:"test.png",size,type});
test("custom product accepted in any collection with explicit name and quantity",()=>{
 const custom={item:"custom",customName:"Checked uniform",quantity:5,spec:"Cotton"};
 const b=buildBundle({...base,lines:[line,custom]});
 assert.equal(b.request.quantity,"35");assert.equal(lineLabel(b.lines[1]),"Checked uniform");
 assert.match(b.request.details,/Checked uniform × 5/);
 assert.throws(()=>buildBundle({...base,lines:[{...custom,customName:" " }]}));
});
test("regular basket keeps optional design decisions without allowing invented prices",()=>{
 const b=buildBundle({...base,lines:[{...line,useShared:true,designHelp:true,price:4}]});
 assert.equal(b.lines[0].useShared,true);assert.equal(b.lines[0].designHelp,true);assert.equal("price" in b.lines[0],false);
 assert.throws(()=>buildBundle({...base,lines:[{...line,studioColor:"#FFFFFF"}]}));
});
test("shared art and reference files belong to selected items",()=>{
 validateAttachments([f("shared"),f("uniform","reference")],[{...line,useShared:true}]);
 assert.throws(()=>validateAttachments([f("sweater")],[line]));
 assert.throws(()=>validateAttachments([f("shared","reference")],[line]));
 assert.throws(()=>validateAttachments([],[{...line,useShared:true}]));
});
test("studio product selection and paired preview validation",()=>{
 assert.equal(studioProduct("polo"),"polo-shirt");assert.equal(studioProduct("sweater"),"school-sweater");assert.equal(studioProduct("__proto__"),undefined);
 const studio=[{item:"polo",studioColor:"#FFFFFF"}],front=f("polo","front",10,"image/jpeg"),back=f("polo","back",10,"image/jpeg");
 validateAttachments([front,back],studio);
 assert.throws(()=>validateAttachments([front],studio));assert.throws(()=>validateAttachments([front,back],[{item:"polo"}]));
 assert.throws(()=>validateAttachments([front,back,back],studio));
});
test("file limits, unsafe type and total size checks",()=>{
 assert.throws(()=>fileMeta("uniform","reference",{name:"x.svg",size:100,type:"image/svg+xml"}));
 assert.throws(()=>fileMeta("uniform","reference",{name:"x.jpg",size:2500001,type:"image/jpeg"}));
 assert.throws(()=>validateAttachments([f("uniform","reference",2_000_000),f("uniform","artwork",MAX_ATTACH_BYTES-1_999_999)],[line]));
 assert.throws(()=>validateAttachments(Array.from({length:13},()=>f("uniform")),[line]));
 assert.equal(fileMeta("uniform","reference",{name:"../a.png",size:100,type:"image/png"}).name,".._a.png");
});
test("file signature screens declared MIME and refuses HTML/SVG masquerading as image",()=>{
 assert.equal(matchesSignature("image/jpeg",Uint8Array.from([255,216,255,255,217])),true);
 assert.equal(matchesSignature("image/jpeg",new TextEncoder().encode("<svg>")),false);
 assert.equal(matchesSignature("application/pdf",new TextEncoder().encode("%PDF-1.7")),true);
 assert.equal(matchesSignature("image/webp",new TextEncoder().encode("RIFF0000WEBPVP8 ")),true);
 const png=new Uint8Array(24);png.set([137,80,78,71,13,10,26,10]);png.set([73,72,68,82],12);assert.equal(matchesSignature("image/png",png),true);
});
test("private metadata table uses RLS and service-only creation",()=>{
 const sql=readFileSync(new URL("../supabase/manual/tla_v72_artwork.sql",import.meta.url),"utf8");
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);assert.match(sql,/REVOKE ALL ON FUNCTION public\.tla_v72_create_bundle\(jsonb,text,jsonb,uuid,jsonb\) FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/q:=public\.tla_v71_create_bundle/);
});
