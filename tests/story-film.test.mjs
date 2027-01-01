import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film'])vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context);
vm.runInContext('globalThis.filmInternals={dialogue:FILM_DIALOGUE,shots:FILM_SHOTS,actors:FILM_ACTORS};',context);
const {STORY_FILM,CinematicStory,filmInternals,filmShotIndex}=context;
const plain=value=>JSON.parse(JSON.stringify(value));
const kitchen=vm.runInContext('FILM_KITCHEN',context);
const actor=(frame,id)=>frame.actors.find(a=>a.id===id);
const allowedActions=new Set(['idle','walk','run','talk','point','kneel','carry','work','shield','attack','bow','wave','pull','pickup','setdown','inspect','tap','sit']);

function facingAt(def,time){
  const position=context.filmPathSample(def.path,time,def.heading),pose=context.filmActionAt(def,time,position);
  return context.filmFacing(def,time,position,pose,context.filmTargetAt(pose.clip?.lookAt,time));
}

test('an overlapping cue turns from the actual activation boundary and survives reverse seeking',()=>{
  const def={id:'turn-review',heading:0,path:[[0,0,0],[5,0,0]],actions:[
    {start:0,end:2,action:'idle',lookAt:[1,0]},
    {start:1.8,end:4,action:'idle',lookAt:[-1,0]}
  ]};
  assert.equal(facingAt(def,1.99),0);
  assert.ok(Math.abs(facingAt(def,2))<1e-6,'a queued cue must not start halfway through its turn');
  let previous=facingAt(def,1.95);
  for(let time=1.95;time<=2.6;time+=1/60){
    const heading=facingAt(def,time),step=Math.atan2(Math.sin(heading-previous),Math.cos(heading-previous));
    assert.ok(Math.abs(step)<.23,'the body rotates continuously at the sampling rate');previous=heading;
  }
  assert.ok(Math.abs(Math.abs(facingAt(def,2.6))-Math.PI)<1e-6);
  const middle=facingAt(def,2.14);facingAt(def,4.8);facingAt(def,.2);
  assert.equal(facingAt(def,2.14),middle);
});

test('all reported premiere pickup, stop and conversation turns stay continuous at 60fps',()=>{
  const windows=[['store-guard',49.98],['ward-orderly',65.6],['enemyCommander',84],['enemyCommander',89],
    ['scout',132.25],['commander',224.133],['town-0',271.366],['town-0',279.133],['town-0',280.9],
    ...Array.from({length:8},(_,i)=>['north-'+i,278.133+i*.47])];
  for(const [id,at]of windows){
    const def=filmInternals.actors.find(actor=>actor.id===id);let previous=facingAt(def,at-.6);
    for(let tick=1;tick<=72;tick++){
      const time=at-.6+tick/60,heading=facingAt(def,time);
      const step=Math.atan2(Math.sin(heading-previous),Math.cos(heading-previous));
      assert.ok(Math.abs(step)<.30,`${id} reverses instantly at ${time}: ${step} radians`);previous=heading;
    }
  }
});

test('the opening episode has twelve adjacent scenes and a distinct named cast',()=>{
  assert.ok(STORY_FILM.duration>=300);
  assert.equal(STORY_FILM.scenes.length,12);
  assert.equal(STORY_FILM.scenes[0].start,0);
  assert.equal(STORY_FILM.scenes.at(-1).end,STORY_FILM.duration);
  const ids=new Set();
  for(let i=0;i<STORY_FILM.scenes.length;i++){
    const scene=STORY_FILM.scenes[i];
    assert.ok(scene.end>scene.start);
    assert.ok(scene.title&&scene.location&&scene.objective&&scene.summary);
    assert.ok(!ids.has(scene.id));ids.add(scene.id);
    if(i)assert.equal(scene.start,STORY_FILM.scenes[i-1].end);
  }
  assert.equal(new Set(STORY_FILM.cast.map(c=>c.id)).size,10);
  for(const role of ['king','queen','commander','scout','engineer','healer','child','enemy-commander'])assert.ok(STORY_FILM.cast.some(c=>c.role===role),role);
});

test('preview starts at the first scene and seek/sample never depend on play history',()=>{
  const film=new CinematicStory();
  assert.equal(film.time,0);
  assert.equal(film.sceneIndex,0);
  assert.equal(film.finished,false);
  const opening=plain(film.sample());
  const middle=plain(film.sample(167.25));
  assert.equal(film.time,0,'reading a preview must not change the playback clock');
  for(let i=0;i<800;i++)film.step(.25);
  assert.deepEqual(plain(film.sample(167.25)),middle);
  film.seek(297);film.seek(17);film.seek(167.25);
  assert.deepEqual(plain(film.sample()),middle);
  assert.deepEqual(plain(film.restart()),opening);
  assert.equal(film.finished,false);
  const mutated=film.sample(170);mutated.actors[0].x=999;mutated.camera.eye[0]=999;
  assert.notEqual(film.sample(170).actors[0].x,999);
  assert.notEqual(film.sample(170).camera.eye[0],999);
});

