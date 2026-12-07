import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-heads','story-villagers','story-actors'])vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context);
vm.runInContext('globalThis.actorTest={storyActorPose,drawStoryActors};',context);
const {storyActorPose,drawStoryActors}=context.actorTest;

// The renderer contract uses these primitives. Capture bad coordinates before
// a GPU could silently discard a malformed limb or prop.
function geometryRecorder(){
  return {
    triangles:0,invalid:[],
    check(points){
      for(const point of points)if(!Array.isArray(point)||point.length!==3||!point.every(Number.isFinite))this.invalid.push(point);
    },
    tri(a,b,c){this.triangles++;this.check([a,b,c]);},
    quad(a,b,c,d){this.triangles+=2;this.check([a,b,c,d]);},
    surfaceQuad(points,normals){
      this.triangles+=2;this.check(points);this.check(normals);
      for(const n of normals)if(Math.abs(Math.hypot(...n)-1)>.00001)this.invalid.push(n);
    },
    cylinder(a,b,radius,colour,segments=8,radiusEnd=radius){
      this.triangles+=segments*4;this.check([a,b]);
      if(!Number.isFinite(radius)||radius<=0||!Number.isFinite(radiusEnd)||radiusEnd<0)this.invalid.push([radius,radiusEnd]);
    }
  };
}
function worldPoint(actor,point){
  const c=Math.cos(actor.heading||0),s=Math.sin(actor.heading||0),scale=actor.scale??1;
  return [actor.x+(point[0]*c-point[1]*s)*scale,actor.y+(point[0]*s+point[1]*c)*scale,(actor.z||0)+point[2]*scale];
}

// Retreating behind a shield and carrying supplies must still walk the path.
// A full-body gesture cannot make a moving actor skate on frozen feet.
test('moving upper-body actions retain locomotion and never slide in a kneeling pose',()=>{
  for(const action of ['carry','shield','work','wave','pull','kneel']){
    const base={id:'actor',role:'commander',action,moving:true,speed:1.3,actionTime:3,scale:1};
    const first=storyActorPose({...base,travel:1},3);
    const later=storyActorPose({...base,travel:1.3,actionTime:3.23},3.23);
    assert.notDeepEqual(first.feet,later.feet,`${action} must retain lower-body walking`);
    assert.ok(first.hip[2]>.89,`${action} must not lower the pelvis to a stationary kneel`);
    assert.deepEqual(first.feet,storyActorPose({...base,travel:1},3).feet,'paused sampling is deterministic');
  }
  const forward=storyActorPose({id:'guard',action:'shield',moving:true,speed:1,travel:.2,stride:.8},1);
  const backward=storyActorPose({id:'guard',action:'shield',moving:true,speed:1,travel:.2,stride:.8,backpedal:true},1);
  assert.equal(backward.feet[0][0],-forward.feet[0][0],'a shield retreat steps backward while facing the threat');
});

test('generic carrying does not invent a sack while escorting a child or a patient',()=>{
  for(const detail of [0,1]){
    const actor={id:'scout',role:'scout',action:'carry',x:0,y:0,actionTime:2,detail};
    const empty=geometryRecorder(),sack=geometryRecorder(),crate=geometryRecorder();
    drawStoryActors(empty,[actor],2);
    drawStoryActors(sack,[{...actor,heldItem:'sack'}],2);
    drawStoryActors(crate,[{...actor,heldItem:'box'}],2);
    assert.ok(sack.triangles>empty.triangles,'only an explicit sack adds carried geometry');
    assert.ok(crate.triangles>empty.triangles,'only an explicit crate adds carried geometry');
    assert.deepEqual(empty.invalid,[]);
  }
});

test('Rin runs with tucked elbows, opposite arm drive and a brief flight between foot plants',()=>{
  const film=new context.CinematicStory(),plants=[0,0];
  let previous=null,flight=0,lowest=Infinity,highest=-Infinity;
  for(let i=0;i<=150;i++){
    const time=121+i/100,actor=film.sample(time).actors.find(person=>person.id==='scout');
    const pose=storyActorPose(actor,time);
    assert.ok(pose.running);
    lowest=Math.min(lowest,pose.hip[2]);highest=Math.max(highest,pose.hip[2]);
    const legLead=pose.feet[0][0]-pose.feet[1][0],armLead=pose.hands[0][0]-pose.hands[1][0];
    assert.ok(legLead*armLead<=0,'the opposite hand leads the forward leg');
    if(pose.feet.every(foot=>foot[2]>.104))flight++;
    const feet=pose.feet.map(foot=>worldPoint(actor,foot));
    for(let side=0;side<2;side++){
      const shoulder=pose.shoulders[side],arm=context.storyActorArm(shoulder,pose.hands[side],side,true);
      assert.ok(Math.abs(arm.elbow[1]-shoulder[1])<.07,'elbows swing fore and aft, close to the body');
      if(previous && Math.hypot(...feet[side].map((v,j)=>v-previous[side][j]))<.000001)plants[side]++;
    }
    previous=feet;
  }
  assert.ok(plants.every(count=>count>20) && flight>0);
  assert.ok(highest-lowest<.085,'support and recovery keep the pelvis steady');
});

