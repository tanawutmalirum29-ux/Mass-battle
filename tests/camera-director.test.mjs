import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const source=await readFile(fileURLToPath(new URL('../game/js/camera-director.js',import.meta.url)),'utf8');
const context=vm.createContext({});
vm.runInContext(source,context);
const {battleFilmBounds,battleFilmDistance,battleFilmShot,battleFilmPlan}
 =vm.runInContext('({battleFilmBounds,battleFilmDistance,battleFilmShot,battleFilmPlan})',context);
function battle(){
 return {n:4,alive:Uint8Array.from([1,1,1,1]),team:Uint8Array.from([0,0,1,1]),
  x:Float32Array.from([900,1000,3000,3100]),y:Float32Array.from([1240,1320,1300,1340]),
  type:Uint8Array.from([1,2,1,4]),angle:Float32Array.from([0,0,3.14,3.14]),
  initial:[2,2],count:[2,2],shots:{n:0},lastHit:-1,winner:null,time:0,hotX:2010,hotY:1320};
}
test('director bounds and horizontal vs portrait lens contain live armies',()=>{
 const b=battle(),bounds=battleFilmBounds(b);
 assert.ok(bounds.width>=2200&&bounds.height>=100);
 assert.equal(bounds.remaining,4);
 const landscape=battleFilmDistance(bounds,16/9);
 const portrait=battleFilmDistance(bounds,9/16);
 assert.ok(portrait>landscape,'portrait FOV is narrower: must move camera back');
 for(const aspect of [9/16,1,4/5,16/9]){
  for(const shot of ['establish','side','projectile','impact','ground','hero','aftermath']){
   const plan=battleFilmPlan(bounds,aspect,shot,b,0);
   for(const v of [...plan.target,plan.yaw,plan.pitch,plan.distance])assert.ok(Number.isFinite(v));
   assert.ok(plan.distance>=80&&plan.distance<=9800);
   assert.ok(plan.target[0]>=0&&plan.target[0]<=4000);
   assert.ok(plan.target[1]>=0&&plan.target[1]<=2600);
  }
 }
});
test('director chooses shot from the actual battle phase, with an eight-second shot hold',()=>{
 const b=battle();
 assert.equal(battleFilmBounds(b).phase,'opening');
 b.time=5;assert.equal(battleFilmBounds(b).phase,'approach');
 b.shots.n=8;assert.equal(battleFilmBounds(b).phase,'ranged');
 b.lastHit=6;b.time=7;assert.equal(battleFilmBounds(b).phase,'clash');
 assert.equal(battleFilmShot('clash',0),'impact');
 assert.equal(battleFilmShot('clash',7.99),'impact');
 assert.equal(battleFilmShot('clash',8),'side');
 assert.equal(battleFilmShot('clash',16),'ground');
 assert.equal(battleFilmShot('clash',24),'hero');
 b.alive[1]=0;b.alive[2]=0;b.alive[3]=0;
 assert.equal(battleFilmBounds(b).phase,'finale');
 b.winner=0;assert.equal(battleFilmBounds(b).phase,'aftermath');
 assert.equal(battleFilmShot('aftermath',100),'aftermath');
});
test('tracked soldier shot follows real position and yaw',()=>{
 const b=battle(),bounds=battleFilmBounds(b);
 const plan=battleFilmPlan(bounds,1,'hero',b,1);
 assert.equal(plan.target[0],1000);
 assert.equal(plan.target[1],1320);
 assert.ok(Math.abs(plan.yaw-Math.PI)<.001);
});


const {battleFilmInterest,battleFilmChooseShot,battleFilmCompose}=
 vm.runInContext('({battleFilmInterest,battleFilmChooseShot,battleFilmCompose})',context);