test('every sampled frame has finite geometry, a readable camera and renderer-supported actions',()=>{
  const film=new CinematicStory();
  for(let t=0;t<=STORY_FILM.duration;t+=.5){
    const frame=film.sample(t);
    assert.equal(frame.time,t);
    assert.equal(frame.scene,STORY_FILM.scenes[frame.sceneIndex]);
    assert.ok(frame.gateOpen>=0&&frame.gateOpen<=1);
    assert.ok(frame.camera.fov>=30&&frame.camera.fov<=65);
    assert.ok(frame.camera.label);
    for(const values of [frame.camera.eye,frame.camera.target])assert.ok(values.length===3&&values.every(Number.isFinite));
    assert.ok(Math.hypot(...frame.camera.eye.map((v,i)=>v-frame.camera.target[i]))>1);
    assert.equal(new Set(frame.actors.map(a=>a.id)).size,frame.actors.length);
    for(const a of frame.actors){
      for(const key of ['x','y','z','heading','scale','actionTime','travel'])assert.ok(Number.isFinite(a[key]),`${a.id}.${key} at ${t}`);
      assert.ok(allowedActions.has(a.action),`${a.id}: ${a.action}`);
      assert.ok(a.actionTime>=0&&a.travel>=0&&a.scale>0);
      if(a.previousAction)assert.ok(allowedActions.has(a.previousAction)&&Number.isFinite(a.previousActionTime));
    }
    for(const cart of [frame.cart,frame.supplyCart])for(const key of ['x','y','z','rotation','travel'])assert.ok(Number.isFinite(cart[key]));
  }
});

test('camera shots cover the timeline without gaps and subtitles identify exactly one actor',()=>{
  const film=new CinematicStory();
  let end=0;
  for(const shot of filmInternals.shots){assert.equal(shot.start,end);assert.ok(shot.end>shot.start);end=shot.end;}
  assert.equal(end,STORY_FILM.duration);
  let lastLineEnd=0;
  for(const [start,end,speaker,text] of filmInternals.dialogue){
    assert.ok(start>=lastLineEnd,'dialogue must not overlap');
    assert.ok(end-start>=4,'a line needs a readable on-screen duration');
    assert.ok(text.length>0&&[...STORY_FILM.cast,...STORY_FILM.supportingCast].some(c=>c.id===speaker));
    const frame=film.sample((start+end)/2);
    assert.equal(frame.subtitle.speaker,speaker);
    assert.equal(frame.subtitle.text,text);
    assert.equal(frame.actors.filter(a=>a.speaking).length,1);
    assert.equal(actor(frame,speaker).speaking,true);
    lastLineEnd=end;
  }
});

test('editing scenes are camera cuts with fresh seek-safe timing metadata',()=>{
  const film=new CinematicStory(),shots=filmInternals.shots;
  assert.equal(shots.length,36);
  for(const [index,shot] of shots.entries()){
    for(const time of [shot.start,shot.start+(shot.end-shot.start)/2,shot.end-.00001]){
      const frame=film.sample(time);
      assert.equal(filmShotIndex(time),index);
      assert.equal(frame.shotIndex,index);
      assert.deepEqual(plain(frame.shot),{index,number:index+1,total:shots.length,start:shot.start,end:shot.end,
        duration:shot.end-shot.start,elapsed:time-shot.start,remaining:shot.end-time,label:shot.label});
      assert.equal(frame.camera.label,frame.shot.label);
      assert.equal(frame.scene,STORY_FILM.scenes[frame.sceneIndex],'story chapters keep their own meaning');
    }
    if(index)assert.equal(filmShotIndex(shot.start-.00001),index-1);
  }
  assert.equal(filmShotIndex(-1),0);
  assert.equal(filmShotIndex(NaN),0);
  for(const time of [STORY_FILM.duration,999]){
    const frame=film.sample(time);
    assert.equal(filmShotIndex(time),shots.length-1);
    assert.equal(frame.shotIndex,shots.length-1);
    assert.equal(frame.shot.elapsed,frame.shot.duration);
    assert.equal(frame.shot.remaining,0);
  }
  const original=plain(film.sample(8).shot),changed=film.sample(8);
  changed.shot.number=999;changed.shot.label='changed';changed.shot.start=-999;
  assert.deepEqual(plain(film.sample(8).shot),original,'inspector edits cannot mutate film timing');
  film.seek(299);film.seek(8);assert.deepEqual(plain(film.sample().shot),original);
});

