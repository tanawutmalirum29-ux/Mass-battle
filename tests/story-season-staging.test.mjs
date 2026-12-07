import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-season','story-drama-preview','story-stage'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context,{filename:file+'.js'});
const {episodes,sample,cast,drama}=vm.runInContext('({episodes:PLANNED_EPISODES,sample:plannedEpisodeFrame,cast:GATE_SEASON_CAST,drama:DRAMA_PREVIEW_EPISODES})',context);

test('all later Gate scenes have the right speaker, visible action props and repeatable frames',()=>{
  let scenes=0;
  const types=new Set();
  for(const story of episodes){
    assert.equal(story.illustratedShots,story.scenes.length);
    for(const scene of story.scenes){
      scenes++;types.add(scene.staging.set);
      for(const beat of scene.moments){
        const time=(beat.start+beat.end)/2,frame=sample(time,story);
        assert.equal(frame.board,undefined);
        assert.equal(frame.season.description,beat.description);
        assert.ok(frame.actors.length>=2);
        assert.ok(frame.season.props.length>0);
        assert.equal(new Set(frame.actors.map(a=>a.id)).size,frame.actors.length);
        assert.equal(new Set(frame.season.props.map(p=>p.id)).size,frame.season.props.length);
        sample(story.duration,story);sample(0,story);
        assert.deepEqual(sample(time,story),frame,'seeking must not mutate an actor, prop, or camera');
        if(beat.subtitle){
          const line=beat.subtitle,spoken=sample((line.start+line.end)/2,story);
          const speaker=spoken.actors.filter(a=>a.speaking);
          assert.equal(speaker.length,1);
          assert.equal(speaker[0].name,line.speaker);
          assert.ok(speaker[0].performance.mouth>=0);
        }
      }
    }
  }
  assert.equal(scenes,49);
  assert.deepEqual([...types].sort(),['dyehouse','ferry','gate','granary','market','mill','riverbank','ward','workshop']);
  assert.equal(cast.child.scale,.62);
  assert.notDeepEqual(cast.child.villager,cast.fai.villager,'the two children have separate identities');
});

test('all Gate continuation frames at 60fps keep finite geometry and continuous actor motion',()=>{
  let checked=0,maxSpeed=0,minGap=Infinity;
  for(const story of episodes)for(const scene of story.scenes){
    let previous=null;
    const frames=Math.ceil((scene.end-scene.start)*60);
    for(let step=0;step<frames;step++){
      const time=scene.start+step/60,frame=sample(time,story);
      checked++;
      for(const coordinate of [...frame.camera.eye,...frame.camera.target,frame.camera.fov])assert.ok(Number.isFinite(coordinate));
      for(const prop of frame.season.props){
        assert.ok([prop.x,prop.y,prop.z].every(Number.isFinite),`${story.id} ${scene.title} ${prop.id}`);
        if(prop.endpoints)assert.ok(prop.endpoints.flat().every(Number.isFinite));
      }
      for(const actor of frame.actors){
        assert.ok([actor.x,actor.y,actor.z,actor.heading,actor.scale].every(Number.isFinite));
        if(actor.action==='lie'){
          assert.ok(actor.recline&&Number.isFinite(actor.recline.angle));
          assert.equal(actor.contacts,undefined,'a reclined rig must not use standing hand contacts');
        }
        if(previous){
          const old=previous.actors.find(a=>a.id===actor.id);
          const speed=Math.hypot(actor.x-old.x,actor.y-old.y)*60;
          maxSpeed=Math.max(speed,maxSpeed);
          assert.ok(speed<3.2,`${story.id} ${scene.title} ${actor.id} teleported at ${time}: ${speed.toFixed(3)}m/s`);
        }
      }
      for(let i=0;i<frame.actors.length;i++)for(let j=i+1;j<frame.actors.length;j++){
        const a=frame.actors[i],b=frame.actors[j];
        if(a.action==='lie'||b.action==='lie'||a.action==='sit'||b.action==='sit')continue;
        const gap=Math.hypot(a.x-b.x,a.y-b.y);minGap=Math.min(gap,minGap);
        assert.ok(gap>.48,`${story.id} ${scene.title}: ${a.id}/${b.id} overlap at ${time}`);
      }
      previous=frame;
    }
  }
  assert.equal(checked,episodes.reduce((total,story)=>total+story.duration*60,0));
  assert.ok(maxSpeed>0&&minGap>.48);
});

