import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=['engine','story','character-motion','character-models'].map(name=>
  readFileSync(new URL('../game/js/'+name+'.js',import.meta.url),'utf8')).join('\n');
const {Battle,DT,TYPES,JOINT,JOINT_COUNT,FIGURE_CLIPS,FIGURE_GAITS,FIGURE_FALL_TIME,FIGURE_WINDUP,FIGURE_RECOVERY,
  FIGURE_IMPACT,FIGURE_RELEASE,makeFigureMesh,figurePose,figurePoint,figurePoseTable,
  figureFrame,figureTime,sampleFigure,figureHeading,setupDeathGate}=vm.runInNewContext(source+
  '\n;({Battle,DT,TYPES,JOINT,JOINT_COUNT,FIGURE_CLIPS,FIGURE_GAITS,FIGURE_FALL_TIME,FIGURE_WINDUP,FIGURE_RECOVERY,'+
  'FIGURE_IMPACT,FIGURE_RELEASE,makeFigureMesh,figurePose,figurePoint,figurePoseTable,'+
  'figureFrame,figureTime,sampleFigure,figureHeading,setupDeathGate})');
const close=(a,b)=>Math.abs(a-b)<1e-5;
const separation=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
test('all six battlefield walks plant a sole across successive baked poses',()=>{
  for(const [kind,gait] of FIGURE_GAITS.entries()){
    const sole=t=>{
      const foot=figurePose(kind,'walk',t)[JOINT.rightFoot];
      const p=figurePoint(foot,[.09,0,-.18]);
      return [p[0]+t*gait.stride,p[1],p[2]];
    };
    assert.ok(separation(sole(.1),sole(.2))<1e-6,TYPES[kind].name);
    assert.ok(sole(.1)[2]<.02);
    for(const level of [0,1,2]){
      const mesh=makeFigureMesh(kind,level),joints=Array.from(mesh.vertices).filter((_,i)=>i%8===7);
      assert.ok(joints.includes(JOINT.leftFoot)&&joints.includes(JOINT.rightFoot));
    }
  }
});
test('each miniature keeps its rig and equipment through all levels of detail',()=>{
  for(let k=0;k<TYPES.length;k++) {
    let previous=0;
    for(const level of [0,1,2]) {
      const mesh=makeFigureMesh(k,level),count=mesh.vertices.length/8,joints=new Set();
      assert.ok(mesh.indices.length>previous);previous=mesh.indices.length;
      assert.ok(count<65536&&mesh.indices.every(i=>i<count));
      assert.ok(mesh.vertices.every(Number.isFinite));
      for(let i=7;i<mesh.vertices.length;i+=8)joints.add(mesh.vertices[i]);
      for(const joint of [JOINT.chest,JOINT.head,JOINT.rightThigh,JOINT.leftThigh,JOINT.rightForearm,JOINT.leftForearm])assert.ok(joints.has(joint));
      if(k!==0)assert.ok(joints.has(JOINT.weapon));
      if(k===4) {
        const strike=figurePose(k,'attack',FIGURE_IMPACT)[JOINT.weapon];
        let sole=Infinity;
        for(let i=0;i<mesh.vertices.length;i+=8)if(mesh.vertices[i+7]===JOINT.weapon) {
          sole=Math.min(sole,figurePoint(strike,mesh.vertices.subarray(i,i+3))[2]);
        }
        assert.ok(sole>=-.01&&sole<.09,'the hammerhead contacts the floor at every detail level');
      }
    }
    const table=figurePoseTable(k);
    assert.ok(table.every(p=>p.length===JOINT_COUNT&&p.flat().every(Number.isFinite)));
    for(const clip of ['idle','walk','channel']) {
      const a=figurePose(k,clip,0).flat(),b=figurePose(k,clip,1).flat();
      assert.ok(a.every((v,i)=>close(v,b[i])),clip+' loops continuously');
    }
    const ready=figurePose(k,'attack',0), impact=figurePose(k,'attack',FIGURE_IMPACT);
    assert.ok(separation(figurePoint(ready[JOINT.rightHand],[0,0,0]),figurePoint(impact[JOINT.rightHand],[0,0,0]))>.29);
    const walk=figurePose(k,'walk',0);
    assert.ok(walk[JOINT.leftFoot][11]>walk[JOINT.rightFoot][11]+.10);
  }
});