test('adult and child stance feet stay planted in world space as their bodies travel',()=>{
  for(const scale of [1,.62]){
    const base={id:'walker',role:scale===1?'scout':'child',action:'walk',moving:true,speed:1.3,scale,heading:.61,y:4,z:0};
    const firstTravel=.10,lastTravel=.20;
    const firstActor={...base,x:3+Math.cos(base.heading)*firstTravel,y:4+Math.sin(base.heading)*firstTravel,travel:firstTravel};
    const lastActor={...base,x:3+Math.cos(base.heading)*lastTravel,y:4+Math.sin(base.heading)*lastTravel,travel:lastTravel};
    const first=worldPoint(firstActor,storyActorPose(firstActor,1).feet[0]);
    const last=worldPoint(lastActor,storyActorPose(lastActor,1.08).feet[0]);
    assert.ok(Math.hypot(...first.map((v,i)=>v-last[i]))<1e-8,`scale ${scale} must plant its stance foot, not slide it`);
  }
});

test('a walk cue at a stationary mark keeps both soles down and the hands free',()=>{
  const actor={id:'guide',role:'scout',action:'walk',moving:false,speed:0};
  const first=storyActorPose({...actor,actionTime:0},3),last=storyActorPose({...actor,actionTime:4},7);
  assert.deepEqual(first.feet,last.feet);
  assert.ok(first.feet.every(p=>p[2]===.10));
  assert.equal(last.movement,false);
});

test('uniformed people walk at ease unless their current cue requests a formation',()=>{
  for(const role of ['soldier','guard','enemy','commander','enemy-commander','archer']){
    const actor={role,action:'walk',moving:true,speed:1.2};
    assert.equal(context.storyGaitStyle(actor),'walk',`${role} should not parade while off duty`);
    assert.equal(context.storyGaitStyle({...actor,formation:true}),'march');
    assert.equal(context.storyGaitStyle({...actor,formation:true,heldItem:'sack'}),'carry','a load still governs the footwork');
  }
});

test('independent walkers have individual footfalls while every stance remains planted',()=>{
  const path=[[0,0,0],[8,8,0],[9,8,0]];
  const state=(time,style='walk')=>({x:time,y:0,z:0,heading:0,speed:1,style});
  const plan=(id,style='walk')=>context.storyPlanSteps(path,'soldier',1,0,time=>state(time,style),id);
  const plans=['town-0','town-1','town-2','town-3'].map(id=>plan(id));
  const rhythms=plans.map(bouts=>Array.from(bouts[0].beats,beat=>beat.end.toFixed(4)).join(','));
  assert.equal(new Set(rhythms).size,plans.length,'neighbours walking the same distance do not share a footfall clock');
  for(const [i,bouts]of plans.entries()){
    for(let time=.04;time<7.96;time+=.031){
      const first=context.storyStepsAt(bouts,time,state(time),0,1);
      const later=context.storyStepsAt(bouts,time+.01,state(time+.01),0,1);
      assert.ok(first.feet.some((foot,side)=>Math.hypot(
        foot[0]+time-later.feet[side][0]-time-.01,foot[1]-later.feet[side][1],foot[2]-later.feet[side][2])<1e-8),
      `walker ${i} must have a fixed supporting sole at ${time}`);
    }
    assert.deepEqual(plan('town-'+i),bouts,'replanning after another actor must reproduce the same footprints');
    assert.equal(context.storyStepsAt(bouts,8,state(8),0,1),null,'both feet finish at the rest mark');
  }
  assert.deepEqual(plan('rank-a','march'),plan('rank-b','march'),'intentional formations can retain a regular common step');
});

test('relaxed waiting and greetings vary between people, pause naturally and survive reverse seeking',()=>{
  const base={role:'civilian',action:'idle',moving:false,speed:0,x:0,y:0,heading:0};
  const poses=Array.from({length:8},(_,i)=>storyActorPose({...base,id:'town-'+i},8));
  assert.ok(Math.max(...poses.map(p=>p.hip[1]))-Math.min(...poses.map(p=>p.hip[1]))>.02,'waiting citizens settle onto different supporting legs');
  for(let person=0;person<4;person++){
    const actor={...base,id:'town-'+person},first=storyActorPose(actor,8);
    storyActorPose(actor,251);
    assert.deepEqual(storyActorPose(actor,8),first,'body, attention and breath use the film clock');
    for(let time=0;time<20;time+=.1){
      const pose=storyActorPose(actor,time);
      assert.deepEqual(pose.feet,first.feet,'idle weight shifts never slide planted feet');
      assert.ok(Math.abs(pose.hip[1])<.03&&Math.abs(pose.headYaw)<.12,'casual motion stays subtle');
    }
    const heights=[];
    for(let time=0;time<12;time+=.1){
      const p=storyActorPose({...actor,action:'talk',actionTime:time},time);
      heights.push(p.hands[0][2]-p.hip[2]);
    }
    assert.ok(Math.min(...heights)<.02&&Math.max(...heights)>.23,'conversation alternates gestures with a relaxed hand');
  }
  const look=storyActorPose({...base,id:'listener',gazeTarget:[4,2,1.5]},8);
  assert.ok(Math.abs(look.headYaw-Math.atan2(2,4))<1e-8,'attention can turn the head without moving the authored body');
});

test('a casual walk lets free wrists fall beside the body instead of posing both hands at the waist',()=>{
  for(let time=0;time<4;time+=.05){
    const pose=storyActorPose({id:'relaxed-walker',role:'civilian',action:'walk',actionTime:time,moving:true,speed:1,travel:time},time);
    for(let side=0;side<2;side++){
      const {elbow}=context.storyActorArm(pose.shoulders[side],pose.hands[side],side);
      assert.ok(pose.hands[side][2]<pose.hip[2]-.025,'free hands stay below the waist through the walking cycle');
      assert.ok(Math.abs(elbow[1]-pose.shoulders[side][1])<.12,'relaxed elbows do not flare into an akimbo stance');
    }
  }
});

