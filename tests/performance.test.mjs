import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const load=name=>readFileSync(new URL('../game/js/'+name+'.js',import.meta.url),'utf8');
test('statistics separate callback and new-picture rates and unavailable timings',()=>{
  const c=vm.createContext({performance:{now:()=>0}});vm.runInContext(load('performance'),c);
  const s=c.massPerf.summarize([{interval:16,cpu:4,phases:{render:2},counts:{canvasRebuild:1}},{interval:34,cpu:12,phases:{render:5},counts:{canvasCached:1}},{interval:60,cpu:22,phases:{render:10},counts:{frozenCopy:1}}]);
  assert.equal(s.samples,3);assert.equal(s.interval.p95,60);assert.equal(s.slowFrames,2);assert.equal(s.longFrames,1);
  assert.ok(Math.abs(s.callbackFps-3000/110)<1e-9);assert.ok(Math.abs(s.pictureFps-1000/110)<1e-9);
  assert.equal(c.massPerf.stats([null,NaN,-1]),null);assert.equal(c.massPerf.summarize([]).callbackFps,null);
});
test('conservative static bounds reject only blocks wholly outside the viewing frustum',()=>{
  const c=vm.createContext({});vm.runInContext(load('story-stage'),c);
  const out=vm.runInContext(`(() => {
    const data=[1,2,-5,0,0,1,1,1,1,2,3,-4,0,0,1,1,1,1,0,1,-6,0,0,1,1,1,1];
    const b=storySoftwareBounds(data)[0],view=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
    return [b.every(Number.isFinite),storySoftwareBlockOutside(b,view,.1,1,1),storySoftwareBlockOutside([100,0,-5,1],view,.1,1,1),storySoftwareBlockOutside([5.5,0,-5,1],view,.1,1,1),storySoftwareBlockOutside([0,0,2,.1],view,.1,1,1)];
  })()`,c);
  assert.deepEqual(Array.from(out),[true,false,true,false,true]);
});
