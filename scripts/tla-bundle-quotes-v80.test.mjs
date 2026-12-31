import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {bundleCents,calculateBundleQuote} from "../app/admin/branding/bundleQuoteModel.ts";
import {bundleDocument} from "../app/admin/branding/bundleQuoteDocument.ts";
const source=[{item:"sweater",quantity:3,spec:"Blue & <crest>",studioColor:"#2563EB"},{item:"trousers",quantity:2,spec:"Grey"}];
const prices=[{item:"sweater",label:"Embroidered school sweater",method:"Embroidery",unit:80000,branding:15000,setup:10000,discount:5000},{item:"trousers",label:"School trousers",method:"Unbranded",unit:60000,branding:0,setup:0,discount:0}];
const terms={packageDiscount:10000,delivery:20000,tax:0,leadDays:14,validDays:30,notes:"Customer approval required"};
test("manual KES input is exact, explicit and bounded",()=>{
 assert.equal(bundleCents("0"),0);assert.equal(bundleCents("123.45"),12345);assert.equal(bundleCents("0.01"),1);
 for(const x of ["","-1","1.001","1e3","1000001","1,000"])assert.throws(()=>bundleCents(x));
});
test("multi-product totals and discount allocation reconcile to SQL test vector",()=>{
 const {lines,totals}=calculateBundleQuote(source,prices,terms);
 assert.equal(lines[0].total,290000);assert.equal(lines[1].total,120000);
 assert.deepEqual(totals,{merchandise:360000,branding:45000,setup:10000,lineDiscount:5000,packageDiscount:10000,delivery:20000,tax:0,total:420000});
});
test("every canonical item must be priced exactly once",()=>{
 assert.throws(()=>calculateBundleQuote(source,[prices[0]],terms));assert.throws(()=>calculateBundleQuote(source,[prices[0],prices[0]],terms));
 assert.throws(()=>calculateBundleQuote(source,[prices[0],{...prices[1],item:"cap"}],terms));
 assert.equal(calculateBundleQuote(source,[{...prices[0],quantity:100},prices[1]],terms).lines[0].source.quantity,3);
});
test("reject invalid amounts, quantities, methods, discounts and terms",()=>{
 for(const patch of [{unit:-1},{unit:0.1},{discount:500000},{method:""},{unit:100000001}])assert.throws(()=>calculateBundleQuote(source,[{...prices[0],...patch},prices[1]],terms));
 assert.throws(()=>calculateBundleQuote(source,[prices[0],{...prices[1],branding:1}],terms));
 assert.throws(()=>calculateBundleQuote(source,prices,{...terms,packageDiscount:500000}));
 assert.throws(()=>calculateBundleQuote(source,prices,{...terms,leadDays:0}));
 assert.throws(()=>calculateBundleQuote([{...source[0],quantity:10001},source[1]],prices,terms));
});
test("print output escapes untrusted text, rejects non-JPEG image URLs, no active external content",()=>{
 const s=calculateBundleQuote(source,prices,terms);
 const q={quote_id:10,issued_at:"2026-12-31T09:00:00Z",collection:"schools",customer:{name:"<script>alert(1)</script>",email:"test@example.org",phone:""},lines:s.lines,terms,totals:s.totals,total:s.totals.total};
 const html=bundleDocument(q,"Schools & institutions",[{item:"sweater",side:"front",data:"javascript:alert(1)"},{item:"sweater",side:"back",data:"data:image/jpeg;base64,AAAA"}]);
 assert.match(html,/TLA-C-10/);assert.match(html,/4,200\.00/);assert.match(html,/&lt;script&gt;/);assert.match(html,/&lt;crest&gt;/);assert.doesNotMatch(html,/<script>|javascript:alert/);assert.match(html,/img-src data:/);
});
test("SQL uses explicit admin check, source lock, private RLS and atomic quote issue",()=>{
 const sql=readFileSync(new URL("../supabase/manual/tla_v80_bundle_quotes.sql",import.meta.url),"utf8");
 assert.match(sql,/tla_is_admin\(\) IS DISTINCT FROM true/);assert.match(sql,/FOR UPDATE/);assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/total IS DISTINCT FROM p_expected_total/);assert.match(sql,/GRANT SELECT ON public.tla_issued_bundle_quotes TO authenticated/);
 assert.match(sql,/CREATE TRIGGER tla_v80_bundle_status/);
 assert.doesNotMatch(sql,/GRANT (INSERT|UPDATE|DELETE) ON public.tla_issued_bundle_quotes/);
});
