import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-season','story-drama-preview','story-drama-funeral',
  'story-drama-stage','story-heads','story-villagers','story-actors'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context,{filename:file+'.js'});
const api=vm.runInContext('({PLANNED_EPISODES,plannedEpisodeFrame,storyActorPose,filmActorMark,storyLocalMark})',context);
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

test('all fully engaged season hand contacts fit the arm rig at 60 fps across all continuation scenes',t=>{
  let frames=0,contacts=0,maximum=0;
  for(const story of api.PLANNED_EPISODES){
    for(let tick=0;tick<Math.ceil(story.duration*60);tick++){
      const time=tick/60,frame=api.plannedEpisodeFrame(time,story);frames++;
      for(const actor of frame.actors||[]){
        if(!actor.contacts?.some(contact=>contact?.weight>.99))continue;
        const pose=api.storyActorPose(actor,time);
        for(let side=0;side<2;side++){
          const contact=actor.contacts[side];
          if(!contact||contact.weight<.99||contact.shape==='thumb')continue;
          const actual=api.filmActorMark(actor,...pose.hands[side]),error=distance(actual,contact.point);
          maximum=Math.max(maximum,error);contacts++;
          assert.ok(error<.015,`${story.id} / scene ${frame.shotIndex+1} / ${actor.id} / ${time.toFixed(3)}s misses by ${error.toFixed(3)}m`);
        }
      }
    }
  }
  assert.ok(frames>210000&&contacts>320000);
  t.diagnostic(`${frames} timeline frames; ${contacts} engaged contacts; largest palm error ${(maximum*1000).toFixed(2)} mm. This is a numerical motion check; pixel rendering is separate.`);
});

test('an object retains its portable dimensions before pickup and throughout a handoff',()=>{
  let transfers=0;
  for(const story of api.PLANNED_EPISODES)for(const scene of story.scenes){
    const dimensions=new Map();
    for(let tick=0;tick<(scene.end-scene.start)*2;tick++){
      const frame=api.plannedEpisodeFrame(scene.start+tick/2,story);
      for(const prop of frame.season.props){
        if(!prop.portable)continue;
        const previous=dimensions.get(prop.id),current=[prop.scale,prop.portable];
        if(previous)assert.deepEqual(current,previous,`${story.id} / ${prop.id} must not shrink during a transfer`);
        else dimensions.set(prop.id,current);
        if(prop.state>0&&prop.state<1)transfers++;
      }
    }
  }
  assert.ok(transfers>10,'the check must include actual transfers');
});

test('a rowing blade is outside the ferry hull and children carry the long paddle horizontally',()=>{
  let rowing=0,childCarrying=0;
  for(const story of api.PLANNED_EPISODES)for(const scene of story.scenes){
    for(let tick=0;tick<(scene.end-scene.start)*4;tick++){
      const time=scene.start+tick/4,frame=api.plannedEpisodeFrame(time,story);
      const paddle=frame.season.props.find(prop=>prop.type==='paddle');
      if(!paddle?.endpoints)continue;
      const [top,bottom]=paddle.endpoints;
      if(frame.season.set==='ferry'){
        assert.ok(Math.abs(bottom[0])>1.9,'the blade clears the side of the deck');
        assert.ok(bottom[2]>=-.101&&bottom[2]<=.121,'the lower shaft follows the water and recovery stroke');
        assert.ok(top[2]>1.2,'the top grip remains near shoulder height');
        rowing++;
      }
      const child=frame.actors.find(actor=>actor.role==='child'&&actor.contacts?.every(contact=>contact?.weight>.99)&&
        actor.contacts?.every(contact=>{
          const axis=bottom.map((v,i)=>v-top[i]),length=distance(top,bottom);
          const along=contact.point.map((v,i)=>v-top[i]);
          const projection=along.reduce((sum,v,i)=>sum+v*axis[i],0)/(length*length);
          const closest=top.map((v,i)=>v+axis[i]*projection);
          return projection>0&&projection<1&&distance(closest,contact.point)<.01;
        }));
      if(child){
        assert.ok(Math.abs(top[2]-bottom[2])<1e-9,'carrying does not force a child into an adult rowing pose');
        assert.ok(distance(top,bottom)>1.5,'the paddle keeps its adult length');
        childCarrying++;
      }
    }
  }
  assert.ok(rowing>100&&childCarrying>20);
});