test('a real strike selects the contact pose and recovery, then a fall retires the visual only',()=>{
  for(let k=0;k<TYPES.length;k++){
    const b=new Battle(),range=TYPES[k].kind?120:9;
    b.add(0,k,500,500);b.add(1,4,500+range,500);
    b.target[0]=1;b.cool[0]=FIGURE_WINDUP[k]/2;
    assert.ok(close(sampleFigure(b,0,b.time,1),figureFrame('attack',.25)));
    b.cool[0]=0;b.step();
    assert.ok(close(b.struckAt[0],b.time));
    assert.ok(close(sampleFigure(b,0,b.time,1),figureFrame('attack',FIGURE_IMPACT)));
    if(TYPES[k].kind) {
      assert.equal(b.shots.n,1);
      assert.ok(FIGURE_RELEASE[TYPES[k].kind][2]>TYPES[k].r);
    }
    assert.ok(close(sampleFigure(b,0,b.time+FIGURE_RECOVERY[k]/2,1),figureFrame('attack',.75)));
    const rng=b.rng, after=b.time;
    for(let n=0;n<8;n++)sampleFigure(b,0,figureTime(b,.5,0),.5);
    assert.equal(b.rng,rng);assert.equal(b.time,after);
    b.hit(0,10000,0,0,0,1);assert.equal(b.alive[0],0);
    assert.ok(close(sampleFigure(b,0,b.time,1),figureFrame('fall',0)));
    b.winner=1;
    assert.equal(sampleFigure(b,0,figureTime(b,1,FIGURE_FALL_TIME[k]+.01),1),-1);
    b.reset();b.add(1,k,100,100);
    assert.equal(b.struckAt[0],-Infinity);assert.equal(b.fellAt[0],-Infinity);assert.equal(b.travel[0],0);
  }
});

test('gait follows distance, facing crosses the angle seam, and the ritual uses its own clip',()=>{
  const b=new Battle();
  b.add(0,1,50,500);b.add(1,1,500,500);
  b.step();
  assert.ok(close(b.travel[0],Math.hypot(b.x[0]-b.px[0],b.y[0]-b.py[0])));
  const walk=FIGURE_CLIPS.walk, frame=sampleFigure(b,0,b.time,1);
  assert.ok(frame>=walk.first&&frame<=walk.first+walk.intervals);
  assert.equal(sampleFigure(b,0,figureTime(b,1,0),1),frame);
  b.previousAngle[0]=Math.PI-.1;b.angle[0]=-Math.PI+.1;
  assert.ok(close(figureHeading(b,0,.5),Math.PI));
  b.reset();b.add(0,3,500,500);b.add(1,1,535,500);b.cool[0]=10;
  for(let tick=0;tick<8;tick++)b.step();
  assert.ok(b.travel[0]<0,'an archer backpedals while facing a close opponent');
  assert.ok(sampleFigure(b,0,b.time,.5)>=walk.first);
  setupDeathGate(b,{total:1,initial:1});
  const m=b.story;
  b.x[m.mage]=m.altar.x;b.y[m.mage]=m.altar.y;m.afterTick(b,DT);
  const pose=sampleFigure(b,m.mage,b.time,1),channel=FIGURE_CLIPS.channel;
  assert.ok(pose>=channel.first&&pose<channel.first+channel.intervals);
  m.onHit(b,m.mage);
  assert.ok(sampleFigure(b,m.mage,b.time,1)<channel.first);
});