test('adult and child holding hands meet at one world-space point without lifting the child',()=>{
  const adult={id:'scout',role:'scout',x:1,y:-50,z:.28,heading:Math.PI/2,moving:true,action:'walk',travel:3,scale:1};
  const child={id:'child',role:'child',x:1.8,y:-50,z:.28,heading:Math.PI/2,moving:true,action:'walk',travel:3,scale:.62};
  const adultPose=storyActorPose({...adult,handTarget:child},4);
  const childPose=storyActorPose({...child,handTarget:adult},4);
  const adultHand=worldPoint(adult,adultPose.hands[0]),childHand=worldPoint(child,childPose.hands[1]);
  assert.ok(Math.hypot(...adultHand.map((v,i)=>v-childHand[i]))<1e-8,'both near hands must coincide');
  assert.ok(childHand[2]>child.z+.7&&childHand[2]<child.z+1.15,'the child can reach the shared hand height');
  const frame=[{...adult,handWith:'child'},{...child,handWith:'scout'}],before=JSON.stringify(frame),mesh=geometryRecorder();
  drawStoryActors(mesh,frame,4);
  assert.equal(JSON.stringify(frame),before,'resolving partners never changes the authored actor positions');
  assert.deepEqual(mesh.invalid,[]);
});

test('all film roles and context actions produce finite geometry at both detail levels',()=>{
  const roles=['king','queen','commander','enemy-commander','scout','engineer','healer','civilian','child','enemy','soldier','guard','merchant','archer'];
  const actions=['idle','walk','run','talk','point','kneel','carry','work','shield','attack','bow','wave','pull','pickup','setdown','inspect'];
  for(const detail of [0,1])for(const role of roles)for(const action of actions){
    const actor={id:role==='civilian'?'mother':role,role,action,x:12,y:-39,z:.28,heading:.72,scale:role==='child'?.62:1,
      actionTime:.17,previousAction:'idle',previousActionTime:2,travel:4.3,speaking:action==='talk',lookAt:[3,-20,1.3],
      detail,bandaged:role==='enemy',heldItem:action==='carry'?'sack':role==='scout'&&action==='wave'?'flag':undefined};
    const mesh=geometryRecorder();drawStoryActors(mesh,[actor],3.17);
    assert.ok(mesh.triangles>0,`${role}/${action} must be visible`);
    assert.deepEqual(mesh.invalid,[],`${role}/${action}/detail ${detail} contains non-finite geometry`);
  }
});

test('authored gestures preserve arm lengths and a straight wrist through the whole motion',()=>{
  const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  for(const action of ['idle','walk','run','talk','point','kneel','carry','work','shield','attack','bow','wave','pull','pickup','setdown','inspect']){
    for(let frame=0;frame<=100;frame++){
      const time=frame/25,actor={id:'reach-check',role:'commander',action,actionTime:time,travel:time*1.2,
        heldItem:['carry','pickup','setdown'].includes(action)?'sack':undefined};
      const pose=storyActorPose(actor,time);
      if(action==='shield')context.storyGearPose({...actor,gear:{sword:frame/100,shield:frame/100}},pose);
      for(let side=0;side<2;side++){
        const arm=context.storyActorArm(pose.shoulders[side],pose.hands[side],side);
        assert.ok(Math.abs(distance(pose.shoulders[side],arm.elbow)-.32)<1e-8,`${action}: the upper arm must not stretch`);
        assert.ok(Math.abs(distance(arm.elbow,arm.wrist)-.315)<1e-8,`${action}: the forearm must not stretch`);
        const forearm=arm.wrist.map((v,i)=>v-arm.elbow[i]);
        const hand=pose.hands[side].map((v,i)=>v-arm.wrist[i]);
        const dot=forearm.reduce((sum,v,i)=>sum+v*hand[i],0)/(Math.hypot(...forearm)*Math.hypot(...hand));
        assert.ok(dot>.999999,`${action}: wrist and palm must follow the forearm without a reverse bend`);
        for(const vector of [arm.elbow,arm.wrist,arm.forward,arm.palm,arm.thumb])assert.ok(vector.every(Number.isFinite));
      }
    }
  }
  for(const target of [[0,0,0],[0,1,0],[0,-1,0],[0,0,-1],[0,0,1]]){
    assert.ok(context.storyActorJoint([0,0,0],target,.32,.37,[0,1,0]).every(Number.isFinite),'parallel IK poles remain well defined');
  }
});

test('cloth keeps its attachment fixed and repeats exactly after a reverse seek',()=>{
  const actor={id:'queen',role:'queen',action:'walk',actionTime:4,travel:5,moving:true,speed:1.2};
  const pose=storyActorPose(actor,4);
  for(const across of [-1,-.5,0,.5,1]){
    for(const time of [0,.01,4,30,240,299.9]){
      assert.ok(context.storyActorFabric(pose,time,across,0).every(v=>v===0),'the collar/waist edge cannot move away from its attachment');
      const hem=context.storyActorFabric(pose,time,across,1);
      assert.ok(Math.hypot(...hem)<.19,'free fabric motion stays bounded near the body');
    }
  }
  const first=context.storyActorFabric(pose,4,.35,1);
  const later=context.storyActorFabric(pose,4.1,.35,1);
  context.storyActorFabric(pose,240,.35,1);
  assert.deepEqual(context.storyActorFabric(pose,4,.35,1),first,'fabric uses the screenplay clock, not accumulated frame history');
  assert.notDeepEqual(later,first,'the free edge has visible secondary motion');
  const before=context.storyActorFabric(pose,3.9999,.35,1),after=context.storyActorFabric(pose,4.0001,.35,1);
  assert.ok(Math.hypot(...after.map((v,i)=>v-before[i]))<.0001,'cloth must not snap between neighbouring frames');
});

