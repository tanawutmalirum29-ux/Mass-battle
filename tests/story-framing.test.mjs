import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-villagers','story-actors','story-stage'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context);
const api=vm.runInContext('({filmFrameAt,storyActorPose,storyStageLookAt,storyStagePerspective,storyStageMultiply,drawStoryTreeCrown,STORY_NEAR_TREES})',context);
const times=[...new Set([...Array.from({length:70},(_,i)=>238+i*.2),245.5,248.5,251.99])].sort((a,b)=>a-b);
const cast=['woundedEnemy','medic','queen'];

function worldPoint(actor,p) {
  const c=Math.cos(actor.heading),s=Math.sin(actor.heading),scale=actor.scale||1;
  return [actor.x+(p[0]*c-p[1]*s)*scale,actor.y+(p[0]*s+p[1]*c)*scale,(actor.z||0)+p[2]*scale];
}
function landmarks(frame,actor) {
  const partner=frame.actors.find(a=>a.id===actor.handWith);
  const pose=api.storyActorPose({...actor,handTarget:partner},frame.time);
  return [
    ...pose.feet.map((p,i)=>({name:'sole '+i,p:worldPoint(actor,[p[0]+.08,p[1],p[2]-.10])})),
    ...pose.hands.map((p,i)=>({name:'hand '+i,p:worldPoint(actor,p)})),
    {name:'head',p:worldPoint(actor,[pose.lean+.015,pose.hip[1]*.72,pose.shoulderZ+.67])}
  ];
}
function project(point,camera,aspect) {
  const fov=aspect<1?Math.min(102,2*Math.atan(Math.tan(camera.fov*Math.PI/360)*1.35/aspect)*180/Math.PI):camera.fov;
  const p=api.storyStageMultiply(api.storyStagePerspective(aspect,fov),api.storyStageLookAt(camera.eye,camera.target));
  const [x,y,z]=point,w=p[3]*x+p[7]*y+p[11]*z+p[15];
  return {x:.5+.5*(p[0]*x+p[4]*y+p[8]*z+p[12])/w,y:.5-.5*(p[1]*x+p[5]*y+p[9]*z+p[13])/w,depth:w};
}
function rayHitsGuard(eye,target,guard) {
  const dx=target[0]-eye[0],dy=target[1]-eye[1],length2=dx*dx+dy*dy;
  const u=((guard.x-eye[0])*dx+(guard.y-eye[1])*dy)/length2;
  if(u<=0||u>=1)return false;
  const z=eye[2]+(target[2]-eye[2])*u;
  return z>=guard.z&&z<guard.z+2.15&&Math.hypot(eye[0]+dx*u-guard.x,eye[1]+dy*u-guard.y)<.55;
}
function rayHitsCrown(eye,target,crown) {
  const [x,y,z,rx,ry,rz]=crown,center=[x,y,z],radius=[rx+.05,ry+.05,rz+.05];
  const origin=eye.map((v,i)=>(v-center[i])/radius[i]),delta=target.map((v,i)=>(v-eye[i])/radius[i]);
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const a=dot(delta,delta),b=2*dot(origin,delta),c=dot(origin,origin)-1,d=b*b-4*a*c;
  if(d<0)return false;
  const first=(-b-Math.sqrt(d))/(2*a),last=(-b+Math.sqrt(d))/(2*a);
  return last>0&&first<1;
}

test('the family two-shot holds both faces, gestures and feet above the captions',()=>{
  for(let tick=0;tick<120;tick++){
    const frame=api.filmFrameAt(23+tick/10);
    for(const actor of frame.actors.filter(a=>a.id==='mother'||a.id==='child')){
      for(const mark of landmarks(frame,actor))for(const aspect of [16/9,1,9/16]){
        const p=project(mark.p,frame.camera,aspect);
        assert.ok(p.depth>.12&&p.x>.08&&p.x<.92&&p.y>.10&&p.y<.80,
          `${actor.id} ${mark.name} at ${frame.time} must stay visible at ${aspect}`);
      }
    }
  }
});

test('the escorted patient, joined hands and soles stay above subtitles in both export orientations',()=>{
  for(const time of times) {
    const frame=api.filmFrameAt(time);
    for(const actor of frame.actors.filter(a=>cast.includes(a.id)))for(const mark of landmarks(frame,actor))for(const aspect of [16/9,9/16]) {
      const p=project(mark.p,frame.camera,aspect),label=`${actor.id} ${mark.name} at ${time.toFixed(2)} (${aspect})`;
      assert.ok(p.depth>.12,`${label} must remain in front of the camera`);
      assert.ok(p.x>.12&&p.x<.88,`${label} must retain horizontal framing margin`);
      assert.ok(p.y>.10&&p.y<.80,`${label} must stay inside the picture and clear of the subtitle area`);
    }
  }
});

test('the escort tracking shot clears guard bodies and the hospital tree through its whole move',()=>{
  for(const time of times) {
    const frame=api.filmFrameAt(time),crowns=[];
    const treeRecorder={cylinder(){},ellipsoid(...shape){crowns.push(shape.slice(0,6));}};
    for(const [x,y,height]of api.STORY_NEAR_TREES)api.drawStoryTreeCrown(treeRecorder,x,y,height,1,time);
    const guards=frame.actors.filter(a=>a.id.startsWith('guard-'));
    for(const actor of frame.actors.filter(a=>cast.includes(a.id)))for(const mark of landmarks(frame,actor)) {
      const label=`${actor.id} ${mark.name} at ${time.toFixed(2)}`;
      for(const guard of guards)assert.equal(rayHitsGuard(frame.camera.eye,mark.p,guard),false,`${guard.id} must not hide ${label}`);
      for(const crown of crowns)assert.equal(rayHitsCrown(frame.camera.eye,mark.p,crown),false,`tree canopy must not hide ${label}`);
    }
  }
});
