import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../game/js/story-stage.js',import.meta.url),'utf8');
const context=vm.createContext({});
vm.runInContext(source+'\nglobalThis.stageTest={StoryMesh,drawStorySetMotion,storyStageBannerPoint,storyStageAwningPoint,drawStoryTreeCrown,drawStoryMudSplash};',context);
const {StoryMesh,drawStorySetMotion,storyStageBannerPoint,storyStageAwningPoint,drawStoryTreeCrown,drawStoryMudSplash}=context.stageTest;
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

test('cloth edges and tree branch roots remain attached while their free surfaces move',()=>{
  for(let v=0;v<=1;v+=.25) {
    const first=storyStageBannerPoint(-9,-28,11.55,0,0,v);
    for(const time of [1.25,70,241,299.5])assert.ok(distance(first,storyStageBannerPoint(-9,-28,11.55,time,0,v))<1e-12);
  }
  assert.ok(distance(storyStageBannerPoint(-9,-28,11.55,0,1,.5),storyStageBannerPoint(-9,-28,11.55,1.25,1,.5))>.02,'flag tip should follow the breeze');
  for(const [u,v]of [[0,0],[1,0],[0,1],[1,1],[.5,0],[.5,1]]) {
    assert.ok(distance(storyStageAwningPoint(-25,-3,0,u,v),storyStageAwningPoint(-25,-3,5,u,v))<1e-12,'awning support edges must remain tied');
  }
  assert.ok(distance(storyStageAwningPoint(-25,-3,0,.5,.5),storyStageAwningPoint(-25,-3,5,.5,.5))>.001,'the supported canvas should billow between its edges');
  const roots=[];
  const recorder={cylinder(a){roots.push([...a]);},ellipsoid(){}};
  drawStoryTreeCrown(recorder,15,-3,4.4,1,0);
  drawStoryTreeCrown(recorder,15,-3,4.4,1,12);
  assert.deepEqual(roots.slice(0,4),roots.slice(4),'swaying branches remain connected to the fixed trunk');
});

test('wind and water have finite bounded geometry and repeat exactly after reverse seeking',()=>{
  const snapshot=time=>{const mesh=new StoryMesh();drawStorySetMotion(mesh,{time,gateOpen:time<200?1:.3});return mesh.data;};
  for(const time of [0,.001,52.999,53.334,194,211.4,241,300]) {
    const first=snapshot(time);
    assert.ok(first.length/27<4300,'environment motion must stay within its triangle budget');
    assert.ok(first.every(Number.isFinite),'no wind deformation may generate a non-finite point or normal');
    snapshot(300-time);
    assert.deepEqual(first,snapshot(time),'seek order must not change the same environment frame');
  }
  const time=241,epsilon=.0001;
  const first=storyStageBannerPoint(9,-28,11.55,time,.875,.67);
  const later=storyStageBannerPoint(9,-28,11.55,time+epsilon,.875,.67);
  assert.ok(distance(first,later)<.001,'cloth movement must be continuous between neighbouring timestamps');
});

test('software inspection draws exact subframes and refreshes edited props at the same time',()=>{
  let rendered=0;
  const paint={createLinearGradient:()=>({addColorStop(){}}),fillRect(){rendered++;},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){}};
  const c=vm.createContext({document:{createElement:()=>({width:0,height:0,getContext:()=>paint})},running:false});
  vm.runInContext(source+'\nglobalThis.paintFrame=drawStorySoftware;',c);
  const output={drawImage(){}},frame={time:1.01,portrait:true,sceneIndex:0,camera:{eye:[3,-5,2],target:[0,0,1],fov:46},actors:[]};
  c.paintFrame(output,frame,160,170);
  assert.equal(rendered,1);
  c.paintFrame(output,frame,160,170);
  assert.equal(rendered,1,'an identical paused frame should still reuse the cached image');
  c.paintFrame(output,{...frame,time:1.09},160,170);
  assert.equal(rendered,2,'a seek within the same tenth must draw the requested frame');
  c.paintFrame(output,frame,160,170);
  assert.equal(rendered,3,'seeking backward must not reuse the later subframe');
  c.paintFrame(output,{...frame,gateOpen:.5},160,170);
  assert.equal(rendered,4,'editing a prop at a frozen time must invalidate its cached image');
});


test('mud droplets remain small, low, localized, deterministic and expire before the cut',()=>{
  const base={x:-1.2,y:-61.85,z:.025,duration:.95,type:'mudSplash'};
  const render=age=>{const calls=[];drawStoryMudSplash({ellipsoid(...args){calls.push(args)}},{...base,age});return calls;};
  for(const age of [0,.10,.30,.48,.70,.90]){
    const rows=render(age);assert.ok(rows.length<=8);
    for(const [x,y,z,rx,ry,rz] of rows){
      assert.ok([x,y,z,rx,ry,rz].every(Number.isFinite));
      assert.ok(Math.hypot(x-base.x,y-base.y)<.41);
      assert.ok(z>=base.z && z+rz<.34);
      assert.ok(Math.max(rx,ry,rz)<.06);
    }
    render(.70);assert.deepEqual(render(age),rows);
  }
  assert.equal(render(-.01).length,0);
  assert.equal(render(.95).length,0);
});