test('road life is already in motion before the opening and the mother-child camera cut',()=>{
  const film=new CinematicStory(),refugees=filmInternals.actors.filter(a=>a.id.startsWith('citizen-'));
  assert.equal(refugees.length,10);
  for(const def of refugees){
    assert.ok(def.path[0][0]<-5,`${def.id} needs walking history before the first frame`);
    assert.ok(def.steps[0].start<0,'planted-foot planning must include the pre-roll');
  }
  for(const time of [0,7.95,8,8.05,12,18.9]){
    const frame=film.sample(time),people=frame.actors.filter(a=>a.id.startsWith('citizen-'));
    assert.ok(people.every(a=>a.moving&&a.speed>=.9&&a.speed<=1.4),`ordinary walking, not waiting or crawling at ${time}`);
    assert.ok(people.every(a=>a.footwork&&a.footwork.weight>.9),'steps must be established, not fading in for the camera');
    assert.ok(new Set(people.map(a=>a.speed.toFixed(2))).size>=7,'solo walkers and companion groups have different paces');
    assert.ok(new Set(people.map(a=>a.x.toFixed(1))).size>=7,'the crowd must not become two fixed columns');
    const ahead=film.sample(time+.1);
    for(const a of people){
      const b=actor(ahead,a.id);
      assert.ok(Math.hypot(b.x-a.x,b.y-a.y)>.085,`${a.id} must continue through the cut`);
    }
    for(const [first,second] of [['citizen-1','citizen-2'],['citizen-5','citizen-6']]){
      const a=actor(frame,first),b=actor(frame,second),distance=Math.hypot(a.x-b.x,a.y-b.y);
      assert.ok(distance>.8&&distance<1.2,'companions stay together with personal space');
    }
  }
  for(const time of [0,8]){
    const people=film.sample(time).actors.filter(a=>a.id.startsWith('citizen-'));
    const north=people.map(a=>a.y).sort((a,b)=>a-b),gaps=north.slice(1).map((y,i)=>y-north[i]);
    assert.ok(Math.max(...gaps)>5&&Math.min(...gaps)<.6,'small groups and open gaps must replace uniform queue spacing');
    const phases=people.map(a=>(a.footwork.phase%(Math.PI*2)).toFixed(1));
    assert.ok(new Set(phases).size>=6,'independent footfalls must not share a march beat');
  }
  for(const time of [0,8]){
    const ordinary=film.sample(time).actors.filter(a=>/^(citizen-|town-|district-|promenade-)/.test(a.id));
    assert.ok(ordinary.filter(a=>a.moving&&a.speed>.15).length>ordinary.length/2,`most pedestrians are active at ${time}`);
    assert.ok(ordinary.some(a=>!a.moving&&['talk','inspect','work'].includes(a.action)),
      'a living city also has people browsing and working, rather than everyone walking');
  }
  const opening=plain(film.sample(0)),familyCut=plain(film.sample(8));
  film.seek(236);film.seek(8);assert.deepEqual(plain(film.sample()),familyCut);
  film.seek(19);assert.deepEqual(plain(film.restart()),opening);
});

test('actors never teleport between scenes or waypoints, and remain on the authored streets',()=>{
  const film=new CinematicStory(),cuts=new Set(STORY_FILM.scenes.slice(1).map(s=>s.start));
  for(const def of filmInternals.actors)for(const point of def.path)if(point[0]>0&&point[0]<STORY_FILM.duration)cuts.add(point[0]);
  for(const time of cuts){
    const before=film.sample(time-.00001),after=film.sample(time+.00001);
    for(let i=0;i<before.actors.length;i++){
      const a=before.actors[i],b=after.actors[i];
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.001,`${a.id} jumps at ${time}`);
    }
  }
  for(let time=0;time<=STORY_FILM.duration;time+=.25){
    const frame=film.sample(time);
    for(const a of [...frame.actors,frame.cart,frame.supplyCart]){
      if(Math.abs(a.y+28)<.8)assert.ok(Math.abs(a.x)<4.9,`wall crossed by ${a.id||'cart'} at ${time}`);
      if(frame.gateOpen<.3)assert.ok(Math.abs(a.y+28)>.65,`closed gate crossed at ${time}`);
      if(a.y>=-42.8&&a.y<=-33.2){
        assert.ok(Math.abs(a.x)<5.7,`river crossed outside bridge at ${time}`);
        assert.ok(Math.abs(a.z-.28)<.00001,`bridge elevation missing at ${time}`);
      }
      // Solid structures; their forecourts and the y=12 / y=-14 lanes are open.
      assert.ok(!(a.x>-28&&a.x<-18&&a.y>20.5&&a.y<27.5),'inside granary');
      assert.ok(!(a.x>19.4&&a.x<28.6&&a.y>13.95&&a.y<20.05),'inside infirmary building');
      assert.ok(!(Math.abs(a.x)>9.3&&Math.abs(a.x)<11.1&&a.y>22.5&&a.y<33),'inside castle side wall');
    }
  }
});

test('rescue, treatment and the unanswered ferry signal leave the larger conflict open',()=>{
  const film=new CinematicStory();
  assert.equal(film.sample(145).cart.broken,true);
  assert.equal(film.sample(147).cart.broken,false);
  assert.ok(film.sample(154).cart.y>film.sample(146).cart.y);
  const safe=film.sample(182);
  assert.ok(safe.goalState.civiliansSafe);
  for(const a of safe.actors.filter(a=>a.id.startsWith('citizen-')||a.id==='mother'||a.id==='child'))assert.ok(a.y>-27.5,`${a.id} not inside`);
  assert.equal(actor(film.sample(207),'engineer').action,'work');
  assert.equal(actor(film.sample(219),'scout').action,'pull');
  assert.equal(film.sample(225).gateOpen,0);
  assert.ok(film.sample(225).goalState.gateSecured);
  assert.equal(actor(film.sample(235),'medic').action,'kneel');
  assert.ok(Math.hypot(actor(film.sample(235),'medic').x-actor(film.sample(235),'woundedEnemy').x,
    actor(film.sample(235),'medic').y-actor(film.sample(235),'woundedEnemy').y)>=1,
    'treatment leaves room between two kneeling faces before the healer closes in to support walking');
  assert.equal(actor(film.sample(242),'woundedEnemy').bandaged,true);
  const before=film.sample(319),after=film.sample(322),last=film.sample(film.duration);
  assert.equal(actor(film.sample(309),'child').action,'tap');
  assert.equal(before.goalState.signalHeard,false);assert.equal(after.goalState.signalHeard,true);
  assert.equal(last.gateOpen,0);assert.equal(last.goalState.complete,true);
  for(const frame of [before,after,last]){
    assert.equal(frame.goalState.truce,false);assert.equal(frame.goalState.suppliesDelivered,false);
    assert.ok(frame.supplyCart.y>-28,'supplies remain inside the unnegotiated gate');
  }
});