test('continuity distinguishes the signal, the ferry seats, the unverified death and identity evidence',()=>{
  const gateText=episodes.map(s=>s.scenes.map(scene=>scene.moments.map(beat=>beat.description+' '+(beat.subtitle?.text||'')).join('\n')).join('\n')).join('\n');
  assert.match(gateText,/เสียงที่มะลิเพิ่งได้ยินจากโรงย้อม/);
  assert.doesNotMatch(episodes[0].scenes[0].moments[1].description,/เสียงเมื่อคืน/);
  assert.match(gateText,/รับเด็กลงกับผู้ดูแลเที่ยวนี้ก่อน/);
  assert.match(gateText,/หลังกันหัวท้ายลำให้คนพาย ผู้ช่วย และพิมแล้ว/);
  assert.match(gateText,/เคยช่วยสามียายอุ่นทำกี่/);
  const dramaText=drama.flatMap(s=>s.scenes.flatMap(scene=>scene.moments.map(beat=>beat.description+' '+(beat.subtitle?.text||'')))).join('\n');
  assert.match(dramaText,/พิธีไว้อาลัยไร้ร่าง/);
  assert.match(dramaText,/โทรศัพท์ยังอัดพิธีอยู่/);
  assert.match(dramaText,/ลายนิ้วมือของทั้งคู่/);
  assert.match(dramaText,/กรรมการชุดปัจจุบันลงนามคงสัญญางาน/);
  assert.match(dramaText,/เสียงหุ้นที่พักไว้ยังไม่เคยนำมานับ/);
});


test('speaking faces stay inside caption-safe landscape and portrait frames',()=>{
  const projection=vm.runInContext('({look:storyStageLookAt,perspective:storyStagePerspective,multiply:storyStageMultiply})',context);
  let faces=0;
  for(const story of episodes)for(const scene of story.scenes)for(const beat of scene.moments){
    const line=beat.subtitle;if(!line)continue;
    let previousCamera=null;
    for(let time=line.start+.1;time<line.end;time+=.25){
      const frame=sample(time,story),speaker=frame.actors.find(actor=>actor.speaking);
      if(previousCamera)assert.ok(Math.hypot(...frame.camera.eye.map((value,index)=>value-previousCamera[index]))<.15,
        `${story.id} ${scene.title}: camera changed sides inside a spoken line at ${time}`);
      previousCamera=frame.camera.eye;
      const point=speaker.action==='lie'?[speaker.x,speaker.y+.7,speaker.z+speaker.recline.height+.1]:
        [speaker.x,speaker.y,speaker.z+1.7*speaker.scale];
      for(const aspect of [16/9,9/16]){
        const fov=aspect<1?Math.min(102,2*Math.atan(Math.tan(frame.camera.fov*Math.PI/360)*1.35/aspect)*180/Math.PI):frame.camera.fov;
        const m=projection.multiply(projection.perspective(aspect,fov),projection.look(frame.camera.eye,frame.camera.target));
        const [x,y,z]=point,depth=m[3]*x+m[7]*y+m[11]*z+m[15];
        const sx=.5+(m[0]*x+m[4]*y+m[8]*z+m[12])/(2*depth),sy=.5-(m[1]*x+m[5]*y+m[9]*z+m[13])/(2*depth);
        assert.ok(depth>.12&&sx>.05&&sx<.95&&sy>.08&&sy<.76,
          `${story.id} ${scene.title} ${speaker.id} at ${time}: ${sx},${sy} (${aspect})`);
        faces++;
      }
    }
  }
  assert.ok(faces>4000);
});

