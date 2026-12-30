import test from "node:test";
import assert from "node:assert/strict";
import {addLayer,blankDesign,commit,initialHistory,MAX_LAYERS,HISTORY_LIMIT,moveLayer,placement,positionInArea,redo,removeLayer,replacePresent,undo,updateLayer} from "../app/branding/studio/pro/designState.ts";

const text=id=>({id,kind:"text",label:"Text",style:{text:id,font:"sans-serif",ink:"#000000",bold:true},...placement("center")});
test("Layer addition is independent on front and back; snapshots immutable",()=>{
  const original=blankDesign(),front=addLayer(original,"front",text("f")),both=addLayer(front,"back",text("b"));
  assert.equal(original.front.length,0);
  assert.deepEqual(both.front.map(l=>l.id),["f"]);
  assert.deepEqual(both.back.map(l=>l.id),["b"]);
  assert.equal(front.back.length,0);
});
test("Layer ordering, deletion and edits preserve unaffected side",()=>{
  let d=blankDesign();for(const l of ["A","B","C"])d=addLayer(d,"front",text(l));
  d=addLayer(d,"back",text("back"));
  const raised=moveLayer(d,"front","A",1);
  assert.deepEqual(raised.front.map(l=>l.id),["B","A","C"]);
  assert.strictEqual(raised.back,d.back);
  const edited=updateLayer(raised,"front","A",l=>({...l,scale:25}));
  assert.equal(edited.front[1].scale,25);
  assert.notEqual(raised.front[1].scale,25);
  const removed=removeLayer(edited,"front","B");
  assert.deepEqual(removed.front.map(l=>l.id),["A","C"]);
  assert.equal(d.front.length,3);
});
test("History undo redo and clearing divergent redo",()=>{
  const base=blankDesign(),added=addLayer(base,"front",text("one")),colored={...added,color:"#172554"};
  const h=commit(commit(initialHistory(base),added),colored);
  const back=undo(h);assert.strictEqual(back.present,added);
  assert.strictEqual(redo(back).present,colored);
  const diverged=commit(back,{...added,color:"#DC2626"});assert.equal(diverged.future.length,0);
});
test("Drag records one undo step even after repeated moves",()=>{
  let h=initialHistory(addLayer(blankDesign(),"front",text("one")));
  const begin=h.present;
  h=commit(h,updateLayer(h.present,"front","one",l=>({...l,x:.6})));
  for(let i=0;i<6;i++)h=replacePresent(h,updateLayer(h.present,"front","one",l=>({...l,x:.6+i/100})));
  assert.equal(h.past.length,1);assert.strictEqual(undo(h).present,begin);
});
test("Layer and history capacity capped",()=>{
  let design=blankDesign();
  for(let i=0;i<MAX_LAYERS+3;i++)design=addLayer(design,"front",text("L"+i));
  assert.equal(design.front.length,MAX_LAYERS);
  let h=initialHistory(0);
  for(let i=1;i<HISTORY_LIMIT+8;i++)h=commit(h,i);
  assert.equal(h.past.length,HISTORY_LIMIT);
});
test("Preset positions remain inside both scene print areas",()=>{
  const a={x:28,y:28,width:44,height:53},b={x:30,y:25,width:40,height:45};
  for(const p of ["center","left","right","full","upper"]){
    const t=placement(p);
    for(const area of [a,b]){
      const pos=positionInArea(t.x,t.y,area);
      assert.ok(pos.x>=area.x&&pos.x<=area.x+area.width);
      assert.ok(pos.y>=area.y&&pos.y<=area.y+area.height);
    }
  }
  assert.ok(placement("left").x>placement("right").x);
  assert.deepEqual(positionInArea(-3,9,a),{x:28,y:81});
});