test('pose transitions can blend deterministically and playback ends safely',()=>{
  const film=new CinematicStory();
  const transition=actor(film.sample(204.1),'scout');
  assert.equal(transition.action,'pull');
  assert.ok(transition.previousAction);
  assert.ok(transition.actionTime<.28);
  film.seek(film.duration-.25);film.step(1);
  assert.equal(film.time,film.duration);assert.equal(film.finished,true);
  assert.equal(film.sceneIndex,11);assert.equal(film.sample().finished,true);
  film.step(-20);assert.equal(film.time,film.duration);
  film.step(NaN);assert.equal(film.time,film.duration);
  film.seek(-200);assert.equal(film.time,0);
  film.seek(NaN);assert.equal(film.time,0);
  film.seek(900);assert.equal(film.time,film.duration);
});

test('authored blocking keeps bodies and wagons separated throughout the film',()=>{
  const film=new CinematicStory();
  assert.equal(film.sample(0).actors.length,67);
  for(let tick=0;tick<=STORY_FILM.duration*10;tick++){
    const time=tick/10,frame=film.sample(time);
    for(let i=0;i<frame.actors.length;i++){
      const a=frame.actors[i];
      for(let j=i+1;j<frame.actors.length;j++){
        const b=frame.actors[j];
        assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=.55,`${a.id}/${b.id} overlap at ${time}`);
      }
      for(const key of ['cart','supplyCart']){
        const wagon=frame[key],dx=a.x-wagon.x,dy=a.y-wagon.y,c=Math.cos(wagon.rotation),s=Math.sin(wagon.rotation);
        const longitudinal=dx*c+dy*s,lateral=-dx*s+dy*c;
        if(key==='cart'&&a.id==='child'&&time<=134.1){
          // On board, then stepping down through the opening in the front rail.
          assert.ok(longitudinal>=1.28 && longitudinal<=1.72 && lateral>=-1.49 && lateral<=.16 && a.z>=.419);
          if(time<131.6){assert.equal(a.action,'sit');assert.equal(a.z,.87);}
          continue;
        }
        assert.ok(Math.abs(longitudinal)>=1.8||Math.abs(lateral)>=1.1,`${a.id} walks through ${key} at ${time}`);
      }
    }
    if(time>238&&time<269){
      const patient=actor(frame,'woundedEnemy'),healer=actor(frame,'medic');
      assert.ok(Math.abs(Math.hypot(patient.x-healer.x,patient.y-healer.y)-.7)<.00001,'healer stays beside the patient');
      assert.ok(patient.speed<=1.5,'the injured patient walks rather than racing ahead');
      assert.equal(patient.handWith,'medic');
    }
    if(time>146&&time<180){
      const guide=actor(frame,'scout'),child=actor(frame,'child');
      assert.equal(guide.handWith,'child');
      assert.equal(child.handWith,'scout');
      assert.ok(Math.abs(Math.hypot(guide.x-child.x,guide.y-child.y)-.8)<.00001);
      assert.ok(guide.moving&&child.moving);
    }
  }
});

test('palace card, ration work and camp gestures follow the same clock after a seek',()=>{
  const film=new CinematicStory();
  assert.equal(film.sample(36).locationCard.text,'พระราชวัง');
  assert.equal(film.sample(38).locationCard,null);
  const guard=t=>actor(film.sample(t),'store-guard');
  assert.ok(guard(46).moving && guard(46).gear.shield===1);
  assert.ok(guard(48.5).gear.sword<1 && guard(48.5).gear.sword>0);
  const shield=t=>film.sample(t).props.find(prop=>prop.id==='store-guard-rested-shield');
  assert.equal(shield(48.99),undefined,'the visible shield is still on the arm before placement');
  assert.equal(guard(49.48).stagedShield,true,'suppress the attached model while its world prop is being parked');
  assert.ok(guard(49.48).contacts[1].weight>.99);
  assert.ok(shield(49.48).point[2]-shield(49.91).point[2]>.18);
  assert.ok(shield(49.91).tilt>.2,'the released shield leans against the cart');
  assert.deepEqual(plain(shield(51).point),plain(shield(49.91).point),'the shield remains at its resting point during pickup');
  assert.notDeepEqual(plain(guard(50.6).contacts[1].point),plain(guard(49.48).contacts[1].point),'free hand moves on to the bag');
  const sack=t=>film.sample(t).props.find(prop=>prop.id==='store-guard-cargo').point;
  assert.deepEqual(plain(sack(49)),plain(sack(50.8)),'the bag stays on the ground until both hands arrive');
  assert.ok(sack(52)[2]-sack(50)[2]>.6,'the same sack rises with the guard');
  assert.equal(guard(51).action,'pickup');
  assert.deepEqual(plain(guard(55).gear),{sword:0,shield:0});
  assert.ok(guard(55).moving && guard(55).heldItem==='sack');
  assert.equal(guard(60).action,'setdown');
  assert.deepEqual(plain(sack(61)),[kitchen.bench.x,kitchen.bench.y,.85],'the delivered bag rests on the kitchen bench before the camera leaves');
  assert.equal(actor(film.sample(72),'woundedEnemy').action,'inspect');
  assert.equal(actor(film.sample(85),'enemyCommander').action,'point');
  assert.equal(actor(film.sample(91),'enemyCommander').action,'talk');
});

