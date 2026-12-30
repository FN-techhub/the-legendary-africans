import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {validHex,parseHex,shadeChannel,printChannel,centerInArea,artworkDimensions,defaultTransform,luminance} from "../app/branding/studio/renderMath.ts";

test("reject malformed HEX; parse canonical colours",()=>{
  assert.equal(validHex("#123ABC"),true);
  for(const value of ["#12","red","#GG0000","123456","#12345678"])assert.equal(validHex(value),false);
  assert.deepEqual(parseHex("#FF00a0"),[255,0,160]);
  assert.throws(()=>parseHex("red"));
});
test("fabric retains darker folds and brighter highlights",()=>{
  for(const channel of [0,30,130,255]){
    assert.ok(shadeChannel(channel,250)>=shadeChannel(channel,224));
    assert.ok(shadeChannel(channel,224)>=shadeChannel(channel,100));
    assert.ok(shadeChannel(channel,255)<=255);
  }
  assert.ok(shadeChannel(20,250)>shadeChannel(20,224));
  assert.ok(shadeChannel(255,100)<shadeChannel(255,224));
  assert.ok(Math.abs(luminance(100,100,100)-100)<1e-9);
});
test("ink opacity respects the underlying fabric and lighting",()=>{
  assert.equal(printChannel(255,45,0,150),45);
  assert.equal(printChannel(255,45,1,150),shadeChannel(255,150));
  assert.equal(printChannel(255,45,.5,150),Math.round((45+shadeChannel(255,150))/2));
});
const area={x:28,y:23,width:44,height:52};
test("artwork positions are constrained to print region",()=>{
  assert.deepEqual(centerInArea({x:-5,y:120},area),{x:28,y:75});
  assert.deepEqual(centerInArea({x:50,y:50},area),{x:50,y:50});
});
test("artwork fit preserves aspect and respects print area",()=>{
  const wide=artworkDimensions(800,200,100,area,887,887);
  assert.equal(wide.width/wide.height,4);
  assert.ok(wide.width<=887*.44);
  const tall=artworkDimensions(100,900,100,area,887,887);
  assert.ok(Math.abs(tall.height/tall.width-9)<1e-9);
  assert.ok(tall.height<=887*.52+1e-8);
  assert.throws(()=>artworkDimensions(0,10,50,area,887,887));
});
test("front and back transformations start independently",()=>{
  const front=defaultTransform(area),back=defaultTransform(area);
  front.x=33;
  assert.equal(back.x,50);
});
test("asset pair PNG dimensions and distinct views",()=>{
  const images={};
  for (const side of ["front","back"]) {
    for(const suffix of ["","-mask"]){
      const name=side+suffix+".png";
      const data=readFileSync(new URL("../public/garments-v2/oversized-tshirt/"+name,import.meta.url));
      assert.equal(data.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
      assert.equal(data.readUInt32BE(16),887);assert.equal(data.readUInt32BE(20),887);
      images[name]=createHash("sha256").update(data).digest("hex");
    }
  }
  assert.notEqual(images["front.png"],images["back.png"]);
  assert.notEqual(images["front-mask.png"],images["back-mask.png"]);
});

import {scenePixelChannel,sceneShadeChannel,remapPosition} from "../app/branding/studio/renderMath.ts";
import {inflateSync} from "node:zlib";

test("scene pixels outside the garment are exactly unchanged",()=>{
  for(let i=0;i<=255;i++){
    assert.equal(scenePixelChannel(i,0,210,0,255,1,false),i);
    assert.equal(scenePixelChannel(i,255,240,0,0,1,true),i);
  }
});
test("natural white with no ink reproduces original photo",()=>{
  for(let i=0;i<256;i++)assert.equal(scenePixelChannel(i,255,220,.7,0,0,true),i);
});
test("scene preserves shade and blends mask edge instead of tinting outside",()=>{
  assert.ok(sceneShadeChannel(20,250)>sceneShadeChannel(20,200));
  const full=scenePixelChannel(220,20,220,1,0,0,false);
  const half=scenePixelChannel(220,20,220,.5,0,0,false);
  assert.equal(half,Math.round((220+full)/2));
  assert.ok(full<half);
  assert.equal(scenePixelChannel(220,20,220,0,255,1,false),220);
});
test("scene switch preserves relative print placement",()=>{
  const source={x:20,y:30,width:50,height:40},target={x:28,y:23,width:44,height:58};
  assert.deepEqual(remapPosition({x:45,y:50},source,target),{x:50,y:52});
  const roundtrip=remapPosition(remapPosition({x:40,y:55},source,target),target,source);
  assert.ok(Math.abs(roundtrip.x-40)<1e-8&&Math.abs(roundtrip.y-55)<1e-8);
});

// Minimal, dependency-free 8-bit grayscale PNG decoder to inspect real mask pixels.
function decodeGrayPNG(data){
  const w=data.readUInt32BE(16),h=data.readUInt32BE(20);
  assert.equal(data[24],8);assert.equal(data[25],0);assert.equal(data[28],0);
  const idat=[];for(let p=8;p<data.length;){const len=data.readUInt32BE(p);const type=data.toString("ascii",p+4,p+8);if(type==="IDAT")idat.push(data.subarray(p+8,p+8+len));p+=len+12;}
  const raw=inflateSync(Buffer.concat(idat)),out=new Uint8Array(w*h);
  const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
  assert.equal(raw.length,h*(w+1));
  for(let y=0;y<h;y++){
    const filter=raw[y*(w+1)];
    assert.ok(filter<=4);
    for(let x=0;x<w;x++){
      const i=y*w+x,a=x?out[i-1]:0,b=y?out[i-w]:0,c=x&&y?out[i-w-1]:0;
      const delta=filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):filter===4?paeth(a,b,c):0;
      out[i]=(raw[y*(w+1)+1+x]+delta)&255;
    }
  }
  return {w,h,out};
}
test("Heritage masks protect hanger, basket, textile, planter and wall; cover print zones",()=>{
  const hashes={};
  for(const side of ["front","back"]){
    const image=readFileSync(new URL("../public/garments-v2/heritage-tshirt/"+side+".png",import.meta.url));
    const mask=readFileSync(new URL("../public/garments-v2/heritage-tshirt/"+side+"-mask.png",import.meta.url));
    const {w,h,out}=decodeGrayPNG(mask);
    assert.equal(w,1086);assert.equal(h,1448);
    assert.equal(image.readUInt32BE(16),w);assert.equal(image.readUInt32BE(20),h);
    for(const [x,y] of [[100,100],[548,170],[548,65],[80,1060],[1000,1200],[1030,100],[10,1400]])assert.equal(out[y*w+x],0,`${side}: background ${x},${y}`);
    for(const [x,y] of [[540,500],[540,900],[400,1200],[820,1000],[150,600],[920,600]])assert.equal(out[y*w+x],255,`${side}: cloth ${x},${y}`);
    const masked=out.reduce((a,p)=>a+(p>0?1:0),0);
    assert.ok(masked>nPixels(w,h)*.40&&masked<nPixels(w,h)*.65);
    hashes[side]=createHash("sha256").update(image).digest("hex");
  }
  assert.notEqual(hashes.front,hashes.back);
});
function nPixels(w,h){return w*h;}
