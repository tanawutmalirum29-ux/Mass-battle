import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=['engine','story','character-motion','character-models'].map(name=>
  readFileSync(new URL('../game/js/'+name+'.js',import.meta.url),'utf8')).join('\n');
const {Battle,DT,TYPES,JOINT,JOINT_COUNT,FIGURE_CLIPS,FIGURE_GAITS,FIGURE_FALL_TIME,FIGURE_WINDUP,FIGURE_RECOVERY,
  FIGURE_IMPACT,FIGURE_RELEASE,FIGURE_BOW_TIPS,FIGURE_CAPE_LENGTH,FIGURE_CAPE_SECTIONS,makeFigureMesh,figurePose,figurePoint,figurePoseTable,
  figureFrame,figureTime,sampleFigure,figureHeading,setupDeathGate}=vm.runInNewContext(source+
  '\n;({Battle,DT,TYPES,JOINT,JOINT_COUNT,FIGURE_CLIPS,FIGURE_GAITS,FIGURE_FALL_TIME,FIGURE_WINDUP,FIGURE_RECOVERY,'+
  'FIGURE_IMPACT,FIGURE_RELEASE,FIGURE_BOW_TIPS,FIGURE_CAPE_LENGTH,FIGURE_CAPE_SECTIONS,makeFigureMesh,figurePose,figurePoint,figurePoseTable,'+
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
      assert.ok(mesh.indices.length/3<(level===0?200:3500),'distant armies retain a small mesh budget');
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

test('folded cape sections keep sewn edges together while the hem follows with a delay',()=>{
  const bones=[JOINT.cape,JOINT.capeMid,JOINT.capeHem];
  for(const kind of [1,3,5]) {
    const vertices=makeFigureMesh(kind,2).vertices,length=FIGURE_CAPE_LENGTH[kind];
    for(let section=0;section<2;section++) {
      const seam=(bone,z)=>{
        const result=[];
        for(let i=0;i<vertices.length;i+=8)if(vertices[i+7]===bone&&Math.abs(vertices[i])<1e-6&&Math.abs(vertices[i+2]-z)<1e-6)
          result.push(Array.from(vertices.subarray(i,i+3)));
        return result;
      };
      const lower=seam(bones[section],-length*FIGURE_CAPE_SECTIONS[section]),upper=seam(bones[section+1],0);
      assert.ok(lower.length>=7&&upper.length>=7,'each hinge retains its full-width fabric edge');
      for(const time of [0,.17,.39,.62,.83,1]) {
        const pose=figurePose(kind,'walk',time),next=upper.map(p=>figurePoint(pose[bones[section+1]],p));
        for(const point of lower)assert.ok(next.some(other=>separation(figurePoint(pose[bones[section]],point),other)<1e-6),'no slit can open between cloth sections');
      }
    }
    const pose=figurePose(kind,'walk',.5);
    const direction=bone=>figurePoint(pose[bone],[0,0,1]).map((v,i)=>v-figurePoint(pose[bone],[0,0,0])[i]);
    assert.ok(separation(direction(JOINT.cape),direction(JOINT.capeHem))>.08,'the hem bends independently of the collar');
  }
});

test('grips meet the forearm and spear without stretching the articulated arms',()=>{
  for(let kind=0;kind<6;kind++)for(const clip of ['idle','walk','attack',...(kind===5?['channel']:[])])for(let step=0;step<=20;step++) {
    const pose=figurePose(kind,clip,step/20),size=kind===4?1.30:1;
    for(let side=0;side<2;side++) {
      const arm=JOINT.rightArm+side*3,grips=(kind!==0&&!side)||(kind===2&&side)||(kind===3&&side);
      for(const bone of [arm,arm+1])assert.ok(Math.hypot(pose[bone][2],pose[bone][6],pose[bone][10])<=(kind===4?.721:.575),'weapons remain inside the arm reach');
      if(grips)assert.ok(separation(figurePoint(pose[arm+1],[0,0,1]),figurePoint(pose[arm+2],[0,0,.20*size]))<1e-6,'the wrist stays connected to the hand');
    }
    if(kind===2) {
      const hand=figurePoint(pose[JOINT.leftHand],[0,0,0]),shaft=pose[JOINT.weapon];
      const origin=figurePoint(shaft,[0,0,0]),axis=figurePoint(shaft,[1,0,0]).map((v,i)=>v-origin[i]);
      const along=hand.reduce((sum,v,i)=>sum+(v-origin[i])*axis[i],0);
      assert.ok(separation(hand,origin.map((v,i)=>v+along*axis[i]))<1e-6,'the forward hand actually encloses the spear');
    }
  }
});

test('every bow detail level uses a drawn string tied to the fingers and both tips',()=>{
  for(const level of [0,1,2]) {
    const vertices=makeFigureMesh(3,level).vertices,bones=new Set(Array.from(vertices).filter((_,i)=>i%8===7));
    assert.ok(bones.has(JOINT.stringTop)&&bones.has(JOINT.stringBottom),'the distant bow must retain its animated string');
  }
  for(const time of [0,.1,.2,.3,.4]) {
    const pose=figurePose(3,'attack',time),hand=figurePoint(pose[JOINT.rightHand],[0,0,0]);
    for(const [index,bone] of [JOINT.stringTop,JOINT.stringBottom].entries()) {
      assert.ok(separation(figurePoint(pose[bone],[0,0,0]),hand)<1e-6,'the drawing fingers never leave the string');
      assert.ok(separation(figurePoint(pose[bone],[0,0,1]),figurePoint(pose[JOINT.weapon],FIGURE_BOW_TIPS[index]))<1e-6,'both string tips remain attached to the bow');
    }
    assert.ok(separation(figurePoint(pose[JOINT.arrow],[0,0,0]),hand)<1e-6,'the arrow nock follows the same contact');
  }
  const ready=figurePose(3,'idle',0),recovered=figurePose(3,'attack',1);
  assert.ok(separation(figurePoint(ready[JOINT.rightHand],[0,0,0]),figurePoint(recovered[JOINT.rightHand],[0,0,0]))<1e-6,'recovery reaches the next ready grip');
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