test('the film stages each gait on its own cue and the patient favours the sound leg',()=>{
  const film=new CinematicStory();
  for(const [time,id,style] of [[20,'scout','run'],[55,'store-guard','carry'],[152,'scout','escort'],
    [152,'child','child'],[178,'guard-2','retreat'],[151,'north-3','march'],[152,'mother','walk'],
    [242,'woundedEnemy','limp'],[242,'medic','escort']]){
    assert.equal(actor(film.sample(time),id).footwork.style,style,id);
  }
  assert.notEqual(actor(film.sample(75),'woundedEnemy').footwork.style,'limp');
  const air=[0,0],peak=[0,0],childLifts=[0,0];
  for(let tick=0;tick<240;tick++){
    const patient=actor(film.sample(239+tick/40),'woundedEnemy');
    patient.footwork.feet.forEach((foot,side)=>{
      const lift=foot[2]-.10;
      if(lift>.005)air[side]++;
      peak[side]=Math.max(peak[side],lift);
    });
    const frame=film.sample(150+tick/40);
    for(const [i,id] of ['child','scout'].entries()){
      const now=actor(frame,id).footwork.phase,previous=actor(film.sample(150+(tick-1)/40),id).footwork.phase;
      if(Math.floor(now/Math.PI)>Math.floor(previous/Math.PI))childLifts[i]++;
    }
  }
  assert.ok(peak[0]<peak[1]*.6,'the injured right foot clears the surface less');
  assert.ok(air[1]<air[0],'the sound left foot supports the patient for longer');
  assert.ok(childLifts[0]>childLifts[1],'the child takes more steps over the shared route');
});

test('stance feet keep both their world position and heading through turns and stop together',()=>{
  const film=new CinematicStory();
  function footprints(time,id){
    const a=actor(film.sample(time),id),c=Math.cos(a.heading),s=Math.sin(a.heading);
    return a.footwork.feet.map(([x,y,z],i)=>[a.x+a.scale*(c*x-s*y),a.y+a.scale*(s*x+c*y),
      a.z+a.scale*z,a.heading+a.footwork.yaw[i]]);
  }
  for(const [id,start,end] of [['medic',246,248],['guard-2',177,179],['store-guard',55,58.99],['child',166.5,169]]){
    let old=footprints(start,id);
    for(let time=start+.025;time<end;time+=.025){
      const feet=footprints(time,id);
      assert.ok(feet.some((foot,i)=>Math.hypot(...foot.slice(0,3).map((v,j)=>v-old[i][j]))<1e-6&&
        Math.abs(Math.sin(foot[3]-old[i][3]))<1e-6),id+' needs a planted foot at '+time);
      old=feet;
    }
  }
  const stopped=actor(film.sample(59),'store-guard'),feet=footprints(59-.00001,'store-guard');
  for(const [i,foot] of feet.entries()){
    const side=(i?1:-1)*.145;
    assert.ok(Math.hypot(foot[0]-stopped.x+Math.sin(stopped.heading)*side,
      foot[1]-stopped.y-Math.cos(stopped.heading)*side)<.0001);
  }
  assert.equal(stopped.footwork,null);
});


test('market errands are already underway at the cut and overlap browsing and conversation',()=>{
  const film=new CinematicStory(),market=filmInternals.actors.filter(a=>a.id.startsWith('town-'));
  assert.equal(market.length,8);
  const departures=market.map(def=>def.path.find((point,i)=>i<def.path.length-1&&
    Math.hypot(point[1]-def.path[i+1][1],point[2]-def.path[i+1][2])>.1)[0]);
  assert.equal(new Set(departures).size,market.length,'neighbours have independent errand clocks');
  assert.ok(departures.filter(time=>time<0).length>=6,'most market routines must start before recording');
  for(const time of [0,5,8]){
    const people=film.sample(time).actors.filter(a=>a.id.startsWith('town-'));
    const moving=people.filter(a=>a.moving);
    assert.ok(moving.length>=3&&moving.length<people.length,'walking and browsing coexist from the first frame');
    if(time>0)for(const person of moving)
      assert.ok(actor(film.sample(time-.1),person.id).moving,`${person.id} cannot wait for the camera cut`);
  }
  let mixed=0,peakMoving=0;
  for(let time=0;time<35;time+=.25){
    const people=film.sample(time).actors.filter(a=>a.id.startsWith('town-'));
    const moving=people.filter(a=>a.moving).length;
    peakMoving=Math.max(peakMoving,moving);
    if(moving>0&&moving<people.length)mixed++;
    assert.ok(people.filter(a=>a.action==='wave').length<=1,'the market must not wave in unison');
    for(const person of people)assert.ok(Math.hypot(person.x+19,person.y+8)>1.8,'market errands must clear the fountain');
  }
  assert.ok(mixed>70,'the opening needs moving people alongside people browsing or talking');
  assert.ok(peakMoving>=2&&peakMoving<=5,'everyday activity should overlap without making the whole market march');
  for(const def of market){
    assert.ok(def.path.some(point=>point[4]==='stop'),'browsing arrivals decelerate to rest');
    assert.ok(def.actions.some(clip=>clip.lookAt),'people attend to a neighbour or their errand');
  }
});

