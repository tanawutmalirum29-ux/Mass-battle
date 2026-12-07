import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-season','story-drama-preview','story-drama-funeral',
  'story-drama-stage','story-heads','story-villagers','story-actors'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context,{filename:file+'.js'});
const api=vm.runInContext('({DRAMA_PREVIEW_EPISODES,dramaFuneralEpisode,dramaFuneralFrame,storyActorPose,storyActorHeadPoint,filmActorMark})',context);
const storyAt=number=>api.dramaFuneralEpisode(api.DRAMA_PREVIEW_EPISODES[number-1]);
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

test('every engaged drama hand contact is physically reachable at 60 samples per second across all 55 scenes',t=>{
  let frames=0,contacts=0,maximum=0;
  for(const episode of api.DRAMA_PREVIEW_EPISODES){
    const story=api.dramaFuneralEpisode(episode);
    for(let tick=0;tick<Math.ceil(story.duration*60);tick++){
      const time=tick/60,frame=api.dramaFuneralFrame(time,story);frames++;
      for(const actor of frame.actors||[]){
        if(!actor.contacts?.some(contact=>contact?.weight>.99))continue;
        const pose=api.storyActorPose(actor,time);
        for(let side=0;side<2;side++){
          const contact=actor.contacts[side];
          if(!contact||contact.weight<.99||contact.shape==='thumb')continue;
          const palm=api.filmActorMark(actor,...pose.hands[side]),error=distance(palm,contact.point);
          maximum=Math.max(maximum,error);contacts++;
          assert.ok(error<.015,`${story.id} / scene ${frame.shotIndex+1} / ${actor.id} / ${time.toFixed(3)}s misses by ${error.toFixed(3)}m`);
        }
      }
    }
  }
  assert.ok(frames>59000&&contacts>15000);
  t.diagnostic(`${frames} timeline frames; ${contacts} engaged contacts; largest palm error ${(maximum*1000).toFixed(2)} mm. Pixel rendering is checked separately.`);
});

test('a name tag stays on the table, slows after release, and changes hands without a superhuman reach',()=>{
  const story=storyAt(11),start=story.scenes[4].start;
  let previous=null,lastSpeed=Infinity;
  for(let tick=0;tick<=360;tick++){
    const local=tick/60,frame=api.dramaFuneralFrame(start+local,story);
    const tag=frame.props.find(prop=>prop.ochre),sender=frame.actors.find(actor=>actor.id==='lada');
    const receiver=frame.actors.find(actor=>actor.id==='mala');
    assert.ok(Math.abs(tag.point[2]-.899)<1e-8,'the tag must never fly above the tabletop');
    assert.ok(tag.point[0]>=-1.05-1e-8&&tag.point[0]<=1.08+1e-8,'the tag remains inside the tabletop');
    assert.ok(!((sender.contacts?.[1]?.weight||0)>.5&&(receiver.contacts?.[0]?.weight||0)>.5));
    if(previous&&local>2.34&&local<4.20){
      const speed=(tag.point[0]-previous[0])*60;
      assert.ok(speed>=0&&speed<=lastSpeed+1e-6,'the released tag only decelerates');
      lastSpeed=speed;
    }
    previous=tag.point;
  }
});

test('Lada releases the notice before leaving the board and retreats while facing the conspirators',()=>{
  const eleven=storyAt(11),notice=eleven.scenes[3];
  let walked=false;
  for(let tick=0;tick<(notice.end-notice.start)*60;tick++){
    const frame=api.dramaFuneralFrame(notice.start+tick/60,eleven),actor=frame.actors.find(person=>person.id==='lada');
    if(actor.moving){walked=true;assert.ok(!actor.contacts?.some(contact=>contact?.weight>.001));}
  }
  assert.ok(walked,'pinning the notice includes a visible return to the conversation');
  const opening=storyAt(1);
  for(const scene of opening.scenes.slice(1,3)){
    let previous=null,steps=0;
    for(let tick=0;tick<(scene.end-scene.start)*60;tick++){
      const actor=api.dramaFuneralFrame(scene.start+tick/60,opening).actors.find(person=>person.id==='lada');
      if(previous){
        const delta=Math.atan2(Math.sin(actor.heading-previous.heading),Math.cos(actor.heading-previous.heading));
        assert.ok(Math.abs(delta)<.08,'no one-frame body reversal during a retreat');
        if(actor.moving){
          steps++;assert.equal(actor.backpedal,true);
          const advance=(actor.x-previous.x)*Math.cos(actor.heading)+(actor.y-previous.y)*Math.sin(actor.heading);
          assert.ok(advance<=1e-5,'she steps away while watching the people in front of her');
        }
      }
      previous=actor;
    }
    assert.ok(steps>20);
  }
});