test('the authored escort pairs approach, hold and release without changing hands or stretching',()=>{
  const film=new context.CinematicStory(),distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  for(const [start,end,left,right,sides]of [[146,180,'scout','child',[0,1]],[238,269,'medic','woundedEnemy',[1,0]]]){
    const times=new Set();
    for(let time=start;time<end;time+=.25)times.add(time);
    for(const boundary of [start,end])for(let frame=-1;frame<=65;frame++)times.add(boundary+(boundary===end?-frame:frame)/120);
    let previous;
    for(const time of [...times].sort((a,b)=>a-b)){
      const frame=film.sample(time),pair=[left,right].map(id=>frame.actors.find(a=>a.id===id));
      const poses=pair.map((person,i)=>storyActorPose({...person,handTarget:person.handWith?pair[1-i]:null},time));
      for(let i=0;i<2;i++)if(pair[i].gear)context.storyGearPose(pair[i],poses[i]);
      const hands=pair.map((person,i)=>worldPoint(person,poses[i].hands[sides[i]]));
      for(let person=0;person<2;person++)for(let side=0;side<2;side++){
        assert.ok(distance(poses[person].shoulders[side],poses[person].hands[side])<.69001,
          `${pair[person].id} arm is reachable at ${time.toFixed(4)}`);
      }
      if(pair.every(person=>person.handWith&&person.handholdWeight===1))assert.ok(distance(hands[0],hands[1])<1e-8,'both palms meet the identical world point once the grip closes');
      if(previous&&time-previous.time<.009)for(let i=0;i<2;i++){
        assert.ok(distance(previous.hands[i],hands[i])<.08,`${pair[i].id} cannot swap hands or snap at a handoff`);
      }
      previous={time,hands};
    }
    // Even an immediate full grip at the initial corner is reachable: its
    // common height is selected from both arm spans, rather than stretching Rin.
    const initial=film.sample(start).actors,pair=[left,right].map(id=>initial.find(a=>a.id===id));
    const poses=pair.map((person,i)=>storyActorPose({...person,handTarget:pair[1-i],handholdWeight:1},start));
    for(let i=0;i<2;i++)assert.ok(distance(poses[i].shoulders[sides[i]],poses[i].hands[sides[i]])<=.683001);
    assert.ok(distance(worldPoint(pair[0],poses[0].hands[sides[0]]),worldPoint(pair[1],poses[1].hands[sides[1]]))<1e-8);
  }
});

test('the hospital cast rises smoothly before the escort starts',()=>{
  const film=new context.CinematicStory();
  for(const id of ['medic','woundedEnemy','queen']){
    const at=time=>storyActorPose(film.sample(time).actors.find(a=>a.id===id),time).hip[2];
    assert.ok(Math.abs(at(237.001)-at(236.999))<.001,`${id} cannot jump from kneeling to standing`);
    assert.ok(at(237.5)>.90,`${id} stands before the walking cue`);
  }
});

test('a speaking cue, its listener and an ellipsis have separate, seekable performances',()=>{
  const film=new context.CinematicStory();
  const poseAt=(id,t)=>{
    const actor=film.seek(t).actors.find(a=>a.id===id);
    return storyActorPose(actor,t);
  };
  for(const [id,time] of [['king',26],['child',14.5],['child',5]]){
    assert.equal(poseAt(id,time).expression.jaw,0,'an authored talk gesture between lines keeps the mouth at rest');
  }
  // Before Sai bends to check the axle, the exchange keeps both faces engaged.
  const child=poseAt('child',24.3),mother=poseAt('mother',24.3);
  assert.ok(child.headPitch<0&&mother.headPitch>0,'the child looks up while the adult looks down');
  assert.ok(child.expression.innerBrow>0&&mother.expression.innerBrow>0);
  assert.ok(child.expression.gesture>0&&mother.expression.gesture===0);
  assert.equal(mother.expression.jaw,0);
  const phrases=vm.runInContext('FILM_READINGS.get(FILM_DIALOGUE.find(line=>line[0]===231))',context);
  const pauseStart=231+phrases[0].start+phrases[0].length,pauseEnd=231+phrases[1].start;
  assert.ok(pauseEnd-pauseStart>.4);
  for(let t=pauseStart+.01;t<pauseEnd;t+=.05)assert.equal(poseAt('woundedEnemy',t).expression.jaw,0);
  for(const p of phrases){
    const t=231+p.start+p.length*.5/p.beats;
    assert.ok(poseAt('woundedEnemy',t).expression.jaw>.25);
    assert.equal(poseAt('medic',t).expression.jaw,0);
  }
  assert.deepEqual(poseAt('child',24.3),child);
  const inspection=film.seek(25.2).actors.find(a=>a.id==='mother');
  assert.equal(inspection.action,'inspect','Sai checks the stuck wheel during the question');
  assert.equal(storyActorPose(inspection,25.2).expression.jaw,0,'the listener does not speak over Mali');
  assert.equal(film.seek(30.5).actors.find(a=>a.id==='mother').action,'talk','Sai stands and answers after checking the wheel');
  assert.ok(poseAt('mother',329).expression.smile>0,'the final reassurance reaches the face');
});