test('outer districts have residents on walkable lanes and uniformed neighbours walk casually',()=>{
  const film=new CinematicStory();
  const residents=filmInternals.actors.filter(a=>a.id.startsWith('district-')||a.id.startsWith('promenade-'));
  assert.equal(residents.length,16);
  for(let time=0;time<=STORY_FILM.duration;time+=.5){
    for(const a of film.sample(time).actors.filter(a=>a.id.startsWith('district-'))){
      assert.ok(Math.abs(Math.abs(a.x)-43)<1.1&&a.y>14&&a.y<84,`${a.id} must stay in a neighbourhood street`);
      assert.equal(a.formation,false,'ordinary neighbourhood activity is not a military formation');
      if(a.moving)assert.equal(a.footwork.style,a.heldItem?'carry':'walk');
    }
  }
  assert.equal(actor(film.sample(151),'north-3').formation,true,'deliberate battle ranks remain coordinated');
  assert.equal(actor(film.sample(290),'north-2').formation,false,'the dispersing army returns to natural walking');
});

test('hospital arrivals and the supported exit use real doorways at a patient walking pace',()=>{
  const film=new CinematicStory(),wardCast=new Set(['queen','medic','woundedEnemy']);
  for(let time=0;time<=STORY_FILM.duration;time+=.05){
    for(const a of film.sample(time).actors.filter(a=>wardCast.has(a.id))){
      if(a.x>14.3&&a.x<29.8&&(Math.abs(a.y-3)<.23||Math.abs(a.y-10.4)<.23))
        assert.ok(a.x>15.9&&a.x<22.2,`${a.id} must pass through an ambulance doorway at ${time}`);
      if(a.y>3.25&&a.y<10.15)
        assert.ok(Math.abs(a.x-14.6)>.3&&Math.abs(a.x-29.5)>.3,`${a.id} must not cut through a ward sidewall`);
    }
  }
  for(let time=238.01;time<258;time+=.05){
    const frame=film.sample(time),patient=actor(frame,'woundedEnemy'),healer=actor(frame,'medic');
    assert.ok(patient.speed<=1.5,'the doorway detour must still respect the injured patient');
    assert.ok(Math.abs(Math.hypot(patient.x-healer.x,patient.y-healer.y)-.7)<1e-9);
  }
});

test('shots eight and nine complete the sack handoff and visible rice pour before the cut',()=>{
  const film=new CinematicStory(),prop=(frame,id)=>frame.props.find(p=>p.id===id);
  const handoff=film.sample(59.4),guard=actor(handoff,'store-guard'),cook=actor(handoff,'market-cook');
  assert.equal(film.sample(53.5).shotIndex,7);
  assert.equal(handoff.shotIndex,8);
  assert.ok(guard.contacts.every(hand=>hand.weight>.9)&&cook.contacts.every(hand=>hand.weight>.9),
    'four hands support the same sack during the overlap');
  assert.equal(cook.action,'inspect','the cook stops working the pot to receive the sack');
  assert.ok(actor(film.sample(60),'porter-1').y>14.15,'the next bag waits outside the kitchen mark until the cut');
  assert.ok(!actor(film.sample(59.62),'store-guard').contacts?.some(Boolean),'the cook has taken ownership before the ladle lifts');
  const scooping=film.sample(59.7);
  assert.equal(prop(scooping,'store-guard-cargo').open,1);
  const pouring=film.sample(60.43),ladle=prop(pouring,'kitchen-ladle');
  assert.ok(ladle.tilt>1,'the ladle visibly tips over the pot');
  const grip=actor(pouring,'market-cook').contacts[0],c=Math.cos(ladle.tilt),s=Math.sin(ladle.tilt);
  const expected=[ladle.point[0]+.08*c+.19*s,ladle.point[1]-.08,ladle.point[2]+.19*c-.08*s];
  assert.ok(grip.weight>.95&&grip.point.every((v,i)=>Math.abs(v-expected[i])<1e-8),'the hand follows the tilted handle');
  const finished=film.sample(60.75);
  assert.equal(finished.shotIndex,8);
  assert.deepEqual(plain(prop(finished,'kitchen-grain').point),[kitchen.pot.x,kitchen.pot.y,.68]);
  assert.deepEqual(plain(prop(film.sample(60.99),'kitchen-grain').point),plain(prop(finished,'kitchen-grain').point));
  assert.deepEqual(plain(prop(film.sample(60.95),'kitchen-ladle').point),[-14.13,vm.runInContext('filmKitchenY(12.22)',context),.72]);
  assert.equal(film.sample(60.999).shotIndex,8);
  assert.equal(film.sample(60.999).subtitle,null);
  for(const time of [61,65.999]){
    const pim=film.sample(time);
    assert.equal(pim.shot.number,10);assert.equal(pim.subtitle.speaker,'medic');
    assert.equal(pim.shot.end,66);
  }
  assert.equal(film.sample(66).shot.number,11);
  film.seek(200);film.seek(60.43);assert.deepEqual(plain(prop(film.sample(),'kitchen-ladle')),plain(ladle));
});

