import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {inflateSync} from "node:zlib";
import {EXTRA_PRODUCTS} from "../app/branding/studio/pro/collectionData.ts";

const file=p=>readFileSync(new URL("../public"+p,import.meta.url));
const hash=b=>createHash("sha256").update(b).digest("hex");

function decodePNG(data){
  assert.equal(data.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
  const w=data.readUInt32BE(16),h=data.readUInt32BE(20),channels={0:1,2:3,6:4}[data[25]];
  assert.ok(channels);assert.equal(data[24],8);assert.equal(data[28],0);
  const idat=[];for(let p=8;p<data.length;){const len=data.readUInt32BE(p);if(data.toString("ascii",p+4,p+8)==="IDAT")idat.push(data.subarray(p+8,p+8+len));p+=len+12;}
  const raw=inflateSync(Buffer.concat(idat)),stride=w*channels,out=new Uint8Array(stride*h);
  const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
  assert.equal(raw.length,(stride+1)*h);
  for(let y=0;y<h;y++){
    const start=y*(stride+1),filter=raw[start];assert.ok(filter<=4);
    for(let x=0;x<stride;x++){
      const i=y*stride+x,a=x>=channels?out[i-channels]:0,b=y?out[i-stride]:0,c=x>=channels&&y?out[i-stride-channels]:0;
      const delta=filter===1?a:filter===2?b:filter===3?Math.floor((a+b)/2):filter===4?paeth(a,b,c):0;
      out[i]=(raw[start+1+x]+delta)&255;
    }
  }
  return {w,h,channels,out};
}
function jpegDimensions(data){
  assert.equal(data.readUInt16BE(0),0xffd8);
  for(let p=2;p<data.length;){
    assert.equal(data[p++],255);while(data[p]===255)p++;
    const marker=data[p++],len=data.readUInt16BE(p);
    if([0xc0,0xc1,0xc2].includes(marker))return [data.readUInt16BE(p+5),data.readUInt16BE(p+3)];
    p+=len;
  }
  throw Error("Missing JPEG frame");
}

test("six unique products have matching scenes, sides, size options and valid zones",()=>{
  assert.equal(EXTRA_PRODUCTS.length,6);
  assert.equal(new Set(EXTRA_PRODUCTS.map(p=>p.id)).size,6);
  for(const p of EXTRA_PRODUCTS){
    assert.ok(p.scenes.heritage.sizes.length>0);
    assert.equal(p.scenes.heritage.sizes.includes("One Size"),p.group==="Accessories");
    for(const s of ["front","back"]){
      const h=p.scenes.heritage.views[s],f=p.scenes.flat.views[s],a=h.area;
      assert.deepEqual(h.area,f.area);assert.equal(h.mask,f.mask);assert.notEqual(h.image,f.image);
      assert.ok(a.x>=0&&a.y>=0&&a.width>0&&a.height>0&&a.x+a.width<=100&&a.y+a.height<=100);
    }
  }
});
for(const product of EXTRA_PRODUCTS)test(product.label+": both views, exact silhouette alpha, protected background and print zones",()=>{
  const h=product.scenes.heritage,f=product.scenes.flat;
  const hashes=[];
  for(const s of ["front","back"]){
    const scene=file(h.views[s].image),flat=decodePNG(file(f.views[s].image)),mask=decodePNG(file(h.views[s].mask));
    assert.deepEqual(jpegDimensions(scene),[h.width,h.height]);assert.deepEqual([flat.w,flat.h],[h.width,h.height]);assert.deepEqual([mask.w,mask.h],[h.width,h.height]);
    assert.equal(flat.channels,4);hashes.push(hash(scene),hash(file(h.views[s].mask)));
    const pixel=(x,y)=>mask.out[(y*mask.w+x)*mask.channels];
    let count=0;
    for(let i=0;i<mask.w*mask.h;i++){
      const value=mask.out[i*mask.channels];
      if(value!==flat.out[i*4+3])assert.fail("Silhouette mask differs from transparent garment at pixel "+i);
      if(value>0)count++;
    }
    assert.ok(count>mask.w*mask.h*.08&&count<mask.w*mask.h*.65);
    for(const [x,y] of [[20,20],[60,110],[1020,110],[20,1400],[1020,1400],[540,50]])assert.equal(pixel(x,y),0,"background must stay unmasked");
    const a=h.views[s].area;
    for(let y=Math.ceil(a.y*h.height/100);y<Math.floor((a.y+a.height)*h.height/100);y+=4)
      for(let x=Math.ceil(a.x*h.width/100);x<Math.floor((a.x+a.width)*h.width/100);x+=4)
        if(pixel(x,y)<250)assert.fail(`Print zone extends outside cloth: ${product.id}/${s} ${x},${y}`);
  }
  assert.notEqual(hashes[0],hashes[2]);assert.notEqual(hashes[1],hashes[3]);
});