test('cropping an escort partner or switching detail preserves the shared hand mark',()=>{
  const frame=new context.CinematicStory().sample(152.2);
  const guide=frame.actors.find(a=>a.id==='scout'),child=frame.actors.find(a=>a.id==='child');
  function draw(actor,cast){
    const points=[],mesh=geometryRecorder();
    mesh.cylinder=(a,b)=>points.push([...a],[...b]);
    drawStoryActors(mesh,[actor],frame.time,cast);
    return points;
  }
  for(const detail of [0,1]){
    const actor={...guide,detail};
    const withPartner=draw(actor,[actor,child]);
    assert.notDeepEqual(withPartner,draw(actor,[actor]));
    assert.deepEqual(withPartner,draw({...actor,handTarget:child},[actor]));
  }
});

test('the lifting hands meet the bag and kit moves continuously between its attachment points',()=>{
  const make=(action,age)=>storyActorPose({id:'store-guard',role:'soldier',action,heldItem:'sack',actionTime:age},age);
  const ground=make('pickup',.9),carried=make('pickup',2),down=make('setdown',2);
  assert.equal(ground.cargo[2],.31);assert.equal(down.cargo[2],.31);
  assert.ok(carried.cargo[2]>1 && ground.hip[2]<.55);
  for(const p of [ground,carried])for(const hand of p.hands){
    assert.equal(hand[0],p.cargo[0]);assert.ok(Math.abs(hand[1])<.30);assert.ok(Math.abs(hand[2]-p.cargo[2])<.03);
  }
  const kit=n=>context.storyGearPose({role:'soldier',gear:{sword:n,shield:n}},storyActorPose({id:'a',action:'idle'},0));
  assert.equal(kit(0).length,0);assert.ok(kit(1).length>.6);
  assert.ok(kit(0).center[0]<0 && kit(1).center[0]>0);
  for(let i=1;i<=20;i++)for(const key of ['center','handle']){
    const a=kit((i-1)/20)[key],b=kit(i/20)[key];
    assert.ok(Math.hypot(...a.map((x,j)=>x-b[j]))<.23,'no teleport during the transfer');
  }
});

test('villagers retain identity when seeking, with recognisable workwear at both detail levels',()=>{
  const film=new context.CinematicStory();
  const residents=film.sample(6).actors.filter(actor=>actor.villager);
  assert.equal(residents.length,38);
  assert.equal(new Set(residents.map(a=>a.villager.trade)).size,8);
  assert.equal(new Set(residents.map(a=>a.villager.age)).size,3);
  film.seek(310);film.seek(5);
  const again=film.sample(6).actors;
  for(const a of residents){
    const b=again.find(actor=>actor.id===a.id);
    assert.deepEqual([a.scale,a.color,a.villager,a.footwork],[b.scale,b.color,b.villager,b.footwork]);
  }
  const actor=residents.find(a=>a.villager.trade==='potter'),meshes=[];
  for(const detail of [0,1]){
    const mesh=geometryRecorder(),colours=new Set();
    for(const [method,index] of [['tri',3],['quad',4],['cylinder',3]]){
      const original=mesh[method];
      mesh[method]=function(...args){colours.add(args[index]);original.apply(this,args);};
    }
    drawStoryActors(mesh,[{...actor,detail}],6);
    assert.deepEqual(mesh.invalid,[]);assert.ok(colours.has('#925a41'),'potter apron');
    assert.ok(colours.has('#b96948'),'clay pot');
    meshes.push(mesh.triangles);
  }
  assert.ok(meshes[1]>meshes[0]);
});

test('occupational gestures release both hands for authored props and handholds',()=>{
  const film=new context.CinematicStory(),jobs=new Map();
  for(const a of film.sample(7).actors)if(a.villager)jobs.set(a.villager.trade,a);
  for(const resident of jobs.values()){
    for(const cargo of ['box','sack'])for(const action of ['pickup','carry','setdown']){
      const pose=storyActorPose({...resident,action,actionTime:action==='setdown'?.45:1.5,moving:false,heldItem:cargo,previousAction:null},100);
      for(const [side,hand] of pose.hands.entries()){
        // The arm solver may shorten a reach by a few millimetres.
        assert.ok(Math.hypot(hand[0]-pose.cargo[0],hand[1]-(side?.24:-.24),hand[2]-pose.cargo[2]-.02)<.005);
      }
    }
    const base={...resident,action:'walk',moving:true,handWith:'child',handSide:1,previousAction:null,heldItem:null};
    assert.equal(context.storyVillageHandsFree(base),false);
    // An off-camera partner still reserves the hand and the baker's bread.
    assert.equal(context.storyVillageHandsFree({...base,handWith:null,handhold:'child'}),false);
    const held=storyActorPose(base,7),other={...base,villager:{...base.villager,trade:'porter'}};
    assert.deepEqual(held.hands,storyActorPose(other,7).hands);
  }
});