test('Napha holds the telephone against her posed ear before lowering it to answer Lada',()=>{
  const story=storyAt(8),scene=story.scenes[4],first=scene.moments.map(moment=>moment.subtitle).find(Boolean);
  let samples=0;
  for(let tick=0;tick<(first.end-.24-scene.start)*60;tick++){
    const time=scene.start+tick/60,frame=api.dramaFuneralFrame(time,story);
    const mother=frame.actors.find(actor=>actor.id==='napha'),phone=frame.props.find(prop=>prop.id==='drama-device');
    const pose=api.storyActorPose(mother,time);
    const ear=api.storyActorHeadPoint(mother,pose,[-.021,-(mother.facialGeometry.width+.055),-.016]);
    const centre=[phone.point[0],phone.point[1],phone.point[2]+.0885];
    assert.ok(distance(centre,ear)<.003,'the receiver stays beside the ear, not behind the neck');
    assert.ok(Math.abs(phone.rotation-mother.heading-pose.headYaw-Math.PI)<1e-9,'the receiver turns with her face');
    const head=api.storyActorHeadPoint(mother,pose,[0,0,0]);
    const screenNormal=[Math.sin(phone.rotation),-Math.cos(phone.rotation),0];
    const towardHead=head.map((v,i)=>v-centre[i]);
    assert.ok(screenNormal.reduce((sum,v,i)=>sum+v*towardHead[i],0)>.15,'the screen faces her ear while the palm grips the back');
    samples++;
  }
  assert.ok(samples>100);
});

test('the name-tag exchange keeps both twins and the tabletop visible in landscape and portrait',()=>{
  const story=storyAt(11),scene=story.scenes[4];
  const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
  const unit=a=>a.map(v=>v/Math.hypot(...a));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  for(let tick=0;tick<(scene.end-scene.start)*4;tick++){
    const time=scene.start+tick/4,frame=api.dramaFuneralFrame(time,story),camera=frame.camera;
    const heads=frame.actors.map(actor=>({id:actor.id,point:api.storyActorHeadPoint(actor,api.storyActorPose(actor,time),[0,0,0])}));
    const twins=heads.filter(head=>['lada','mala'].includes(head.id));
    const tag=frame.props.find(prop=>prop.ochre).point,subjects=[...twins.map(head=>head.point),tag];
    const forward=unit(sub(camera.target,camera.eye)),right=unit(cross(forward,[0,0,1])),up=cross(right,forward);
    for(const aspect of [16/9,9/16]){
      const fov=aspect<1?Math.min(102,2*Math.atan(Math.tan(camera.fov*Math.PI/360)*1.35/aspect)*180/Math.PI):camera.fov;
      const tangent=Math.tan(fov*Math.PI/360);
      for(const point of subjects){
        const ray=sub(point,camera.eye),depth=dot(ray,forward);
        assert.ok(depth>0&&Math.abs(dot(ray,right)/(depth*tangent*aspect))<.94&&Math.abs(dot(ray,up)/(depth*tangent))<.90,
          'both faces and the moving tag stay inside the frame with a margin');
      }
    }
    for(const twin of twins)for(const other of heads.filter(head=>head.id!==twin.id)){
      const ray=sub(twin.point,camera.eye),offset=sub(other.point,camera.eye),along=dot(offset,ray)/dot(ray,ray);
      if(along<=0||along>=1)continue;
      const closest=camera.eye.map((v,i)=>v+along*ray[i]);
      assert.ok(distance(closest,other.point)>.30,'another head cannot mask either twin');
    }
    assert.equal(frame.actors.length,3,'the secretary remains rendered in the scene');
  }
});

test('drama actors turn continuously when each walking bout starts and stops, including reverse seeks',t=>{
  let samples=0,maximum=0;
  for(const episode of api.DRAMA_PREVIEW_EPISODES){
    const story=api.dramaFuneralEpisode(episode);
    let previous=null;
    for(let tick=0;tick<Math.ceil(story.duration*60);tick++){
      const time=tick/60,frame=api.dramaFuneralFrame(time,story);
      // A cut into the phone's archive clip legitimately changes location
      // and pose. Within one scene and physical set, body turns are continuous.
      if(previous?.shotIndex===frame.shotIndex&&previous?.setId===frame.setId){
        for(const actor of frame.actors){
          const last=previous.actors.find(person=>person.id===actor.id);
          if(!last)continue;
          const delta=Math.abs(Math.atan2(Math.sin(actor.heading-last.heading),Math.cos(actor.heading-last.heading)));
          maximum=Math.max(maximum,delta);samples++;
          assert.ok(delta<.15,`${story.id} / scene ${frame.shotIndex+1} / ${actor.id} rotates ${(delta*180/Math.PI).toFixed(1)} degrees in one frame at ${time.toFixed(3)}s`);
        }
      }
      if(tick%181===0&&tick>30){
        api.dramaFuneralFrame(Math.max(0,time-.47),story);
        const repeated=api.dramaFuneralFrame(time,story);
        assert.deepEqual(repeated.actors.map(actor=>actor.heading),frame.actors.map(actor=>actor.heading));
      }
      previous=frame;
    }
  }
  assert.ok(samples>100000);
  t.diagnostic(`${samples} adjacent actor headings; largest turn ${(maximum*180/Math.PI).toFixed(2)} degrees per 60 fps frame, with identical reverse-seek samples.`);
});
