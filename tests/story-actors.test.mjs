import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-actors'])vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context);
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
  const actions=['idle','walk','run','talk','point','kneel','carry','work','shield','attack','bow','wave','pull'];
  for(const detail of [0,1])for(const role of roles)for(const action of actions){
    const actor={id:role==='civilian'?'mother':role,role,action,x:12,y:-39,z:.28,heading:.72,scale:role==='child'?.62:1,
      actionTime:.17,previousAction:'idle',previousActionTime:2,travel:4.3,speaking:action==='talk',lookAt:[3,-20,1.3],
      detail,bandaged:role==='enemy',heldItem:action==='carry'?'sack':role==='scout'&&action==='wave'?'flag':undefined};
    const mesh=geometryRecorder();drawStoryActors(mesh,[actor],3.17);
    assert.ok(mesh.triangles>0,`${role}/${action} must be visible`);
    assert.deepEqual(mesh.invalid,[],`${role}/${action}/detail ${detail} contains non-finite geometry`);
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