test('each of Mali’s three taps reaches the saved bowl rim and lifts between sounds',()=>{
  const film=new context.CinematicStory(),{bowl,taps}=vm.runInContext('({bowl:FILM_MARKET_BOWL,taps:FILM_BOWL_KNOCKS})',context);
  function hand(time){
    const a=film.sample(time).actors.find(a=>a.id==='child');
    return worldPoint(a,storyActorPose(a,time).hands[0]);
  }
  for(const at of taps){
    const [x,y,z]=hand(at);
    assert.ok(Math.abs(Math.hypot(x-bowl.x,y-bowl.y)-bowl.radius)<.005);
    assert.ok(Math.abs(z-bowl.base-bowl.height)<.022);
    assert.ok(hand(at-.22)[2]-z>.09);
  }
});

test('the visible palms, thumb and dressing reach their authored contact points',()=>{
  const film=new context.CinematicStory();
  for(const [time,id,side] of [[18.2,'town-0',1],[19.4,'town-0',1],[49.7,'store-guard',1],[49.91,'store-guard',1],[50.92,'store-guard',1],[59.4,'market-cook',0],[59.4,'market-cook',1],[60.6,'market-cook',0],[143.9,'commander',1],
    [217.22,'engineer',0],[217.22,'scout',0],[234.8,'medic',0],[285,'child',0]]){
    const frame=context.storyTreatmentFrame(film.sample(time));
    const person=frame.actors.find(a=>a.id===id),contact=person.contacts[side];
    assert.equal(contact.weight,1);
    const pose=storyActorPose(person,time);
    if(person.gear)context.storyGearPose(person,pose);
    let point=pose.hands[side];
    if(contact.shape==='thumb'){
      const arm=context.storyActorArm(pose.shoulders[side],point,side);
      const tip=context.storyContactFinger(arm,'thumb',person.role==='child'?.86:1);
      point=point.map((v,i)=>v+tip[i]);
    }
    const world=worldPoint(person,point);
    assert.ok(Math.hypot(...world.map((v,i)=>v-contact.point[i]))<.006,`${id} misses the contact at ${time}`);
  }
});

test('skirt rings follow blended hips without turning upward or flaring during wheel inspection',()=>{
  const film=new context.CinematicStory();
  for(const t of [23,26.5,26.7,27,28,29,31,33.7,34,120,124,130,193,205]){
    const actor=film.sample(t).actors.find(a=>a.id==='mother'),pose=storyActorPose(actor,t);
    const rings=context.storySkirtRings(pose,t,.23);
    assert.equal(rings.length,5);
    for(let row=1;row<rings.length;row++)for(let i=0;i<12;i++){
      assert.ok(rings[row][i][2]<rings[row-1][i][2],`fold must descend at ${t}/${row}/${i}`);
      assert.ok(rings[row][i].every(Number.isFinite));
    }
    if(pose.hip[2]<.60){
      assert.ok(Math.max(...rings[4].map(p=>Math.abs(p[1])))<.38,'crouched hem does not spread like a disc');
      assert.ok(rings[2][0][0]>Math.abs(rings[2][6][0]),'front cloth follows knees, not rear flare');
    }
    assert.deepEqual(context.storySkirtRings(pose,t,.23),rings,'exact seek preserves folds');
  }
});

test('the guard places and retrieves the bag without driving his knees through the kitchen bench',()=>{
  const film=new context.CinematicStory();
  const bench=vm.runInContext('FILM_KITCHEN.bench',context);
  for(const [start,end]of [[54,61],[238,240]])for(let i=0;i<=(end-start)*40;i++){
    const time=start+i/40,person=film.sample(time).actors.find(a=>a.id==='store-guard');
    const pose=storyActorPose(person,time);
    for(let side=0;side<2;side++){
      const top=[pose.hip[0],pose.hip[1]+(side?.145:-.145),pose.hip[2]];
      const knee=worldPoint(person,context.storyActorJoint(top,pose.feet[side],.455,.465,[1,0,0]));
      const distance=Math.hypot(Math.max(0,Math.abs(knee[0]-bench.x)-bench.width/2),
        Math.max(0,Math.abs(knee[1]-bench.y)-bench.depth/2));
      if(Math.abs(knee[2]-(bench.z+bench.height/2))<.17)
        assert.ok(distance>.14,`knee clearance at ${time}`);
      if(person.contacts?.[side]?.weight===1)
        assert.ok(Math.hypot(...worldPoint(person,pose.hands[side]).map((v,j)=>v-person.contacts[side].point[j]))<.03,
          `guard must still grip the sack at ${time}`);
    }
  }
});

test('ration station inspection and troop movement keep knees and boots clear while preserving hand contact',()=>{
  const film=new context.CinematicStory();
  const {tub,crate}=vm.runInContext('FILM_CAMP_RATION',context);
  for(const [start,end] of [[70,80],[95,146]])for(let i=0;i<=(end-start)*20;i++){
    const time=start+i/20,frame=film.sample(time);
    for(const person of frame.actors.filter(p=>Math.hypot(p.x-tub.x,p.y-tub.y)<2.1)){
      const pose=storyActorPose(person,time);
      for(let side=0;side<2;side++){
        const top=[pose.hip[0],pose.hip[1]+(side?.145:-.145),pose.hip[2]];
        const knee=context.storyActorJoint(top,pose.feet[side],.455,.465,[1,0,0]);
        const toe=[pose.feet[side][0]+.15,pose.feet[side][1],pose.feet[side][2]];
        for(const [mark,radius] of [[knee,.14],[toe,.10]]){
          const [x,y,z]=worldPoint(person,mark);
          if(z<tub.height+radius)assert.ok(Math.hypot(x-tub.x,y-tub.y)>tub.radius+radius,
            `${person.id} intersects tub at ${time}`);
          if(z<crate.z+crate.height+radius)assert.ok(Math.hypot(
            Math.max(0,Math.abs(x-crate.x)-crate.width/2),Math.max(0,Math.abs(y-crate.y)-crate.depth/2))>radius,
            `${person.id} intersects crate at ${time}`);
        }
        const contact=person.contacts?.[side];
        if(contact?.weight>.99)assert.ok(Math.hypot(...worldPoint(person,pose.hands[side]).map((v,j)=>v-contact.point[j]))<.03,
          `${person.id} loses grip at ${time}`);
      }
    }
  }
});


