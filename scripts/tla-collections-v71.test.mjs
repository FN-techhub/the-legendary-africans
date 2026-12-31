import test from "node:test";
import assert from "node:assert/strict";
import {COLLECTIONS,ITEMS,STUDIO_ITEMS,addItems,buildBundle,MAX_BUNDLE_LINES} from "../app/branding/collections/catalog.ts";
import {readFileSync} from "node:fs";
const contact={name:"Internal test",email:"test@example.org",phone:"0700000000",notes:"Internal bundle test"};
test("eight unique collections and all packages reference available items",()=>{
 assert.equal(COLLECTIONS.length,8);assert.equal(new Set(COLLECTIONS.map(c=>c.id)).size,8);
 for(const c of COLLECTIONS){assert.equal(new Set(c.items).size,c.items.length);for(const i of c.items)assert.ok(ITEMS[i]);for(const p of c.packages)for(const i of p.items)assert.ok(c.items.includes(i),c.id+" "+i);}
 assert.ok(COLLECTIONS.find(c=>c.id==="schools").items.includes("vehicle"));
 assert.ok(COLLECTIONS.find(c=>c.id==="schools").items.includes("varsity"));
 assert.equal(STUDIO_ITEMS.length,15);assert.ok(STUDIO_ITEMS.includes("varsity"));assert.ok(STUDIO_ITEMS.includes("sweater"));
});
test("packages and individual selections deduplicate without resetting quantities or specs",()=>{
 const initial=[{item:"pen",quantity:75,spec:"Gold branding"}];
 assert.deepEqual(addItems(initial,["pen","book","book"]),[...initial,{item:"book",quantity:1,spec:""}]);
 assert.equal(initial.length,1);
 assert.equal(addItems([],Object.keys(ITEMS)).length,MAX_BUNDLE_LINES);
});
test("collection basket validates and creates a single consolidated request",()=>{
 const value=buildBundle({collection:"schools",contact,lines:[{item:"uniform",quantity:20,spec:"Navy sizes pending"},{item:"book",quantity:100,spec:"A4"},{"item":"varsity","quantity":4,"spec":"Embroidered"}]});
 assert.equal(value.request.quantity,"124");assert.equal(value.request.status,"new");assert.equal(value.request.service_type,"Schools & institutions");assert.equal(value.lines.length,3);assert.match(value.request.details,/College \/ varsity jacket × 4/);
});
test("reject cross-collection items, unknown IDs, duplicates, bad quantities and invalid contacts",()=>{
 const base={collection:"schools",contact,lines:[{item:"uniform",quantity:20,spec:""}]};
 for(const lines of [[{item:"candle",quantity:1,spec:""}],[{item:"__proto__",quantity:1,spec:""}],[{item:"uniform",quantity:0,spec:""}],[{item:"uniform",quantity:1.5,spec:""}],[{item:"uniform",quantity:10001,spec:""}],[...base.lines,...base.lines],[{item:"uniform",quantity:9999,spec:""},{item:"book",quantity:2,spec:""}],[]])assert.throws(()=>buildBundle({...base,lines}));
 assert.throws(()=>buildBundle({...base,contact:{...contact,email:"bad"}}));
});
test("bundle storage is admin-readable, not publicly writable; no price or payment accepted",()=>{
 const sql=readFileSync(new URL("../supabase/manual/tla_v71_collections.sql",import.meta.url),"utf8");
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);assert.match(sql,/REVOKE ALL ON FUNCTION public\.tla_v71_create_bundle\(jsonb,text,jsonb\) FROM PUBLIC,anon,authenticated/);
 const v=buildBundle({collection:"schools",contact,lines:[{item:"pen",quantity:10,spec:"",price:1}],status:"quoted",total:1});
 assert.equal(v.request.status,"new");assert.equal("price" in v.lines[0],false);
});