test('director localizes a live flank highlight instead of aiming permanently at map centre',()=>{
 const b=battle();b.time=8;b.lastHit=7.9;
 b.x=Float32Array.from([340,370,400,430]);
 b.y=Float32Array.from([410,460,440,490]);
 b.hotX=386;b.hotY=450;
 b.attack=Float32Array.from([.2,.6,0,.3]);b.flash=Float32Array.from([.4,0,.9,0]);
 b.fx={n:1,a:{x:Float32Array.from([389]),y:Float32Array.from([451]),life:Float32Array.from([.2]),kind:Uint8Array.from([2])}};
 const bounds=battleFilmBounds(b),interest=battleFilmInterest(b,bounds);
 assert.ok(interest.focus.x<1000&&interest.focus.y<1000);
 assert.ok(interest.intensity>0);
 const original=battleFilmPlan(bounds,9/16,'impact',b);
 const composed=battleFilmCompose(original,9/16,interest.focus,1);
 assert.ok(Math.abs(composed.target[0]-original.target[0])>1||
   Math.abs(composed.target[1]-original.target[1])>1,'thirds composition must offset the gaze');
 assert.equal(composed.distance,original.distance);
});
test('director enforces a real shot hold, finds a strong impact and avoids immediate repeats',()=>{
 const b=battle();b.time=9;b.lastHit=8.7;
 const bounds=battleFilmBounds(b);
 assert.equal(bounds.phase,'clash');
 const interest={intensity:48,impact:4,shots:1};
 assert.equal(battleFilmChooseShot(bounds,interest,'side',2,['impact']),'side','no visual jitter from a premature cut');
 const pick=battleFilmChooseShot(bounds,interest,'side',15,['impact']);
 assert.notEqual(pick,'side');
 assert.ok(['impact','ground','hero'].includes(pick),'a late combat cut should prioritize an action shot');
});
test('director balances shots for a quiet approach and uses real projectile activity',()=>{
 const b=battle();b.time=6;let bounds=battleFilmBounds(b);
 const distant=battleFilmChooseShot(bounds,{intensity:0,impact:0,shots:0},'establish',20,[]);
 assert.ok(['flank','side'].includes(distant));
 b.shots.n=35;bounds=battleFilmBounds(b);
 const ranged=battleFilmChooseShot(bounds,{intensity:8,impact:0,shots:35},'side',20,[]);
 assert.equal(ranged,'projectile');
});

test('portrait establishing shot is closer and lower; explicit overhead and landscape are unchanged',()=>{
  const b=battle();
  b.x=Float32Array.from([1760,1860,2140,2240]);b.y=Float32Array.from([1220,1380,1220,1380]);
  b.type=Uint8Array.from([1,1,1,1]);
  const bounds=battleFilmBounds(b),aspect=9/16;
  const old=battleFilmPlan(bounds,aspect,'establish',b,-1,false);
  const now=battleFilmPlan(bounds,aspect,'establish',b);
  assert.equal(old.pitch,1.21);
  assert.equal(now.pitch,1.07);
  assert.ok(now.distance<=old.distance*.92,'portrait opening is noticeably closer');
  assert.ok(now.distance>=old.distance*.80-1e-6,'dolly is limited to 20 percent');
  for(const a of [1,16/9]){
    const p=battleFilmPlan(bounds,a,'establish',b);
    assert.equal(p.pitch,1.21);assert.equal(p.distance,battleFilmDistance(bounds,a)*1.02);
  }
  assert.equal(battleFilmPlan(bounds,aspect,'aftermath',b).pitch,1.21);
});

test('tilted portrait overview retains padded formations and giant height inside the perspective frame',()=>{
  const b=battle();
  for(const positions of [
    [[1750,2250,1750,2250],[1200,1200,1400,1400]],
    [[600,3400,600,3400],[300,300,2300,2300]],
    [[1950,2050,1980,2020],[420,420,2180,2180]]
  ]){
    b.x=Float32Array.from(positions[0]);b.y=Float32Array.from(positions[1]);
    const bounds=battleFilmBounds(b);
    for(const aspect of [9/16,4/5]){
      const p=battleFilmPlan(bounds,aspect,'establish',b);
      const cy=Math.cos(p.yaw),sy=Math.sin(p.yaw),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch);
      const pad=Math.max(0,bounds.modelRadius*3-20)+4;
      for(const x of [bounds.x0-pad,bounds.x1+pad])
        for(const y of [bounds.y0-pad,bounds.y1+pad])
          for(const z of [0,bounds.modelRadius*4.6]){
            const dx=x-p.target[0],dy=y-p.target[1],dz=z-p.target[2],along=dx*cy+dy*sy;
            const depth=p.distance-along*cp-dz*sp;
            const ndcX=(-dx*sy+dy*cy)/(depth*Math.tan(Math.PI/6)*aspect);
            const ndcY=(-along*sp+dz*cp)/(depth*Math.tan(Math.PI/6));
            assert.ok(depth>0&&Math.abs(ndcX)<=.880001&&Math.abs(ndcY)<=.880001,
              'all padded corners stay in the safe portrait frame');
          }
    }
  }
});