test('EP01 v3 display poses and clothing are finite for all 67 cast members and 22 armed poses',()=>{
  const defs=vm.runInContext('FILM_ACTORS',context);
  assert.equal(defs.length,67);
  const armed=new Set(['commander','enemyCommander','woundedEnemy','store-guard','district-west-5','district-east-5',...Array.from({length:8},(_,i)=>'guard-'+i),...Array.from({length:8},(_,i)=>'north-'+i)]);
  let equipped=0;
  for(const def of defs){
    const actor={id:def.id,name:def.name,role:def.role,x:0,y:0,z:0,heading:0,scale:def.scale,color:def.color,villager:def.villager,featured:def.featured,action:'idle',actionTime:0,moving:false,performance:null,display:true,gear:{sword:0,shield:0}};
    const poses=[actor];
    if(armed.has(def.id)){equipped++;poses.push({...actor,action:'shield',actionTime:1,gear:{sword:1,shield:1}});}
    for(const pose of poses){
      const p=storyActorPose(pose,0);
      assert.ok(p.feet.every(foot=>Math.abs(foot[2]-.10)<1e-8),def.id+' feet stay grounded');
      for(const detail of [0,1]){
        const mesh=geometryRecorder();drawStoryActors(mesh,[{...pose,detail}],0);
        assert.ok(mesh.triangles>0,def.id);assert.deepEqual(mesh.invalid,[],def.id+' '+pose.action+' '+detail);
      }
    }
  }
  assert.equal(equipped,22);
});

test('display stance remains opt-in and never overrides walking or authored gestures',()=>{
  const actor={id:'king',role:'king',action:'idle',x:0,y:0,heading:0,moving:false};
  const idle=storyActorPose(actor,0),display=storyActorPose({...actor,display:true},0);
  assert.notDeepEqual(idle.feet,display.feet);
  assert.deepEqual(storyActorPose({...actor,display:false},0),idle);
  for(const moving of [{...actor,action:'walk',moving:true,speed:1.1,travel:1},{...actor,action:'work'}]){
    assert.deepEqual(storyActorPose({...moving,display:true},1),storyActorPose(moving,1));
  }
});

test('ward linen and water reach the visible palms without an overextended arm',()=>{
  const film=new context.CinematicStory();
  const checks=[['medic',0,[61.19,61.9,62.1,62.75,63.65]],['medic',1,[61.19,61.9,62.1,62.75,63.65]],
    ['ward-orderly',0,[61.99,62.3,63.5,64.21,65.6,66.45]]];
  for(const [id,side,times] of checks)for(const t of times){
    const a=film.sample(t).actors.find(subject=>subject.id===id),c=a.contacts[side];
    const actual=worldPoint(a,storyActorPose(a,t).hands[side]);
    assert.equal(c.weight,1);
    const miss=Math.hypot(...actual.map((v,i)=>v-c.point[i]));
    assert.ok(miss<.03,id+' at '+t+' misses by '+miss.toFixed(3)+' m');
  }
});

test('the new drama leads have different facial meshes even with identical colour, pose and wardrobe',()=>{
  vm.runInContext(readFileSync(new URL('../game/js/story-drama-funeral.js',import.meta.url),'utf8'),context);
  const {heads,models}=vm.runInContext('({heads:drawStoryHead,models:DRAMA_FACIAL_GEOMETRY})',context);
  const base={id:'neutral-face',role:'civilian',x:0,y:0,z:0,heading:0,scale:1,action:'idle',actionTime:0,
    villager:{face:0,garment:'plain',trade:'guest',age:'adult',build:1}};
  const pose=storyActorPose(base,0),palette={hair:'#28252b',skin:'#ce9d81',trim:'#554c4b',dark:'#34373b'};
  const render=(m,level)=>{
    const mesh=geometryRecorder(),points=[],tri=mesh.tri,quad=mesh.quad,surface=mesh.surfaceQuad;
    mesh.tri=function(a,b,c){points.push(...a,...b,...c);return tri.call(this,a,b,c);};
    mesh.quad=function(a,b,c,d){points.push(...a,...b,...c,...d);return quad.call(this,a,b,c,d);};
    mesh.surfaceQuad=function(ps,ns){for(const p of ps)points.push(...p);return surface.call(this,ps,ns);};
    heads(mesh,{...base,facialGeometry:m},pose,base.role,palette,level,p=>p,0);
    assert.ok(mesh.triangles>0);assert.deepEqual(mesh.invalid,[]);
    return points;
  };
  for(const level of [0,1,2]){
    const variants=[models.lada,models.mala,models.teera].map(m=>render(m,level));
    for(const [i,p] of variants.entries())for(const q of variants.slice(i+1)){
      assert.equal(p.length,q.length);
      assert.ok(p.filter((x,j)=>Math.abs(x-q[j])>.002).length>60,'geometry changes independently from palette');
    }
  }
  // Measure family resemblance on comparable vertices: the twins remain
  // closer to one another than to Teera without sharing an identical jaw.
  const [a,b,c]=[models.lada,models.mala,models.teera].map(m=>render(m,2));
  const delta=(x,y)=>Math.sqrt(x.reduce((s,v,i)=>s+(v-y[i])**2,0)/x.length);
  assert.ok(delta(a,b)<delta(a,c)&&delta(a,b)<delta(b,c));
});