test('reviewed Gate shots keep foreground heads from covering the lead or filling the frame',()=>{
  const projection=vm.runInContext('({look:storyStageLookAt,perspective:storyStagePerspective,multiply:storyStageMultiply})',context);
  let reviewed=0;
  for(const story of episodes)for(const scene of story.scenes){
    // Match the scene contact-sheet frames, including the obstructed map
    // at Gate 3 / scene 2 and the former head-sized foreground in Gate 12.
    const time=scene.start+(scene.end-scene.start)*.52,frame=sample(time,story);
    const beat=scene.moments[frame.season.beatIndex],cue=scene.staging.actions[frame.season.beatIndex].split(':')[0];
    const lead=frame.actors.find(actor=>actor.name===beat.subtitle?.speaker)||frame.actors.find(actor=>actor.id===cue);
    const face=actor=>actor.action==='lie'?[actor.x,actor.y+.7,actor.z+actor.recline.height+.1]:
      [actor.x,actor.y,actor.z+1.7*actor.scale];
    for(const aspect of [16/9,9/16]){
      const fov=aspect<1?Math.min(102,2*Math.atan(Math.tan(frame.camera.fov*Math.PI/360)*1.35/aspect)*180/Math.PI):frame.camera.fov;
      const m=projection.multiply(projection.perspective(aspect,fov),projection.look(frame.camera.eye,frame.camera.target));
      const project=([x,y,z])=>{
        const depth=m[3]*x+m[7]*y+m[11]*z+m[15];
        return {depth,x:.5+(m[0]*x+m[4]*y+m[8]*z+m[12])/(2*depth),y:.5-(m[1]*x+m[5]*y+m[9]*z+m[13])/(2*depth)};
      };
      const principal=project(face(lead)),halfHeight=Math.tan(fov*Math.PI/360);
      for(const actor of frame.actors){
        if(actor.action==='lie')continue;
        const head=project(face(actor)),headHeight=.52*actor.scale/(2*halfHeight*head.depth);
        if(head.depth>.12&&head.x>.025&&head.x<.975&&head.y>0&&head.y<1){
          assert.ok(headHeight<.36,`${story.id} scene ${frame.shotIndex+1}: ${actor.id}'s foreground head fills ${(headHeight*100).toFixed(1)}% of the image`);
        }
        if(actor===lead||head.depth<=.12||head.depth>=principal.depth-.4)continue;
        const rx=headHeight/(2*aspect),ry=headHeight/2;
        assert.ok(Math.abs(head.x-principal.x)>=rx||Math.abs(head.y-principal.y)>=ry,
          `${story.id} scene ${frame.shotIndex+1}: ${actor.id}'s head covers ${lead.id}'s face`);
        if(['sit','kneel'].includes(actor.action))continue;
        const torso=project([actor.x,actor.y,actor.z+1.03*actor.scale]);
        const halfWidth=.30*actor.scale/(2*halfHeight*torso.depth*aspect),halfBody=.5*actor.scale/(2*halfHeight*torso.depth);
        assert.ok(torso.depth<=.12||torso.depth>=principal.depth-.4||Math.abs(torso.x-principal.x)>=halfWidth||Math.abs(torso.y-principal.y)>=halfBody,
          `${story.id} scene ${frame.shotIndex+1}: ${actor.id}'s torso covers ${lead.id}'s face`);
      }
      reviewed++;
    }
  }
  assert.equal(reviewed,2*episodes.reduce((total,story)=>total+story.scenes.length,0));
});


test('departure cues move the named characters and the three knocks own exact sound times',()=>{
  const routes=vm.runInContext('GATE_SEASON_WALKS',context);
  for(const [key,actors] of Object.entries(routes)){
    const [episode,index,beatIndex]=key.split(':').map(Number),story=episodes.find(s=>s.episode===episode);
    const scene=story.scenes[index],beat=scene.moments[beatIndex];
    for(const [id,marks] of Object.entries(actors)){
      const before=sample(beat.start,story).actors.find(actor=>actor.id===id);
      const after=sample(beat.start+marks.at(-1)[0]+.1,story).actors.find(actor=>actor.id===id);
      assert.ok(Math.hypot(before.x-after.x,before.y-after.y)>.65,`${key} ${id} never left its mark`);
    }
  }
  for(const story of episodes)for(const scene of story.scenes)for(const [index,action] of scene.staging.actions.entries()){
    if(!action.endsWith(':tap'))continue;
    const beat=scene.moments[index],id=action.split(':')[0];
    for(const offset of [7,7.55,10]){
      const time=beat.start+offset,frame=sample(time,story),actor=frame.actors.find(a=>a.id===id);
      assert.ok(story.soundCues.some(cue=>cue.at===time&&cue.type==='answer'));
      assert.ok(actor.contacts?.[0]?.weight>.99,'the hand is engaged when the wooden knock sounds');
      if(frame.season.set!=='ferry')assert.ok(frame.season.props.some(prop=>prop.id==='signal-post'&&prop.variant==='knock-post'));
    }
    let previous=null;
    for(let time=Math.max(scene.start,beat.start-.5);time<Math.min(scene.end,beat.end+.5);time+=1/60){
      const actor=sample(time,story).actors.find(a=>a.id===id);
      if(previous!==null){
        const turn=Math.abs(Math.atan2(Math.sin(actor.heading-previous),Math.cos(actor.heading-previous)));
        assert.ok(turn<.12,`${story.id} ${id} abruptly turns into/out of the knock at ${time}`);
      }
      previous=actor.heading;
    }
  }
});
