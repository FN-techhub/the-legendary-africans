import test from "node:test";
import assert from "node:assert/strict";
import {buildQuoteRequest} from "../app/branding/studio/pro/quoteRequest.ts";
const contact={name:"Sample Client",email:"sample@example.com",phone:"+254700000000",notes:"Test request"};
const order={product:"Polo shirt",color:"#FFFFFF",designName:"Example",sizes:[{size:"M",quantity:10},{size:"L",quantity:15}],frontMethod:"DTF transfer",backMethod:"Unbranded"};
test("request uses existing schema, totals size breakdown, leaves pricing pending",()=>{
 const r=buildQuoteRequest({...contact,price:1,status:"approved"},{...order,price:1});
 assert.equal(r.quantity,"25");assert.equal(r.status,"new");assert.match(r.details,/M × 10, L × 15/);
 assert.match(r.details,/Pricing and artwork approval pending/);assert.equal(Object.hasOwn(r,"price"),false);assert.equal(Object.hasOwn(r,"payment_status"),false);
});
test("reject missing contact, excessive notes and invalid units",()=>{
 for(const bad of [{name:" "},{email:"bad"},{phone:"abc"},{notes:"x".repeat(1001)}])assert.throws(()=>buildQuoteRequest({...contact,...bad},order));
 for(const sizes of [[],[{size:"M",quantity:-1}],[{size:"M",quantity:10001}],[{size:"M",quantity:1.5}],[{size:"M",quantity:1},{size:"M",quantity:1}],[{size:"M",quantity:6000},{size:"L",quantity:6000}]])assert.throws(()=>buildQuoteRequest(contact,{...order,sizes}));
});
test("reject invalid color and printing method",()=>{
 assert.throws(()=>buildQuoteRequest(contact,{...order,color:"red"}));assert.throws(()=>buildQuoteRequest(contact,{...order,frontMethod:"unknown"}));
});
