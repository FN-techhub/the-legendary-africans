import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {ITEMS,STUDIO_ITEMS,COLLECTIONS} from "../app/branding/collections/catalog.ts";
import {VISUAL_ITEMS,productImage} from "../app/branding/collections/collectionVisuals.ts";
import {artworkForStudio,markStalePreviews,canPreviewArtwork,hasPreviewPair} from "../app/branding/collections/collectionFlow.ts";
const logo=new File(["logo"],"logo.png",{type:"image/png"});
const newLogo=new File(["new logo"],"new.png",{type:"image/png"});
const shared=new File(["shared"],"brand.webp",{type:"image/webp"});
const pdf=new File(["PDF"],"brief.pdf",{type:"application/pdf"});
const att=(item,kind,file)=>({item,kind,file,name:file.name,type:file.type,size:file.size});
const files=[att("sweater","artwork",logo),att("shared","artwork",shared),att("sweater","artwork",pdf),att("sweater","reference",newLogo)];
test("all catalogue products have unique local image paths except custom product",()=>{
 assert.deepEqual([...VISUAL_ITEMS].sort(),Object.keys(ITEMS).filter(i=>i!=="custom").sort());
 assert.equal(productImage("custom"),null);
 for(const id of VISUAL_ITEMS){
  const buf=readFileSync(new URL("../public"+productImage(id),import.meta.url));
  assert.equal(buf.subarray(0,2).toString("hex"),"ffd8");assert.ok(buf.length>1000);
 }
 for(const c of COLLECTIONS)for(const i of c.items)assert.ok(productImage(i));
 assert.equal(STUDIO_ITEMS.length,15);
});
test("fresh sweater previews matching image artwork, shared only when opted in",()=>{
 assert.deepEqual(artworkForStudio(files,{item:"sweater"},false),[logo]);
 assert.deepEqual(artworkForStudio(files,{item:"sweater",useShared:true},false),[logo,shared]);
});
test("saved design reopening avoids duplicate layers; newly attached image is included",()=>{
 assert.deepEqual(artworkForStudio(files,{item:"sweater"},true),[]);
 assert.deepEqual(artworkForStudio(files,{item:"sweater"},true,[newLogo,pdf]),[newLogo]);
});
test("PDF remains a reference; live previews support PNG JPEG WebP",()=>{
 for(const mime of ["image/png","image/jpeg","image/webp"])assert.equal(canPreviewArtwork(mime),true);
 for(const mime of ["application/pdf","image/svg+xml",""])assert.equal(canPreviewArtwork(mime),false);
});
test("stale previews are targeted and deduplicated",()=>{
 const lines=[{item:"sweater",studioColor:"#FFFFFF",useShared:true},{item:"tee",studioColor:"#123456"},{item:"cap",useShared:true}];
 assert.deepEqual(markStalePreviews([],lines,"shared"),["sweater"]);
 assert.deepEqual(markStalePreviews(["sweater"],lines,"sweater"),["sweater"]);
 assert.deepEqual(markStalePreviews(["sweater"],lines,"tee"),["sweater","tee"]);
});
test("front and back preview pair must both exist exactly once",()=>{
 const front=att("sweater","front",logo),back=att("sweater","back",newLogo);
 assert.equal(hasPreviewPair([front,back],"sweater"),true);
 assert.equal(hasPreviewPair([front],"sweater"),false);
 assert.equal(hasPreviewPair([front,front,back],"sweater"),false);
});
