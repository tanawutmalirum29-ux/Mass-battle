import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=['engine.js','story.js'].map(f=>readFileSync(new URL('../game/js/'+f,import.meta.url),'utf8')).join('\n');
const context=vm.createContext({});
vm.runInContext(source+'\nglobalThis.storyTest={Battle,setupDeathGate,DT};',context);
const {Battle,setupDeathGate,DT}=context.storyTest;
function make(options={},seed=42){const b=new Battle();b.seed=seed;setupDeathGate(b,options);return b;}
test('Death Gate deploys exactly 14 heroes and a bounded seeded wave roster',()=>{
  const b=make({total:220,initial:180});const m=b.story;
  assert.equal(b.count[0],14);assert.equal(b.count[1],180);
  assert.equal(m.knights.length,12);assert.equal(b.type[m.giant],4);assert.equal(b.type[m.mage],5);
  for(let i=0;i<70;i++)b.step();
  assert.equal(m.spawned,220);assert.equal(b.n,234);
});
test('mage death loses the objective even if the giant and knights survive',()=>{
  const b=make();const m=b.story;
  b.hit(m.mage,10000,0,0,0,1);b.step();
  assert.equal(b.winner,1);assert.equal(b.reason,'MageFallen');assert.equal(b.alive[m.giant],1);
});
test('completed seals persist after interruption and victory leaves spawned enemies alive',()=>{
  const b=make({total:1,initial:1,sealSeconds:.1});const m=b.story;
  b.x[m.mage]=m.altar.x;b.y[m.mage]=m.altar.y;
  m.afterTick(b,.1);assert.equal(m.rings,1);
  m.onHit(b,m.mage);m.afterTick(b,.05);assert.equal(m.rings,1);assert.equal(m.progress,0);
  b.time=m.interruptedUntil+.01;m.afterTick(b,.1);m.afterTick(b,.1);
  assert.equal(m.rings,3);assert.equal(b.winner,0);assert.equal(m.closed,true);assert.equal(b.count[1],1);
});
test('giant loss alone is not defeat; stone obstacles resolve real unit overlap',()=>{
  const b=make({total:1,initial:1});const m=b.story;
  b.hit(m.giant,10000,0,0,0,1);m.afterTick(b,DT);assert.equal(b.winner,null);
  const o=m.obstacles[0];b.x[m.mage]=o.x;b.y[m.mage]=o.y;m.resolveObstacles(b,m.mage,6.5);
  assert.ok(Math.hypot(b.x[m.mage]-o.x,b.y[m.mage]-o.y)>=o.r+6.49);
});
test('same seed reproduces objective, waves, narrative events and unit health',()=>{
  const options={total:240,initial:80,sealSeconds:2,timeLimit:25};
  const a=make(options,81),b=make(options,81);
  for(let i=0;i<800&&a.winner===null;i++){a.step();b.step();if(i%3===0)b.story.cameraCue(b);}
  assert.equal(a.winner,b.winner);assert.notEqual(a.winner,null);
  assert.equal(a.tick,b.tick);assert.equal(a.story.spawned,b.story.spawned);
  assert.equal(a.story.rings,b.story.rings);
  assert.equal(JSON.stringify(a.story.events),JSON.stringify(b.story.events));
  assert.deepEqual(Array.from(a.hp.slice(0,a.n)),Array.from(b.hp.slice(0,b.n)));
  a.reset();assert.equal(a.story,null);
});
