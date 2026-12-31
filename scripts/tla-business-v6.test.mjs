import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {calculatePrice,cents,previewBytes,PRODUCTS_V6,MAX_PREVIEW_BYTES} from "../app/branding/studio/pro/businessModel.ts";
const rate={product:PRODUCTS_V6[0],garment:50000,dtf:15000,screen:10000,embroidery:20000,heat:12000,setup:50000,bulk_min:20,discount_bps:1000};
test("rates use exact minor units, zero is explicit and invalid inputs fail",()=>{
 assert.equal(cents("123.45"),12345);assert.equal(cents("0"),0);
 for(const v of ["","-1","1.999","1e2","1000001"])assert.throws(()=>cents(v));
});
test("bulk discounts apply only to garments and both printed sides, not setup",()=>{
 assert.deepEqual(calculatePrice(rate,20,"DTF transfer","Screen printing"),{garment:1000000,front_total:300000,back_total:200000,setup:50000,discount:150000,total:1400000});
 assert.equal(calculatePrice(rate,19,"DTF transfer","Screen printing").discount,0);
});
test("blank sides incur no printing; blank garments incur no branding setup",()=>{
 assert.equal(calculatePrice(rate,10,"Unbranded","Unbranded").total,500000);
 assert.equal(calculatePrice(rate,10,"Unbranded","Embroidery").front_total,0);
});
test("unknown product, unconfirmed method and invalid quantities reject",()=>{
 for(const q of [0,10001,0.5])assert.throws(()=>calculatePrice(rate,q,"Unbranded","Unbranded"));
 assert.throws(()=>calculatePrice(rate,1,"To be confirmed","Unbranded"));
 assert.throws(()=>calculatePrice({...rate,product:"unknown"},1,"Unbranded","Unbranded"));
 assert.throws(()=>calculatePrice({...rate,discount_bps:10001},1,"Unbranded","Unbranded"));
});
test("large permitted quotes still round in integer cents",()=>{
 const big={...rate,garment:100000000,dtf:100000000,screen:100000000,setup:100000000,discount_bps:9999};
 const p=calculatePrice(big,10000,"DTF transfer","Screen printing");
 assert.equal(p.discount,2999700000000);assert.equal(p.total,400000000);
});
test("JPEG header accepts only bounded expected thumbnail shape",()=>{
 const header=Buffer.from([255,216,255,192,0,11,8,2,22,1,144,1,1,17,0,255,217]);
 const data="data:image/jpeg;base64,"+header.toString("base64");
 assert.equal(previewBytes(data).length,header.length);
 assert.throws(()=>previewBytes("data:text/html;base64,AAAA"));
 const wrong=Buffer.from(header);wrong[10]=0;assert.throws(()=>previewBytes("data:image/jpeg;base64,"+wrong.toString("base64")));
 assert.throws(()=>previewBytes("data:image/jpeg;base64,"+"A".repeat(MAX_PREVIEW_BYTES*2)));
});
test("SQL guards private storage, server RPCs, snapshots and stale rates",()=>{
 const sql=readFileSync(new URL("../supabase/manual/tla_v6_business.sql",import.meta.url),"utf8");
 assert.match(sql,/false,2500000/);assert.match(sql,/AS RESTRICTIVE FOR SELECT TO anon/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.tla_v6_create_request\(jsonb,jsonb,uuid,boolean\) FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/IF NOT public\.tla_is_admin\(\)/);assert.match(sql,/p_expected_total IS DISTINCT FROM t/);
 assert.match(sql,/quote_id bigint PRIMARY KEY/);assert.match(sql,/COMMIT;/);
});