test('handed props, the drum and the completed dressing survive nonsequential takes',()=>{
  const film=new CinematicStory();
  const prop=(frame,id)=>frame.props.find(p=>p.id===id);
  const points=time=>film.sample(time).props.map(p=>[p.id,plain(p.point)]);
  const positions=points(94.53);
  for(const t of [334,18,234.7,48,310,0])film.seek(t);
  assert.deepEqual(points(94.53),positions);
  assert.equal(new Set(positions.map(([id])=>id)).size,positions.length);
  const show=prop(film.sample(19),'saved-bowl').point,home=prop(film.sample(281),'saved-bowl').point;
  assert.ok(show[2]>home[2]+.35);
  const served=film.sample(94.5);
  assert.ok(actor(served,'town-2').contacts[1]&&actor(served,'town-5').contacts[0]);
  for(const id of ['reserved-first','reserved-second'])assert.deepEqual(prop(served,id).point,prop(film.sample(180),id).point);
  assert.ok(actor(film.sample(188.7),'woundedEnemy').handholdWeight===1);
  for(let t=189;t<225;t+=.51){
    const a=actor(film.sample(t),'woundedEnemy');
    assert.ok(a.support.patient&&a.handWith==='guard-1'&&a.speed<=1.55);
  }
  for(const t of [201,212,217,223.5,224,335]){
    const frame=film.sample(t);
    assert.ok(Math.abs(frame.winch.rope-(1-frame.gateOpen)*7.3)<1e-8);
    assert.ok(Math.abs(frame.winch.angle*.30-frame.winch.rope)<1e-8);
    if(frame.winch.latch)assert.equal(frame.gateOpen,0);
  }
  assert.equal(actor(film.sample(230),'woundedEnemy').bandaged,false);
  assert.ok(actor(film.sample(234),'woundedEnemy').wrap>0&&actor(film.sample(234),'woundedEnemy').wrap<1);
  assert.equal(actor(film.sample(243),'woundedEnemy').wrap,1);
});

test('both porters move real reserve sacks to separate storage slots and retrieve them for the convoy',()=>{
  const film=new CinematicStory(),find=(t,id)=>film.sample(t).props.find(p=>p.id===id+'-cargo');
  for(const [id,source,delivered,slot]of [['porter-1',50.8,65.2,-12.55],['porter-2',53,65.4,-10.85]]){
    const origin=find(source,id),stored=find(delivered,id),person=actor(film.sample(delivered),id);
    assert.ok(Math.hypot(origin.point[0]-stored.point[0],origin.point[1]-stored.point[1])>6,
      'a reserve delivery must not be a short return to the pickup mark');
    assert.equal(stored.point[0],slot);assert.equal(stored.point[1],kitchen.reserve.y);
    assert.ok(Math.abs(stored.point[2]-.30*person.scale-.20)<1e-8,'sack rests on the raised platform');
    assert.deepEqual(plain(find(200,id).point),plain(stored.point),'same sack remains stored');
    assert.deepEqual(plain(find(238.5,id).point),plain(stored.point),'pickup starts at the actual stored mark');
    const later=find(242,id);assert.ok(later.point[2]>stored.point[2]+.4,'reserve sack joins later ration convoy');
    assert.equal(actor(film.sample(242),id).heldItem,'sack');
  }
});

test('bowl strikes and the distant answer have a gap in authored dialogue',()=>{
  const film=new CinematicStory(),{bowl,answer}=vm.runInContext('({bowl:FILM_BOWL_KNOCKS,answer:FILM_ANSWER_KNOCKS})',context);
  for(const at of [...bowl,...answer]){
    assert.equal(film.sample(at+.05).subtitle.speaker,'เสียง');
    assert.ok(filmInternals.dialogue.every(([start,end])=>end<=at||start>=at+.35));
  }
  const afterThird=film.sample(314.9);
  assert.equal(afterThird.subtitle.speaker,'child');
  assert.match(afterThird.subtitle.text,/ยังรออยู่/);
  assert.equal(film.sample(322.05).subtitle.speaker,'child');
  assert.equal(film.sample(336).finished,true);
});

test('the parked wagons clear the market cross-lane and keep the ration crew out of the wagon',()=>{
  const f=new CinematicStory();
  const footprint=(cart,u,v)=>{
    const c=Math.cos(cart.rotation),s=Math.sin(cart.rotation);
    return [cart.x+u*c-v*s,cart.y+u*s+v*c];
  };
  const parts=[[-1.91,1.78,1.54],[1.60,3.26,.70]];
  const distance=(p,cart)=>{
    const dx=p.x-cart.x,dy=p.y-cart.y,c=Math.cos(cart.rotation),s=Math.sin(cart.rotation);
    const along=dx*c+dy*s,side=-dx*s+dy*c;
    return Math.min(...parts.map(([a,b,w])=>Math.hypot(Math.max(a-along,0,along-b),Math.max(0,Math.abs(side)-w))));
  };
  for(const time of [252,260,269,274,280,299.95]){
    const frame=f.sample(time);
    assert.equal(frame.cart.x,-9);assert.equal(frame.cart.y,-21);
    for(const [a,b,w]of parts)for(const u of [a,b])for(const v of [-w,w]){
      assert.ok(footprint(frame.cart,u,v)[1]<-16.4,'family wagon stays south of the market cross-lane');
      if(time>=274)assert.ok(footprint(frame.supplyCart,u,v)[0]>4.25,'supply wagon clears the central avenue');
    }
  }
  const atWork=f.sample(270),engineer=actor(atWork,'engineer');
  assert.equal(engineer.action,'work');assert.ok(distance(engineer,atWork.cart)>.33);
  assert.ok(Math.hypot(engineer.lookAt[0]-atWork.cart.x,engineer.lookAt[1]-atWork.cart.y)<2);
  for(let i=0;i<181;i++){
    const frame=f.sample(263+i*.1);
    for(const id of ['store-guard','porter-1','porter-2','queen','medic','woundedEnemy','mother','child']){
      const a=actor(frame,id);
      assert.ok(distance(a,frame.supplyCart)>.52,id+' stays clear of the moving supply wagon at '+frame.time);
    }
  }
  for(let i=0;i<201;i++){
    const frame=f.sample(252+i*.1);
    for(const id of ['mother','child'])assert.ok(distance(actor(frame,id),frame.cart)>1.2);
  }
});