test('the queen finishes raising the hatch with her visible palm as she addresses the guard',()=>{
  const film=new context.CinematicStory();
  let raised=-1;
  for(const t of [46.55,46.8,47.12,47.4,47.8,48.12,48.24]){
    const frame=film.sample(t),queen=frame.actors.find(a=>a.id==='queen');
    const hatch=frame.props.find(p=>p.id==='store-hatch'),contact=queen.contacts[0];
    const palm=worldPoint(queen,storyActorPose(queen,t).hands[0]);
    assert.ok(hatch.point[2]>raised||t===48.24);
    assert.ok(contact.weight>.99);
    assert.ok(Math.hypot(...palm.map((p,i)=>p-contact.point[i]))<.045,'hatch hand at '+t+' remains within reach');
    raised=hatch.point[2];
  }
});

test('modern wardrobe keeps the same rig and contacts without inherited medieval equipment',()=>{
  for(const costume of ['formal-suit','mourning-dress','hospital-gown','hospital-uniform','work-shirt','home-shawl']){
    const actor={id:'contemporary-person',role:'civilian',costume,x:2,y:1,z:0,heading:.34,featured:true,
      villager:{build:1,garment:costume.includes('dress')?'wrap':'vest',age:'adult',trade:'guest',
        palette:{cloth:'#394a67',dark:'#263345',trim:'#bbc8cc',skin:'#d6a586',hair:'#28252b'}}};
    for(const action of ['idle','walk','sit'])for(const detail of [0,1]){
      const mesh=geometryRecorder(),colours=[];
      for(const [method,index] of [['tri',3],['quad',4],['surfaceQuad',2],['cylinder',3]]){
        const original=mesh[method];mesh[method]=function(...args){colours.push(args[index]);return original.apply(this,args);};
      }
      drawStoryActors(mesh,[{...actor,action,detail,moving:action==='walk',travel:.31,actionTime:1.7}],3);
      assert.deepEqual(mesh.invalid,[],costume+' '+action+' detail '+detail);
      assert.ok(mesh.triangles>100);
      assert.ok(!colours.includes('#654639'),'the medieval belt/bracers/pouch must not appear on '+costume);
    }
  }
});

test('a cropped contemporary extra retains production wardrobe without needing a visible lead',()=>{
  const extra={id:'office-extra',role:'civilian',x:0,y:0,z:0,heading:0,action:'idle',moving:false};
  const lead={id:'lada',role:'civilian',x:5,y:5,facialGeometry:{width:.17}};
  const framed=geometryRecorder(),explicit=geometryRecorder(),medieval=geometryRecorder();
  drawStoryActors(framed,[extra],2,[lead,extra]);
  drawStoryActors(explicit,[{...extra,wardrobe:'modern'}],2);
  drawStoryActors(medieval,[extra],2);
  assert.equal(framed.triangles,explicit.triangles);
  assert.notEqual(framed.triangles,medieval.triangles);
  assert.deepEqual(framed.invalid,[]);
  assert.equal(extra.wardrobe,undefined,'rendering must not mutate authored actors');
});

test('a reclining patient keeps a horizontal whole-body rig and rotates facial normals with it',()=>{
  const base={id:'stretcher-patient',role:'civilian',x:3,y:-2,z:.03,heading:.51,scale:1,action:'lie',featured:true,
    recline:{angle:Math.PI/2,height:.83},moving:false};
  const transform=context.storyReclineTransform(base);
  const head=transform.point([3,-2,1.89]),foot=transform.point([3,-2,.13]);
  assert.ok(Math.abs(head[2]-foot[2])<1e-9,'head and feet rest on the same horizontal axis');
  assert.ok(Math.abs(Math.hypot(...head.map((v,i)=>v-foot[i]))-1.76)<1e-9,'reclining does not stretch the skeleton');
  assert.ok((foot[0]-head[0])*Math.cos(base.heading)+(foot[1]-head[1])*Math.sin(base.heading)>1.7);
  assert.ok(Math.abs(Math.hypot(...transform.normal([0,0,1]))-1)<1e-9);
  for(const costume of [undefined,'hospital-gown']){
    const mesh=geometryRecorder(),points=[];
    for(const [method,size] of [['tri',3],['quad',4]]){
      const original=mesh[method];mesh[method]=function(...args){points.push(...args.slice(0,size));return original.apply(this,args);};
    }
    const original=mesh.surfaceQuad;mesh.surfaceQuad=function(vertices,normals,colour){points.push(...vertices);return original.call(this,vertices,normals,colour);};
    drawStoryActors(mesh,[{...base,costume}],7);
    assert.deepEqual(mesh.invalid,[]);
    const height=points.map(p=>p[2]);
    assert.ok(Math.max(...height)-Math.min(...height)<.65,'no upright head, hat or standing shadow survives the rotation');
    assert.ok(Math.min(...height)>.57,'clothing remains clear of the .55 m stretcher surface');
    assert.deepEqual(storyActorPose(base,7),storyActorPose(base,7),'pausing the patient is deterministic');
  }
});
