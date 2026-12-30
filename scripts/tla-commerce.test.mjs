import test from "node:test";
import assert from "node:assert/strict";
import {blankOrder,moneyMinor,orderSummary,formatKES,escapeHTML} from "../app/branding/studio/pro/commerceModel.ts";
import {validateProject,pngDimensions} from "../app/branding/studio/pro/projectFormat.ts";
const catalog=[{id:"tshirt",sizes:["M","L"]},{id:"cap",sizes:["One Size"]}];
const order=()=>({...blankOrder(),quantities:{M:10,L:15},frontMethod:"DTF transfer",backMethod:"Screen printing",garmentRate:"350.25",frontRate:"120.10",backRate:"80.05",setupRate:"500"});
test("money uses integer minor units and rejects malformed rates",()=>{
  assert.equal(moneyMinor("350.25"),35025);assert.equal(moneyMinor("0"),0);assert.equal(moneyMinor("1.1"),110);
  for(const s of ["","-1","1e3","1.001","NaN"," 10","10000000","1."])assert.equal(moneyMinor(s),null);
  assert.match(formatKES(10025),/^KES 100\.25$/);
});
test("bulk count and front/back plus one-time setup totals reconcile",()=>{
  const s=orderSummary(order(),catalog[0].sizes,true,true);
  assert.equal(s.quantity,25);assert.deepEqual(s.rows,[{size:"M",quantity:10},{size:"L",quantity:15}]);
  assert.deepEqual(s.estimate,{garment:875625,front:300250,back:200125,setup:50000,total:1426000});
});
test("blank side excludes its printing charges",()=>{
  const s=orderSummary(order(),catalog[0].sizes,true,false);
  assert.equal(s.estimate.back,0);assert.equal(s.estimate.total,1225875);
});
test("missing rates or method never invent a price",()=>{
  assert.equal(orderSummary({...order(),garmentRate:""},catalog[0].sizes,true,true).estimate,null);
  assert.equal(orderSummary({...order(),frontMethod:"To be confirmed"},catalog[0].sizes,true,true).estimate,null);
  assert.equal(orderSummary(blankOrder(),catalog[0].sizes,false,false).estimate,null);
});
test("reject invalid quantities and product sizes; total limit enforced",()=>{
  for(const quantities of [{M:-1},{M:1.5},{M:10001},{XL:1},{M:NaN}])assert.throws(()=>orderSummary({...order(),quantities},catalog[0].sizes,true,true));
  assert.equal(orderSummary({...order(),quantities:{M:6000,L:5000}},catalog[0].sizes,true,true).validQuantity,false);
  assert.equal(orderSummary({...order(),quantities:{"One Size":7}},catalog[1].sizes,true,false).quantity,7);
});
const layer=(id)=>({id,label:"Text",kind:"text",style:{text:"TLA",font:"sans-serif",ink:"#FFFFFF",bold:true},x:.5,y:.3,scale:55,rotation:0,opacity:100});
const project=()=>({format:"TLA-Heritage",version:1,name:"Test design",productId:"tshirt",size:"M",background:"heritage",design:{color:"#171717",front:[layer("a")],back:[layer("b")]},order:order()});
test("project round trip retains independent sides, metadata and order",()=>{
  const input=project();assert.deepEqual(validateProject(JSON.parse(JSON.stringify(input)),catalog),input);
});
test("unsafe or incompatible project input is rejected",()=>{
  for(const change of [
    p=>p.version=99,p=>p.productId="missing",p=>p.size="XL",p=>p.background="https://example.com",p=>p.design.color="evil",
    p=>p.design.back[0].id="a",p=>p.design.front[0].scale=101,p=>p.design.front[0].style.font="url(x)",
    p=>p.design.front[0]={...p.design.front[0],kind:"image",png:"data:image/svg+xml;base64,AAAA"},
    p=>p.order.quantities.XL=1,p=>p.order.frontRate="-1",p=>p.order.backMethod="unknown",p=>p.design.front=Array.from({length:9},(_,i)=>layer("x"+i))
  ]){const p=project();change(p);assert.throws(()=>validateProject(p,catalog));}
});
test("HTML quote escapes user-provided names",()=>assert.equal(escapeHTML('<script>&"\''),"&lt;script&gt;&amp;&quot;&#39;"));

test("PNG headers limit dimensions before artwork decode",()=>{
  const header=Buffer.alloc(27);Buffer.from("89504e470d0a1a0a","hex").copy(header);header.writeUInt32BE(13,8);header.write("IHDR",12);header.writeUInt32BE(400,16);header.writeUInt32BE(300,20);
  const data=()=>"data:image/png;base64,"+header.toString("base64");
  assert.deepEqual(pngDimensions(data()),{w:400,h:300});
  header.writeUInt32BE(50000,16);assert.throws(()=>pngDimensions(data()));
  assert.throws(()=>pngDimensions("data:image/png;base64,AAAA"));
});
