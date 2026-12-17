import test from "node:test";
import assert from "node:assert/strict";
import {importProbes} from "./probes.mjs";
import {compare} from "./replay.mjs";
const trace = (n=18)=>({schema:"compute-lab.probes.v1",source:"lan",
  probes:Array.from({length:n},()=>({ethernet:0,wifi:4,relay:null}))});
test("six-round windows preserve misses, expose trailing samples and sub-ms floor",()=>{
  const data=trace(20);
  data.probes[7].wifi=null;
  const r=importProbes(data);
  assert.equal(r.windows.length,3);
  assert.equal(r.windows[1][1][1],161);
  assert.deepEqual(r.missing,[0,1]);
  assert.equal(r.zero,18);
  assert.equal(r.tail,2);
  assert.equal(compare(r.windows).find(p=>p.policy==="fixed").missPct,4.167);
});
test("reject an unconfigured path even if a partial final window has data",()=>{
  const data=trace(19);
  data.probes.slice(0,18).forEach(row=>row.wifi=null);
  assert.throws(()=>importProbes(data),/全失聯/);
});
test("reject malformed traces and invalid round counts",()=>{
  for(const input of [null,trace(17),trace(201),{...trace(),source:"unknown"},{...trace(),schema:"x"}])
    assert.throws(()=>importProbes(input));
  for(const v of [undefined,Infinity,-1,161,"1"]){
    const data=trace();
    data.probes.at(-1).relay=v;
    assert.throws(()=>importProbes(data));
  }
});