test('wagon helpers turn into their lifting marks in forward steps without overshooting',()=>{
  const f=new CinematicStory(),ids=['guard-0','guard-1','commander'];
  for(let i=0;i<287;i++){
    const time=122+i*.05,frame=f.sample(time),before=f.sample(time-.01);
    for(const id of ids){
      const a=actor(frame,id),prev=actor(before,id);
      assert.equal(a.backpedal,false,`${id} must approach forward at ${time}`);
      const dx=a.x-prev.x,dy=a.y-prev.y,d=Math.hypot(dx,dy);
      if(d>.0004)assert.ok((dx*Math.cos(a.heading)+dy*Math.sin(a.heading))/d>.08,
        `${id} is facing along the step at ${time}`);
      if(id!=='commander')assert.ok(a.y>=-62.601,'side helpers cannot overshoot the side lifting stop');
      if(time>131&&id==='guard-1')assert.ok(Math.hypot(a.x-actor(frame,'child').x,a.y-actor(frame,'child').y)>.92);
    }
  }
  const atGrip=f.sample(137.35);
  for(const id of ids){
    const a=actor(atGrip,id),dx=atGrip.cart.x-a.x,dy=atGrip.cart.y-a.y;
    assert.equal(a.action,'work');
    assert.equal(a.moving,false);
    assert.ok((dx*Math.cos(a.heading)+dy*Math.sin(a.heading))/Math.hypot(dx,dy)>.94,
      `${id} faces the cart before lifting`);
    assert.ok(a.contacts.some(c=>c?.weight>.1));
  }
});

test('the wagon escort plants its turn before stepping and walks forward through both return shots',()=>{
  const film=new CinematicStory(),ids=['guard-0','guard-1','commander'];
  const turnEnds=[146.50,146.57,146.55],stepDot=(a,p)=>{
    const dx=a.x-p.x,dy=a.y-p.y,d=Math.hypot(dx,dy);
    return d>.0004?(dx*Math.cos(a.heading)+dy*Math.sin(a.heading))/d:1;
  };
  ids.forEach((id,i)=>{
    const from=actor(film.sample(146.001),id),turned=actor(film.sample(turnEnds[i]-.001),id);
    assert.equal(turned.moving,false);
    assert.equal(turned.x,from.x);assert.equal(turned.y,from.y);
    assert.ok(Math.cos(turned.heading-from.heading)<.8,id+' visibly turns before the first step');
    assert.ok(stepDot(actor(film.sample(turnEnds[i]+.012),id),turned)>.95);
  });
  for(let i=0;i<560;i++){
    const t=146+i*.05,frame=film.sample(t),before=film.sample(t-.01);
    for(const id of ids){
      const a=actor(frame,id),p=actor(before,id);
      if(!a.moving)continue;
      assert.equal(a.backpedal,false,id+' at '+t);
      assert.ok(stepDot(a,p)>.35,id+' forward body and steps at '+t);
      if(t>=147.30&&id.startsWith('guard')){
        assert.ok(Math.abs(a.x)-Math.abs(frame.cart.x)>.20+1.54,id+' clears the wagon side at '+t);
      }
    }
  }
  const screenshot=film.sample(153.2);
  assert.equal(screenshot.shot.number,20);
  assert.ok(ids.every(id=>actor(screenshot,id).moving));
  assert.ok(actor(screenshot,'commander').gear.shield>.99);
  assert.ok(actor(screenshot,'scout').handholdWeight>.95);
});

test('the market kitchen keeps the cross street open and still receives supplies at its real position',()=>{
  const southKerb=12-5.7/2;
  for(const part of [kitchen.bench,kitchen.pot,kitchen.reserve])
    assert.ok(southKerb-(part.y+part.depth/2)>.25);
  const film=new CinematicStory();
  for(let t=56;t<=60;t+=.05){
    const f=film.sample(t),q=actor(f,'queen'),a=actor(f,'store-guard');
    assert.ok(Math.hypot(q.x-a.x,q.y-a.y)>1.15,'the queen clears the guard and his handoff');
  }
});


test('cart rut sends a brief wet splash from the sunken wheel instead of dry dust',()=>{
  const first=context.filmFrameAt(144.5).effects;
  const water=first.find(e=>e.type==='mudSplash');
  assert.ok(water);assert.equal(water.x,-1.2);assert.equal(water.y,-61.85);
  assert.equal(water.z,.025);assert.ok(water.duration<=1);
  assert.ok(!first.some(e=>e.type==='dust'));
  assert.ok(!context.filmFrameAt(146).effects.some(e=>e.type==='mudSplash'));
  assert.ok(context.filmFrameAt(178).effects.some(e=>e.type==='dust'),'dry gate dust unchanged');
});
