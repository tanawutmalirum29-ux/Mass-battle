import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-villagers','story-actors','story-stage'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context);
const api=vm.runInContext('({filmFrameAt,FILM_DYER_YARD,FILM_ANSWER_KNOCKS,FILM_CAMP_POT,FILM_CAMP_RATION,FILM_WINCH,FILM_BOWL_HOME,FILM_BOWL_CHIP,storyActorPose,storyStageLookAt,storyStagePerspective,storyStageMultiply,drawStoryTreeCrown,STORY_NEAR_TREES})',context);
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
function rayHitsActor(eye,target,actor) {
  const dx=target[0]-eye[0],dy=target[1]-eye[1],length2=dx*dx+dy*dy;
  const u=((actor.x-eye[0])*dx+(actor.y-eye[1])*dy)/length2;
  if(u<=0||u>=1)return false;
  const z=eye[2]+(target[2]-eye[2])*u;
  return z>=actor.z&&z<actor.z+2.15&&Math.hypot(eye[0]+dx*u-actor.x,eye[1]+dy*u-actor.y)<.55;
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

test('the opening family view frames both actors and the axle insert keeps the hub above captions',()=>{
  for(let tick=0;tick<120;tick++){
    const frame=api.filmFrameAt(23+tick/10);
    const child=frame.actors.find(a=>a.id==='child'),mother=frame.actors.find(a=>a.id==='mother');
    assert.equal(child.action,'sit');
    const towards=Math.atan2(mother.y-child.y,mother.x-child.x);
    assert.ok(Math.cos(child.heading-towards)>.98,'Mali faces her mother from the cart');
    const hubZ=frame.cart.z+.59-frame.cart.sink;
    assert.ok(hubZ<.1,'the stuck hub is down at road level');
    if(frame.time>=27.44&&frame.time<28.99){
      for(const aspect of [16/9,1,9/16]){
        const hub=project([frame.cart.x-1.40,frame.cart.y+1.15,hubZ],frame.camera,aspect);
        assert.ok(hub.depth>.12&&hub.x>.1&&hub.x<.9&&hub.y>.15&&hub.y<.79,'the axle clears the caption at '+frame.time);
      }
    }
    if(frame.time<24.08){
      for(const actor of [mother,child])for(const mark of landmarks(frame,actor))for(const aspect of [16/9,1,9/16]){
        const p=project(mark.p,frame.camera,aspect);
        assert.ok(p.depth>.12&&p.x>.08&&p.x<.92&&p.y>.10&&p.y<.80,
          `${actor.id} ${mark.name} at ${frame.time} must stay visible at ${aspect}`);
      }
    }
  }
});

test('the opening cameras show the speaker, the chipped lip and the receiving guard on cue',()=>{
  const prop=(frame,id)=>frame.props.find(item=>item.id===id).point;
  for(const [t,id] of [[7.5,'town-1'],[10.8,'town-1'],[36.25,'scout'],[38.5,'scout']]){
    const frame=api.filmFrameAt(t),actor=frame.actors.find(a=>a.id===id),pose=api.storyActorPose(actor,t);
    const [dx,dy]=[frame.camera.eye[0]-actor.x,frame.camera.eye[1]-actor.y],facing=actor.heading+pose.headYaw;
    assert.ok((dx*Math.cos(facing)+dy*Math.sin(facing))/Math.hypot(dx,dy)>.50,'the speaking face is turned towards camera');
    if(id==='town-1'){
      const bowl=project(prop(frame,'saved-bowl'),frame.camera,16/9);
      assert.ok(bowl.x>.12 && bowl.x<.88 && bowl.y>.2 && bowl.y<.75,'the bowl stays in the conversation frame');
    }
  }
  const show=api.filmFrameAt(18.2);
  for(const t of [18.2,18.7,19.35]){
    const frame=api.filmFrameAt(t),hand=frame.actors.find(a=>a.id==='town-0').contacts[1];
    const lip=project(hand.point,frame.camera,16/9);
    const notch=prop(frame,'saved-bowl').map((v,i)=>v+api.FILM_BOWL_CHIP[i]-api.FILM_BOWL_HOME[i]);
    assert.ok(Math.hypot(...notch.map((v,i)=>v-hand.point[i]))<.001,'the thumb meets the missing piece in the raised rim');
    assert.equal(hand.shape,'thumb');assert.deepEqual(frame.camera,show.camera);
    assert.deepEqual(prop(frame,'saved-bowl'),prop(show,'saved-bowl'));
    assert.ok(lip.x>.30&&lip.x<.70&&lip.y>.25&&lip.y<.73,'hold the thumb and notch above the subtitle');
  }
  const granary=api.filmFrameAt(48.95),guard=granary.actors.find(a=>a.id==='store-guard');
  const helmet=project([guard.x,guard.y,guard.z+1.75],granary.camera,16/9);
  assert.equal(granary.actors.find(a=>a.id==='queen').action,'point');
  assert.ok(helmet.x>.76 && helmet.x<.98 && helmet.y>.15 && helmet.y<.72);
});

test('the queen clears the line of sight to the cook and the sack throughout delivery',()=>{
  for(let i=0;i<70;i++){
    const frame=api.filmFrameAt(54+i/10),queen=frame.actors.find(a=>a.id==='queen');
    const cook=frame.actors.find(a=>a.id==='market-cook'),sack=frame.props.find(p=>p.id==='store-guard-cargo');
    for(const point of [[cook.x,cook.y,cook.z+1.7],sack.point]){
      assert.equal(rayHitsActor(frame.camera.eye,point,queen),false,'handoff blocked at '+frame.time);
    }
  }
});

test('the kitchen arrival and rice pour have room in landscape and portrait',()=>{
  for(const t of [54.05,54.5,55,56,57,58,59.4,60.43]){
    const frame=api.filmFrameAt(t),props=frame.props;
    const marks=frame.actors.filter(a=>['market-cook','store-guard'].includes(a.id))
      .map(a=>[a.id,[a.x,a.y,a.z+1.65*(a.scale||1)]]);
    marks.push(['sack',props.find(p=>p.id==='store-guard-cargo').point]);
    if(t===60.43)marks.push(['rice',props.find(p=>p.id==='kitchen-grain').point]);
    for(const aspect of [16/9,9/16])for(const [name,point] of marks) {
      const p=project(point,frame.camera,aspect);
      assert.ok(p.depth>.12&&p.x>.12&&p.x<.86&&p.y>.12&&p.y<.78,
        `${name} at ${t} must clear the picture edge in ${aspect}: ${p.x}, ${p.y}`);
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
      for(const guard of guards)assert.equal(rayHitsActor(frame.camera.eye,mark.p,guard),false,`${guard.id} must not hide ${label}`);
      for(const crown of crowns)assert.equal(rayHitsCrown(frame.camera.eye,mark.p,crown),false,`tree canopy must not hide ${label}`);
    }
  }
});

test('shot eleven keeps the queen facing the water courier with her face visible to camera',()=>{
  let previous;
  for(let tick=0;tick<160;tick++){
    const time=66+tick/40,frame=api.filmFrameAt(time);
    const queen=frame.actors.find(p=>p.id==='queen'),runner=frame.actors.find(p=>p.id==='ward-runner');
    const pose=api.storyActorPose(queen,time),head=worldPoint(queen,[pose.lean+.015,pose.hip[1]*.72,pose.shoulderZ+.67]);
    const cameraBearing=Math.atan2(frame.camera.eye[1]-queen.y,frame.camera.eye[0]-queen.x);
    assert.ok(Math.cos(queen.heading+pose.headYaw-cameraBearing)>.60,'keep her face in a front three-quarter angle');
    assert.ok(Math.hypot(queen.x-runner.x,queen.y-runner.y)>1.6,'do not walk past or through the courier');
    assert.equal(rayHitsActor(frame.camera.eye,head,runner),false,'courier must not hide the queen');
    if(previous!==undefined)assert.ok(Math.abs(Math.atan2(Math.sin(queen.heading-previous),Math.cos(queen.heading-previous)))<.12,
      'body heading should not snap or spin');
    previous=queen.heading;
    if(time>=67.2){
      assert.equal(queen.moving,false,'queen holds her speaking mark before proceeding');
      const towards=Math.atan2(runner.y-queen.y,runner.x-queen.x);
      assert.ok(Math.cos(queen.heading-towards)>.96,'queen addresses the courier');
    }
    for(const actor of [queen,runner]){
      const point=project([actor.x,actor.y,actor.z+1.75*actor.scale],frame.camera,16/9);
      assert.ok(point.depth>.12&&point.x>.12&&point.x<.88&&point.y>.12&&point.y<.80,'keep both actors in the shot');
    }
  }
});

test('action inserts show the stuck axle, clearing timber and third bowl strike without changing shot numbers',()=>{
  for(const t of [142.4,143.6,144.5,145.65]){
    const frame=api.filmFrameAt(t);
    assert.equal(frame.shot.number,19);
    const axle=[frame.cart.x-1.40,frame.cart.y+1.15,frame.cart.z+.59-frame.cart.sink];
    for(const aspect of [16/9,9/16]){
      const p=project(axle,frame.camera,aspect);
      assert.ok(p.depth>0&&p.x>.08&&p.x<.90&&p.y>.12&&p.y<.82,'axle stays above caption at '+t);
    }
  }
  assert.ok(api.filmFrameAt(142.4).cart.sink>.45);
  assert.ok(api.filmFrameAt(145.65).cart.sink<.001);
  for(const t of [210.4,211.4,211.7]){
    const frame=api.filmFrameAt(t);
    assert.equal(frame.shot.number,24);
    for(const aspect of [16/9,9/16]){
      const p=project(frame.winch.timber.point,frame.camera,aspect);
      assert.ok(p.depth>0&&p.x>.08&&p.x<.92&&p.y>.12&&p.y<.84,'timber stays in the insert at '+t);
    }
  }
  for(const t of [313.95,314.1,314.2,314.5]){
    const frame=api.filmFrameAt(t),bowl=frame.props.find(p=>p.id==='saved-bowl').point;
    assert.equal(frame.shot.number,34);
    for(const aspect of [16/9,9/16]){
      const rim=[bowl[0],bowl[1],bowl[2]+.165];
      const p=project(rim,frame.camera,aspect);
      assert.ok(p.depth>0&&p.x>.20&&p.x<.80&&p.y>.25&&p.y<.78,
        'rim stays clear of subtitles at '+t+' / '+aspect+' '+JSON.stringify(p));
    }
  }
});


test('the winch operator stays in both crops through his cue before cutting to Rin',()=>{
  const {x,y,z}=api.FILM_WINCH;
  for(const time of [108,108.5,108.99,109,109.25,110,112,113.99]){
    const frame=api.filmFrameAt(time),tham=frame.actors.find(a=>a.id==='engineer');
    const rin=frame.actors.find(a=>a.id==='scout');
    assert.equal(frame.subtitle?.speaker,'engineer');
    assert.ok(Math.hypot(frame.camera.eye[0]-rin.x,frame.camera.eye[1]-rin.y)>1.1,
      'the camera leaves room for Rin to walk out of the gate');
    for(const aspect of [16/9,9/16])for(const point of [[tham.x,tham.y,tham.z+1.68],[x,y,z]]) {
      const mark=project(point,frame.camera,aspect);
      assert.equal(rayHitsActor(frame.camera.eye,point,rin),false);
      assert.ok(mark.depth>.12&&mark.x>.13&&mark.x<.87&&mark.y>.12&&mark.y<.75,
        `Tham and the winch stay in frame at ${time} (${aspect})`);
    }
  }
  assert.equal(api.filmFrameAt(108.99).shotIndex,15);
  assert.equal(api.filmFrameAt(109).shotIndex,16);
  assert.deepEqual(api.filmFrameAt(108.99).camera.eye,api.filmFrameAt(109).camera.eye);
  const follow=api.filmFrameAt(115.5),rin=follow.actors.find(a=>a.id==='scout');
  const head=project([rin.x,rin.y,rin.z+1.65],follow.camera,9/16);
  assert.equal(follow.subtitle?.speaker,'scout');
  assert.ok(head.depth>.12&&head.x>.2&&head.x<.8&&head.y>.15&&head.y<.70);
});

test('Rin stays above captions for the bridge report while the wide establishing shot remains',()=>{
  const before=api.filmFrameAt(180.9);
  assert.deepEqual(Array.from(before.camera.eye),[3,-20,8]);
  for(let i=0;i<60;i++){
    const frame=api.filmFrameAt(181+i/10),rin=frame.actors.find(a=>a.id==='scout');
    assert.equal(frame.subtitle?.speaker,'scout');
    assert.equal(frame.shotIndex,21);
    for(const aspect of [16/9,9/16]){
      const mark=project([rin.x,rin.y,rin.z+1.62],frame.camera,aspect);
      assert.ok(mark.depth>1&&mark.x>.16&&mark.x<.85&&mark.y>.17&&mark.y<.72,
        `Rin must be visible in ${aspect} at ${frame.time}`);
    }
  }
});

test('Sai and Mali remain in frame as the path turns into the market',()=>{
  for(let i=0;i<100;i++){
    const frame=api.filmFrameAt(252+i/10);
    for(const id of ['mother','child']){
      const person=frame.actors.find(a=>a.id===id);
      for(const aspect of [16/9,9/16]){
        const mark=project([person.x,person.y,person.z+1.62*person.scale],frame.camera,aspect);
        assert.ok(mark.depth>1&&mark.x>.09&&mark.x<.90&&mark.y>.13&&mark.y<.73,
          `${id} must be visible in ${aspect} at ${frame.time}: ${mark.x}`);
      }
    }
  }
});

test('Tham grips the winch while speaking but waits without turning the drum',()=>{
  const {x,y,z,pegRadius}=api.FILM_WINCH;
  const peg=[x+.22,y+pegRadius,z];
  for(const time of [108,108.5,109,112,113.7]){
    const frame=api.filmFrameAt(time),tham=frame.actors.find(a=>a.id==='engineer');
    assert.equal(frame.subtitle?.speaker,'engineer');
    assert.equal(frame.winch.angle,0);
    assert.equal(frame.gateOpen,1);
    assert.ok(tham.contacts[0].weight>.94);
    const pose=api.storyActorPose(tham,time);
    const hand=worldPoint(tham,pose.hands[0]);
    assert.ok(Math.hypot(...hand.map((v,i)=>v-peg[i]))<.045,'the visible hand reaches the peg');
    assert.ok(!tham.moving,'the grip is stationary until the cue ends');
  }
  const later=api.filmFrameAt(118).actors.find(a=>a.id==='engineer');
  assert.equal(later.x,-5.4);
  assert.equal(later.y,-22);
  assert.equal(later.contacts?.[0],undefined);
});

test('the palace response insert keeps Saran and Rin visible until they leave together',()=>{
  const before=api.filmFrameAt(40);
  assert.equal(before.shot.number,6);
  assert.ok(before.camera.eye[2]<1.9,'the decision uses a low eye line');
  for(const t of [40.05,40.6,41.4,42.1]) {
    const f=api.filmFrameAt(t),king=f.actors.find(a=>a.id==='king');
    const head=landmarks(f,king).find(mark=>mark.name==='head').p;
    for(const other of f.actors.filter(a=>a.id==='commander'||a.id==='scout'))
      assert.equal(rayHitsActor(f.camera.eye,head,other),false,'the king is not hidden by a listener');
    for(const aspect of [16/9,9/16]){
      const mark=project(head,f.camera,aspect);
      assert.ok(mark.depth>.12&&mark.x>.12&&mark.x<.90&&mark.y>.13&&mark.y<.69,'king face in '+aspect+' at '+t);
    }
  }
  for(let i=0;i<77;i++){
    const frame=api.filmFrameAt(42.15+i*.05);
    assert.equal(frame.shot.number,6);
    assert.equal(frame.subtitle?.speaker,'king');
    assert.equal(frame.subtitle?.start,40);
    assert.equal(frame.subtitle?.end,46);
    for(const id of ['commander','scout']){
      const listener=frame.actors.find(a=>a.id===id);
      const other=frame.actors.find(a=>a.id===(id==='scout'?'commander':'scout'));
      const head=landmarks(frame,listener).find(m=>m.name==='head').p;
      assert.equal(rayHitsActor(frame.camera.eye,head,other),false);
      for(const aspect of [16/9,9/16]){
        const mark=project(head,frame.camera,aspect);
        assert.ok(mark.depth>.12&&mark.x>.06&&mark.x<.91&&mark.y>.20&&mark.y<.70,
          `${id} visible at ${frame.time} / ${aspect} (${mark.x}, ${mark.y})`);
      }
    }
  }
  assert.equal(api.filmFrameAt(42.2).actors.find(a=>a.id==='commander').action,'bow');
  assert.ok(api.filmFrameAt(45.95).actors.filter(a=>a.id==='commander'||a.id==='scout').every(a=>a.moving));
  assert.equal(api.filmFrameAt(46).shot.number,7);
});

test('the ration insert shows the tub and its bottom before the report, with the same timings',()=>{
  const {x,y,radius,height}=api.FILM_CAMP_RATION.tub;
  assert.deepEqual(Array.from(api.filmFrameAt(70).camera.eye),[-5.5,-82.35,3.45]);
  for(const time of [71.45,71.6,72,72.8,73.6,73.89]){
    const frame=api.filmFrameAt(time);
    assert.equal(frame.shot.number,12);
    assert.equal(frame.subtitle,null);
    for(const aspect of [16/9,9/16]){
      const ring=Array.from({length:12},(_,i)=>{
        const a=i*Math.PI/6;
        return project([x+radius*Math.cos(a),y+radius*Math.sin(a),height],frame.camera,aspect);
      });
      const bottom=project([x,y,.12],frame.camera,aspect);
      assert.ok(ring.every(m=>m.depth>.12&&m.x>.08&&m.x<.85&&m.y>.26&&m.y<.89));
      assert.ok(bottom.depth>.12&&bottom.x>.17&&bottom.x<.80&&bottom.y>.48&&bottom.y<.86);
      assert.ok(Math.max(...ring.map(m=>m.x))-Math.min(...ring.map(m=>m.x))>.21,
        `the tub reads in both crops at ${aspect}`);
    }
  }
  const report=api.filmFrameAt(74);
  assert.equal(report.shot.number,12);
  assert.notDeepEqual(report.camera.eye,api.filmFrameAt(73.89).camera.eye);
  assert.equal(report.subtitle?.speaker,'woundedEnemy');
  assert.equal(report.subtitle?.start,74);
  assert.equal(api.filmFrameAt(77).shot.number,13);
});

test('the camp conversation keeps the listeners and the rice pour clear of the foreground helmet',()=>{
  const speakers=['enemyCommander','woundedEnemy','north-1'];
  assert.equal(api.filmFrameAt(82.999).shot.number,13);
  assert.equal(api.filmFrameAt(89).shot.number,15);
  for(const time of [...Array.from({length:120},(_,i)=>83+i/20),85.85,86.55,88.999]){
    const frame=api.filmFrameAt(time);
    assert.equal(frame.shot.number,14);
    const cast=speakers.map(id=>frame.actors.find(a=>a.id===id));
    const extra=frame.actors.find(a=>a.id==='north-0');
    const points=cast.map(a=>[a.id,landmarks(frame,a).find(mark=>mark.name==='head').p]);
    const pouring=time>=85.85&&time<=86.55;
    if(pouring)points.push(['pot',api.FILM_CAMP_POT],...['officer-ration','officer-grain']
      .map(id=>[id,frame.props.find(prop=>prop.id===id).point]));
    for(const aspect of [16/9,9/16]){
      for(const [name,point] of points){
        const mark=project(point,frame.camera,aspect);
        assert.ok(mark.depth>.12&&mark.x>.10&&mark.x<.88&&mark.y>.075&&mark.y<.74,
          `${name} at ${time} stays clear of the crop and subtitle: ${mark.x}, ${mark.y}`);
        for(const actor of [...cast,extra].filter(a=>a.id!==name)){
          // The owner can touch the cup; animated fingers are part of the pour.
          const owner=actor.id==='enemyCommander'&&name==='officer-ration';
          if(!owner)assert.equal(rayHitsActor(frame.camera.eye,point,actor),false,`${actor.id} obscures ${name} at ${time}`);
        }
      }
      const helmet=landmarks(frame,extra).find(mark=>mark.name==='head').p;
      const edge=project([helmet[0]+.38,helmet[1],helmet[2]],frame.camera,aspect);
      assert.ok(edge.depth<=.12||edge.x<-.04,'keep the nearest helmet out of both crops');
    }
  }
  const cue=api.filmFrameAt(86).subtitle;
  assert.equal(cue.speaker,'enemyCommander');
  assert.equal(cue.start,82);
  assert.equal(cue.end,88);
});

test('the bridge camera clears the captain’s speaking gesture without changing the opening or winch cut',()=>{
  const initial=api.filmFrameAt(96.2).camera;
  assert.deepEqual(Array.from(initial.eye),[3.8,-17,7]);
  assert.deepEqual(Array.from(initial.target),[0,-30,1.5]);
  assert.ok(api.filmFrameAt(97.5).camera.eye[2]<7&&api.filmFrameAt(97.5).camera.eye[2]>5.5,
    'establish the gate, then move smoothly down before the cue');
  for(let i=0;i<140;i++){
    const frame=api.filmFrameAt(99+i/20);
    assert.equal(frame.shot.number,16);
    assert.equal(frame.subtitle.speaker,'commander');
    assert.equal(frame.subtitle.start,99);
    assert.equal(frame.subtitle.end,106);
    const sar=frame.actors.find(actor=>actor.id==='commander');
    assert.equal(sar.action,'point');
    const rin=frame.actors.find(actor=>actor.id==='scout');
    const points=[...landmarks(frame,sar).filter(mark=>!mark.name.startsWith('sole')),
      landmarks(frame,rin).find(mark=>mark.name==='head'),{name:'gate passage',p:[0,-31,0]}];
    for(const aspect of [16/9,9/16])for(const mark of points){
      const p=project(mark.p,frame.camera,aspect);
      assert.ok(p.depth>.12&&p.x>.11&&p.x<.88&&p.y>.13&&p.y<.72,
        `${mark.name} at ${frame.time} should clear the caption: ${p.x}, ${p.y}`);
    }
  }
  for(const time of [108,108.5,109,113.999]){
    const frame=api.filmFrameAt(time);
    assert.deepEqual(Array.from(frame.camera.eye),[-2,-25.6,2.30]);
    assert.equal(frame.subtitle.speaker,'engineer');
  }
  assert.equal(api.filmFrameAt(114).shot.number,17);
  assert.notDeepEqual(api.filmFrameAt(114).camera.eye,api.filmFrameAt(113.999).camera.eye);
});

test('the answering knocks lead from the shut gate to the dye works and landing without changing the cut timing',()=>{
  const {x,y,pierX,boatX,boatY}=api.FILM_DYER_YARD;
  assert.ok(y<-44&&x>6.05);
  assert.ok(boatY>-42&&boatY<-34);
  assert.deepEqual(Array.from(api.FILM_ANSWER_KNOCKS),[319.1,319.65,321.6]);
  assert.deepEqual(Array.from(api.filmFrameAt(319.1).camera.eye),[2.3,-17.2,2.7]);
  assert.equal(api.filmFrameAt(317.999).shot.number,34);
  assert.equal(api.filmFrameAt(322).shot.number,36);
  for(const time of [319.48,319.65,320,321,321.6,321.999]){
    const frame=api.filmFrameAt(time);
    assert.equal(frame.shot.number,35);
    assert.equal(frame.gateOpen,0);
    assert.ok(frame.camera.eye[0]>6.05,'view the outside shoreline from beyond the bridge parapet');
    for(const a of [16/9,9/16])for(const [id,point] of [
      ['roof',[x,y,4.05]],['fabric',[x,y+2.83,1.65]],['vat',[x+1.9,y+1.63,.91]],
      ['pier',[pierX,-41.55,.24]],['boat',[boatX,boatY,-.20]]
    ]){
      const p=project(point,frame.camera,a);
      assert.ok(p.depth>.12&&p.x>.10&&p.x<.90&&p.y>.08&&p.y<.74,
        `${id} at ${time} / ${a} stays above the captions: ${p.x}, ${p.y}`);
    }
  }
});

test('the side camera holds the guard lowering the shield and then raising the same bag in both crops',()=>{
  for(const t of [49.27,49.45,49.64,49.88,49.91,50.2,50.46,51.15,52.1]){
    const f=api.filmFrameAt(t),guard=f.actors.find(a=>a.id==='store-guard');
    const shield=f.props.find(a=>a.id==='store-guard-rested-shield');
    const sack=f.props.find(a=>a.id==='store-guard-cargo');
    assert.equal(f.shot.number,8);
    assert.ok(guard.stagedShield&&shield&&sack);
    for(const a of [16/9,9/16])for(const [name,point] of [
      ...(t<=50.46?[['held or resting shield',shield.point]]:[]),['sack',sack.point],
      ['guard',landmarks(f,guard).find(m=>m.name==='head').p]
    ]){
      const p=project(point,f.camera,a);
      assert.ok(p.depth>.12&&p.x>.13&&p.x<.88&&p.y>.075&&p.y<.77,
        `${name} should be readable at ${t} / ${a}: ${p.x}, ${p.y}`);
    }
  }
});

test('the granary opening holds the queen and the hatch before revealing the receiving guard',()=>{
  for(const t of [46.55,47.35,47.7,48.04]){
    const f=api.filmFrameAt(t),q=f.actors.find(x=>x.id==='queen'),k=f.actors.find(x=>x.id==='granary-keeper'),p=api.storyActorPose(q,t);
    const head=landmarks(f,q).find(m=>m.name==='head').p;
    const hatch=f.props.find(x=>x.id==='store-hatch').point;
    const handle=q.contacts[0].point;
    for(const aspect of [16/9,9/16])for(const [name,pt] of [['queen',head],['hatch',hatch],['hand',handle]]){
      const o=project(pt,f.camera,aspect);
      assert.ok(o.depth>.12&&o.x>.08&&o.x<.87&&o.y>.09&&o.y<.79,name+' at '+t+' is clipped at '+axis(o)+' ratio '+aspect);
    }
    assert.ok(Math.hypot(k.x-f.camera.eye[0],k.y-f.camera.eye[1])>Math.hypot(q.x-f.camera.eye[0],q.y-f.camera.eye[1]),
      'the keeper stays behind rather than dominating the foreground');
    if(t>=47.35){
      const [dx,dy]=[f.camera.eye[0]-q.x,f.camera.eye[1]-q.y],facing=q.heading+p.headYaw;
      const view=(dx*Math.cos(facing)+dy*Math.sin(facing))/Math.hypot(dx,dy);
      assert.ok(view>.24,'queen turns her speaking face to camera at '+t+' view '+view);
      assert.equal(k.action,'idle');
    }
  }
});
function axis({x,y}){return x.toFixed(2)+','+y.toFixed(2);}

test('Rin reports visibly and turns to point out the road without a listener masking the view',()=>{
  for(const t of [36.05,36.65,37.75,38.15,38.47,38.75,39.10,39.72]){
    const f=api.filmFrameAt(t),rin=f.actors.find(a=>a.id==='scout');
    const head=landmarks(f,rin).find(m=>m.name==='head').p;
    const pose=api.storyActorPose(rin,t),heading=rin.heading+pose.headYaw;
    const dx=f.camera.eye[0]-rin.x,dy=f.camera.eye[1]-rin.y;
    assert.ok((dx*Math.cos(heading)+dy*Math.sin(heading))/Math.hypot(dx,dy)>.34,'Rin face at '+t);
    for(const a of f.actors.filter(x=>x.id==='king'||x.id==='commander'))
      assert.equal(rayHitsActor(f.camera.eye,head,a),false,'Rin visible at '+t);
    for(const a of [16/9,9/16]){
      const mark=project(head,f.camera,a);
      assert.ok(mark.depth>.12&&mark.x>.12&&mark.x<.86&&mark.y>.13&&mark.y<.76,`Rin framing at ${t} ratio ${a}: ${JSON.stringify(mark)}`);
    }
    assert.equal(f.subtitle?.speaker,'scout');
  }
});

test('the stuck cart gives each speaker a clear face and shows the flooded axle between replies',()=>{
  for(const [id,times] of [['child',[24.11,25.0,26.85]],['mother',[29.09,31.6,34.5]]]){
    for(const t of times){
      const f=api.filmFrameAt(t),a=f.actors.find(x=>x.id===id),head=landmarks(f,a).find(x=>x.name==='head').p;
      const pose=api.storyActorPose(a,t),facing=a.heading+pose.headYaw;
      const dx=f.camera.eye[0]-a.x,dy=f.camera.eye[1]-a.y;
      assert.ok((dx*Math.cos(facing)+dy*Math.sin(facing))/Math.hypot(dx,dy)>.55,id+' face at '+t);
      assert.equal(f.subtitle?.speaker,id);
      for(const aspect of [16/9,9/16]){
        const q=project(head,f.camera,aspect);
        assert.ok(q.depth>.2&&q.x>.1&&q.x<.9&&q.y>.11&&q.y<.80,JSON.stringify({id,t,aspect,q}));
      }
    }
  }
  const r=api.filmFrameAt(28.15),mark=[r.cart.x-1.2,r.cart.y+1.15,.59-r.cart.sink];
  assert.ok(mark[2]<.065);
  for(const aspect of [16/9,9/16]){
    const q=project(mark,r.camera,aspect);
    assert.ok(q.depth>.4&&q.x>.12&&q.x<.88&&q.y>.15&&q.y<.72,JSON.stringify(q));
  }
});

test('Pa Pan faces Mali and neither face is lost when Mali returns to the pottery stall',()=>{
  for(let n=0;n<70;n++){
    const t=272+n*.1,frame=api.filmFrameAt(t);
    const potter=frame.actors.find(a=>a.id==='town-0'),child=frame.actors.find(a=>a.id==='child');
    assert.equal(frame.shot.number,30);
    assert.equal(frame.subtitle.speaker,'town-0');
    const direction=Math.atan2(child.y-potter.y,child.x-potter.x);
    assert.equal(potter.moving,false,'inside the greeting the potter stays at the stall');
    assert.ok(Math.cos(direction-potter.heading)>.8,'body stays oriented toward Mali at '+t);
    for(const who of [potter,child]){
      const head=landmarks(frame,who).find(p=>p.name==='head').p;
      for(const ratio of [16/9,9/16]){
        const image=project(head,frame.camera,ratio);
        assert.ok(image.depth>0&&image.x>.15&&image.x<.85&&image.y>.06&&image.y<.70,
          who.id+' stays below the top edge and above the caption at '+t);
      }
      const other=frame.actors.filter(a=>a.id!==who.id&&a.visible!==false);
      assert.ok(other.every(a=>!rayHitsActor(frame.camera.eye,head,a)),who.id+' face is unobstructed at '+t);
    }
  }
});

test('Mali and the chipped rim are readable together, and Mali looks up to ask the potter',()=>{
  const f=api.filmFrameAt,town=fr=>fr.actors.find(a=>a.id==='town-0'),child=fr=>fr.actors.find(a=>a.id==='child');
  const before=f(282.3),ask=f(284.1),after=f(287.3),lastGreeting=f(278.4);
  assert.ok(child(before).gazeTarget[2]<.95);
  assert.ok(child(ask).gazeTarget[2]>1.55);
  assert.ok(Math.hypot(child(ask).gazeTarget[0]-town(ask).x,child(ask).gazeTarget[1]-town(ask).y)<1e-9);
  assert.ok(child(after).gazeTarget[2]<.95);
  assert.ok(Math.hypot(town(lastGreeting).gazeTarget[0]-child(lastGreeting).x,town(lastGreeting).gazeTarget[1]-child(lastGreeting).y)<1e-9);
  for(let i=0;i<70;i++){
    const fr=f(281+i*.1),a=child(fr),mark=landmarks(fr,a).find(p=>p.name==='head').p;
    assert.equal(fr.subtitle.speaker,'child');assert.equal(fr.shot.number,31);
    const dx=fr.camera.eye[0]-a.x,dy=fr.camera.eye[1]-a.y;
    assert.ok((dx*Math.cos(a.heading)+dy*Math.sin(a.heading))/Math.hypot(dx,dy)>-.10,'camera sees face in profile or better');
    if(i>10&&i<65)assert.ok(a.contacts[0]?.weight>.8,'thumb stays by the chipped rim when Mali looks up');
    for(const ratio of [16/9,9/16])for(const point of [mark,api.FILM_BOWL_CHIP]){
      const p=project(point,fr.camera,ratio);
      assert.ok(p.depth>0&&p.x>.15&&p.x<.85&&p.y>.08&&p.y<.72,'head and chip remain above the caption');
    }
    assert.ok(fr.actors.filter(p=>p.id!==a.id&&p.visible!==false).every(p=>!rayHitsActor(fr.camera.eye,mark,p)));
  }
});

test('the last shot holds both faces above the dialogue and the end card in landscape and portrait',()=>{
  for(let i=0;i<=140;i++){
    const t=Math.min(335.999,322+i*.1),f=api.filmFrameAt(t);
    assert.equal(f.shot.number,36);
    const family=['mother','child'].map(id=>f.actors.find(a=>a.id===id));
    for(const a of family){
      const h=landmarks(f,a).find(m=>m.name==='head').p;
      const eyes=[h[0],h[1],h[2]-.04*a.scale];
      for(const ratio of [16/9,9/16]){
        const place=project(eyes,f.camera,ratio);
        assert.ok(place.depth>0&&place.depth<2.88,'hold a consistent two-shot instead of a distant wide shot');
        assert.ok(place.x>.12&&place.x<.88&&place.y>.11&&place.y<.63,a.id+' eyes stay in the protected picture area at '+t);
      }
      assert.ok(f.actors.filter(other=>a.id!==other.id&&other.visible!==false).every(other=>!rayHitsActor(f.camera.eye,eyes,other)),a.id+' face stays clear of foreground at '+t);
    }
  }
});

test('the market introduction moves in for Yai Un’s question without obscuring faces or the chipped rim',()=>{
  for(let i=0;i<59;i++){
    const t=7.05+i*.1,frame=api.filmFrameAt(t);
    assert.equal(frame.shot.number,2);assert.equal(frame.subtitle.speaker,'town-1');
    for(const who of ['town-0','town-1']){
      const a=frame.actors.find(b=>b.id===who),head=landmarks(frame,a).find(p=>p.name==='head').p;
      for(const ratio of [16/9,9/16]){
        const p=project(head,frame.camera,ratio);
        assert.ok(p.depth>0&&p.x>.10&&p.x<.90&&p.y>.038&&p.y<.64,who+' face protected at '+t);
        if(who==='town-1'&&t>=8.10)assert.ok(p.depth<3.05,'the speaker is closer in the dialogue beat');
      }
      assert.ok(frame.actors.filter(b=>b.id!==who&&b.visible!==false).every(b=>!rayHitsActor(frame.camera.eye,head,b)),who+' unobstructed at '+t);
    }
    for(const r of [16/9,9/16]){
      const p=project(api.FILM_BOWL_CHIP,frame.camera,r);
      assert.ok(p.x>.10&&p.x<.88&&p.y>.38&&p.y<.74,'the chip stays above the subtitle at '+t);
    }
  }
});

test('the fountain turn shows Mali in profile when pointing and reveals the potter awning within the same shot',()=>{
  for(let tick=0;tick<100;tick++){
    const time=262+tick/10,frame=api.filmFrameAt(time),camera=frame.camera;
    const mali=frame.actors.find(a=>a.id==='child'),pose=api.storyActorPose(mali,time);
    const marks=landmarks(frame,mali),head=marks.find(m=>m.name==='head');
    assert.equal(frame.shot.number,29);
    if(time>=265&&time<269){
      const dx=camera.eye[0]-mali.x,dy=camera.eye[1]-mali.y,face=mali.heading+pose.headYaw;
      assert.ok((dx*Math.cos(face)+dy*Math.sin(face))/Math.hypot(dx,dy)>.43,
        'the second pointing beat shows a recognisable three-quarter profile');
      assert.ok(!frame.actors.some(a=>a.visible!==false&&a.id!=='child'&&rayHitsActor(camera.eye,head.p,a)),
        'foreground walkers do not block her face on the pointing beat');
    }
    for(const aspect of [16/9,1,9/16]){
      const safe=(point,left=.03,right=.97)=>{
        const p=project(point,camera,aspect);
        assert.ok(p.depth>.12&&p.x>left&&p.x<right&&p.y>.1&&p.y<.78,
          `${point} outside the subtitle-safe picture at ${time}, aspect ${aspect}`);
      };
      if(time<269)safe(head.p,.08,.93);
      if(time<265)safe([-19,-8,1.60],.1,.9);
      if(time>=265&&time<269)for(const mark of marks.filter(m=>m.name.startsWith('hand')))safe(mark.p);
      if(time>=270.9)safe([-22.91,-4.18,2.22]);
    }
  }
});

test('the bread shot keeps the baker and the reserved pair readable, then shows the courier handoff',()=>{
  for(let tick=0;tick<70;tick++){
    const time=89+tick/10,frame=api.filmFrameAt(time),camera=frame.camera;
    const baker=frame.actors.find(a=>a.id==='town-2'),courier=frame.actors.find(a=>a.id==='town-5');
    const head=actor=>landmarks(frame,actor).find(mark=>mark.name==='head').p;
    const prop=id=>frame.props.find(item=>item.id===id).point;
    assert.equal(frame.shot.number,15);
    if(time<92.6){
      const dx=camera.eye[0]-baker.x,dy=camera.eye[1]-baker.y;
      const face=baker.heading+api.storyActorPose(baker,time).headYaw;
      assert.ok((dx*Math.cos(face)+dy*Math.sin(face))/Math.hypot(dx,dy)>.53,'baker shows his face while setting aside the two pieces');
      assert.ok(!frame.actors.some(a=>a.visible!==false&&a.id!==baker.id&&rayHitsActor(camera.eye,head(baker),a)));
    }
    for(const aspect of [16/9,1,9/16]){
      const safe=(point,tag)=>{
        const p=project(point,camera,aspect);
        assert.ok(p.depth>.12&&p.x>.06&&p.x<.94&&p.y>.045&&p.y<.70,
          `${tag} must stay above subtitles at ${time} for aspect ${aspect}`);
        return p;
      };
      if(time<92.6)safe(head(baker),'baker');
      const loaves=['reserved-first','reserved-second'].map(id=>safe(prop(id),id));
      if(time>=92.4)assert.ok(Math.hypot(loaves[0].x-loaves[1].x,loaves[0].y-loaves[1].y)>.028,
        'both reserved pieces read separately');
      if(time>=93.8){
        safe(head(courier),'courier');
        safe(prop('courier-loaf'),'courier loaf');
      }
    }
  }
});

test('Sai looks toward Rin while asking for help and the wagon stays readable in both orientations',()=>{
  for(let tick=0;tick<130;tick++){
    const time=120+tick/10,frame=api.filmFrameAt(time),cam=frame.camera;
    const sai=frame.actors.find(a=>a.id==='mother'),mali=frame.actors.find(a=>a.id==='child'),rin=frame.actors.find(a=>a.id==='scout');
    assert.equal(frame.shot.number,18);
    if(time<129.9)assert.equal(sai.action,'inspect','preserve the authored stance beside the cart');
    if(time>=123.22&&time<129.5){
      assert.equal(frame.subtitle.speaker,'mother');
      assert.equal(sai.gazeTarget[0],rin.x);
      assert.equal(sai.gazeTarget[1],rin.y);
    }
    if(time>=123.25&&time<=126.55){
      const pose=api.storyActorPose(sai,time),face=sai.heading+pose.headYaw,dx=cam.eye[0]-sai.x,dy=cam.eye[1]-sai.y;
      assert.ok((dx*Math.cos(face)+dy*Math.sin(face))/Math.hypot(dx,dy)>.47,
        'the voiced request starts from a readable three-quarter angle');
    }
    for(const aspect of [16/9,1,9/16]){
      for(const actor of [sai,mali]){
        const mark=landmarks(frame,actor).find(q=>q.name==='head').p,p=project(mark,cam,aspect);
        assert.ok(p.depth>.12&&p.x>.1&&p.x<.9&&p.y>.13&&p.y<.73,`${actor.id} face stays in view at ${time}`);
        if(time>=123.3&&time<130)assert.ok(!frame.actors.some(a=>a.id!==actor.id&&a.visible!==false&&rayHitsActor(cam.eye,mark,a)));
      }
    }
  }
  assert.equal(api.filmFrameAt(133.001).shot.number,19);
  assert.equal(api.filmFrameAt(133.001).actors.find(a=>a.id==='mother').gazeTarget,null);
});

test('the market question holds both faces in a close two-shot above Thai captions',()=>{
  for(let i=0;i<48;i++){
    const t=290.05+i*.2,frame=api.filmFrameAt(t);
    assert.equal(frame.shot.number,32);
    const faces=['mother','child'].map(id=>landmarks(frame,frame.actors.find(a=>a.id===id))
      .find(x=>x.name==='head').p);
    for(const ratio of [16/9,1,9/16]){
      const facing=faces.map(p=>project(p,frame.camera,ratio));
      for(const p of facing)assert.ok(p.depth>.12&&p.depth<3.55&&p.x>.07&&p.x<.93&&p.y>.12&&p.y<.72,
        'both story faces stay readable at '+t+' for '+ratio);
      assert.ok(Math.abs(facing[0].x-facing[1].x)>.16,'mother and child remain visually separate');
    }
  }
});

test('the ward camera separates Pim from the helper while the bed is being readied',()=>{
  for(let i=0;i<20;i++){
    const t=61.05+i*.08,frame=api.filmFrameAt(t);
    assert.equal(frame.shot.number,10);
    const heads=['medic','ward-orderly'].map(id=>landmarks(frame,frame.actors.find(x=>x.id===id))
      .find(x=>x.name==='head').p);
    for(const ar of [16/9,1,9/16]){
      const pair=heads.map(p=>project(p,frame.camera,ar));
      for(const p of pair)assert.ok(p.depth>.12&&p.x>.12&&p.x<.88&&p.y>.12&&p.y<.70);
      assert.ok(pair[0].x-pair[1].x>.056,'Pim’s face has its own screen space at '+t+' for '+ar);
    }
  }
});

test('Rin points in profile before the camera reveals the distant wagon',()=>{
  for(let i=0;i<120;i++){
    const t=114+i*.05,frame=api.filmFrameAt(t),cam=frame.camera;
    assert.equal(frame.shot.number,17);
    const rin=frame.actors.find(a=>a.id==='scout');
    const head=landmarks(frame,rin).find(mark=>mark.name==='head').p;
    assert.ok(!frame.actors.some(a=>a.id!==rin.id&&a.visible!==false&&rayHitsActor(cam.eye,head,a)),
      'Rin stays clear of passing extras at '+t);
    if(t>=115&&t<=116.30){
      assert.equal(frame.subtitle.speaker,'scout');
      const facing=rin.heading+api.storyActorPose(rin,t).headYaw;
      const dx=cam.eye[0]-rin.x,dy=cam.eye[1]-rin.y;
      assert.ok((dx*Math.cos(facing)+dy*Math.sin(facing))/Math.hypot(dx,dy)>.2,
        'the line starts on her pointing profile, not the back of her head');
    }
    for(const aspect of [16/9,1,9/16]){
      const p=project(head,cam,aspect);
      assert.ok(p.depth>.12&&p.x>.11&&p.x<.89&&p.y>.12&&p.y<.68,'Rin is framed above subtitles at '+t);
      if(t>=119.2){
        const wagon=project([frame.cart.x,frame.cart.y,1.4],cam,aspect);
        assert.ok(wagon.depth>p.depth&&wagon.x-p.x>.17&&wagon.x<.94&&wagon.y>.18&&wagon.y<.68,
          'the distant wagon enters the viewer’s frame ahead of Rin before the cut');
      }
    }
  }
  assert.match(api.filmFrameAt(113.95).camera.label,/รินพบเกวียน/);
  assert.equal(api.filmFrameAt(113.95).camera.fov,44,'retain Tham’s closer winch insert');
  assert.equal(api.filmFrameAt(120).shot.number,18);
});
