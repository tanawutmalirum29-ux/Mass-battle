import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-season','story-drama-preview','story-drama-funeral','story-drama-stage','story-stage','story-heads','story-villagers','story-actors'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context);
const {STORY_FILM,CinematicStory,PLANNED_EPISODES,plannedEpisodeFrame,planEpisode,FILM_SHOTS}=
  vm.runInContext('({STORY_FILM,CinematicStory,PLANNED_EPISODES,plannedEpisodeFrame,planEpisode,FILM_SHOTS})',context);

test('all twelve Gate episodes have an unbroken screenplay and illustrated locations',()=>{
  const season=[STORY_FILM,...PLANNED_EPISODES];
  assert.equal(season.length,12);
  assert.equal(new Set(season.map(e=>e.id)).size,12);
  assert.equal(new Set(season.map(e=>e.title)).size,12);
  const descriptions=new Set();
  for(const [i,story] of season.entries()){
    assert.equal(story.episode,i+1);
    assert.ok(story.duration>=300);
    assert.equal(story.scenes[0].start,0);
    assert.equal(story.scenes.at(-1).end,story.duration);
    if(i===0){
      assert.ok(FILM_SHOTS.every(s=>s.eye||s.follow),'every premiere cut has a camera');
      continue;
    }
    const film=new CinematicStory(story,story.scenes,plannedEpisodeFrame);
    let at=0,dialogues=0;
    for(const [index,scene] of story.scenes.entries()){
      assert.equal(scene.start,at);
      for(const beat of scene.moments){
        assert.equal(beat.start,at);
        assert.ok(beat.end>at);
        const frame=film.seek(at);
        assert.equal(frame.shotIndex,index);
        assert.equal(frame.season.description,beat.description);
        assert.equal(frame.setId,story.episode===2?'city':'gate-season-'+scene.staging.set);
        assert.ok(beat.description.length>16);
        assert.ok(!descriptions.has(beat.description),'no repeated filler card');descriptions.add(beat.description);
        assert.ok(frame.actors.length>0);assert.ok(frame.camera.eye.every(Number.isFinite));
        assert.equal(frame.board,undefined);
        if(beat.subtitle){
          dialogues++;
          const line=beat.subtitle;
          assert.ok(line.start>=at&&line.end<=beat.end&&line.end-line.start>=4);
          const middle=(line.start+line.end)/2,copy=film.sample(middle);
          assert.equal(copy.subtitle.text,line.text);assert.equal(copy.subtitle.speaker,line.speaker);
          film.seek(story.duration);assert.deepEqual(film.sample(middle),copy);
          assert.equal(film.sample(line.end).subtitle,null);
        }
        at=beat.end;
      }
      assert.equal(at,scene.end);
    }
    assert.ok(dialogues>0,'each illustrated episode has exchanges as well as staging');
    assert.equal(film.seek(299.99).finished,false);
    assert.equal(film.seek(Infinity).time,0);
    film.seek(at-.5);film.step(5);assert.equal(film.time,at);assert.equal(film.finished,true);
    assert.equal(film.restart().shot.number,1);
  }
});

test('revising a beat moves later cuts and dialogue together, with a hard five-minute floor',()=>{
  const script=[['คลัง','เปิดหน้าต่าง',[[150,'ธามเปิดหน้าต่าง']]],['ตลาด','ถอดผ้าใบ',[[152,'สายแกะปมเชือก','สาย','ช่วยรับมุมผ้าที']]]];
  const compile=()=>planEpisode(2,'ทดสอบ','',script);
  assert.equal(compile().duration,302);
  script[0][2][0][0]+=9;
  const updated=compile();
  assert.equal(updated.scenes[1].start,159);assert.equal(updated.duration,311);
  assert.equal(updated.scenes[1].moments[0].subtitle.start,162);
  script[0][2][0][0]=140;assert.throws(compile,/5 นาที/);
});

test('a single unfinished cut inside an illustrated episode becomes a black card without moving neighbouring cuts',()=>{
  const saved=FILM_SHOTS[1];
  try{
    FILM_SHOTS[1]={start:saved.start,end:saved.end,label:saved.label,description:'พ่อค้าเปิดผ้าใบทางเดินตลาด'};
    const film=new CinematicStory(),frame=film.seek(saved.start);
    assert.equal(frame.board.description,FILM_SHOTS[1].description);
    assert.equal(frame.actors.length,0);assert.equal(frame.camera,undefined);
    assert.ok(film.sample(saved.end).camera);
  }finally{FILM_SHOTS[1]=saved;}
});

test('the separate drama preview has 12 playable episodes, 55 cuts and isolated cue times',()=>{
  const dramas=vm.runInContext('DRAMA_PREVIEW_EPISODES',context);
  const existingIds=new Set([STORY_FILM,...PLANNED_EPISODES].map(s=>s.id));
  assert.equal(dramas.length,12);
  let cuts=0,lines=0;
  for(const [i,story] of dramas.entries()){
    assert.equal(story.episode,i+1);assert.equal(story.storyboard,true);
    assert.equal(story.series,'ฉันยังไม่ตาย');assert.ok(!existingIds.has(story.id));existingIds.add(story.id);
    const film=new CinematicStory(story,story.scenes,plannedEpisodeFrame);
    let at=0;
    for(const [index,scene] of story.scenes.entries()){
      cuts++;assert.equal(scene.start,at);
      for(const beat of scene.moments){
        assert.equal(beat.start,at);assert.ok(beat.end>at);
        const frame=film.seek(at);
        assert.equal(frame.shotIndex,index);assert.equal(frame.board.location,scene.location);
        assert.equal(frame.board.description,beat.description);assert.equal(frame.actors.length,0);
        if(beat.subtitle){
          lines++;
          const s=beat.subtitle;
          assert.ok(s.start>=at&&s.end<beat.end&&s.end>s.start);
          const line=film.sample((s.start+s.end)/2).subtitle;
          assert.equal(line.speaker,s.speaker);assert.equal(line.text,s.text);
          assert.equal(film.sample(s.end).subtitle,null);
        }
        at=beat.end;
      }
      assert.equal(scene.end,at);
    }
    assert.equal(story.duration,at);
    assert.equal(film.seek(story.duration).finished,true);
    assert.equal(film.restart().shot.number,1);
  }
  assert.equal(cuts,55);assert.equal(lines,112);
});

test('the first three Still Alive shots share a separate Thai pavilion and timed cast, leaving later cards and voice cues intact',()=>{
  const x=vm.runInContext(`(()=>{
    const source=DRAMA_PREVIEW_EPISODES[0], story=dramaFuneralEpisode(source);
    const film=new CinematicStory(story,story.scenes,dramaFuneralFrame);
    const mesh=new StoryMesh();buildDramaFuneralSet(mesh);
    return {source,story,film,mesh,second:dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[1])};
  })()`,context);
  const {source,story,film,mesh,second}=x;
  assert.equal(story.illustratedShots,5);
  assert.equal(second.illustratedShots,4);
  assert.equal(source.duration,story.duration);assert.equal(source.scenes,story.scenes);
  assert.equal(mesh.data.length%27,0);
  assert.ok(mesh.data.every(Number.isFinite));
  assert.ok(mesh.data.length/27>=1000&&mesh.data.length/27<12000,'dedicated static scene budget');
  const at=film.sample(6),after=film.sample(14.3);
  assert.equal(at.setId,'drama-funeral');assert.ok(!at.board&&at.camera);
  const a=at.actors.find(a=>a.id==='lada'),b=after.actors.find(a=>a.id==='lada');
  assert.ok(a.moving&&a.y<0);assert.ok(!b.moving&&b.y>4);
  assert.equal(at.actors.find(a=>a.id==='lada').villager.face,at.actors.find(a=>a.id==='mala').villager.face);
  assert.notEqual(at.actors.find(a=>a.id==='lada').villager.palette.cloth,at.actors.find(a=>a.id==='mala').villager.palette.cloth);
  for(const line of source.scenes[0].moments.map(m=>m.subtitle).filter(Boolean)){
    const f=film.sample(line.start+.08);
    assert.equal(f.subtitle.text,line.text);
    assert.equal(f.actors.filter(a=>a.speaking).length,1);
    assert.equal(f.actors.find(a=>a.speaking).name,line.speaker);
  }
  for(const s of story.scenes.slice(1,3)){
    for(const {subtitle} of s.moments.filter(m=>m.subtitle)){
      const f=film.sample(subtitle.start+.11);
      assert.equal(f.subtitle.text,subtitle.text);assert.equal(f.setId,'drama-funeral');
      assert.equal(f.actors.filter(a=>a.speaking).length,1);
      assert.equal(f.actors.find(a=>a.speaking).name,subtitle.speaker);
    }
  }
  assert.equal(film.sample(story.scenes[4].start).setId,'drama-office');
  assert.ok(plannedEpisodeFrame(0,second).board);
  assert.deepEqual(film.seek(6),at);
});


test('Mala is the subject of the staged funeral, Lada survives and both conspirators knowingly work together',()=>{
  const season=vm.runInContext('DRAMA_PREVIEW_EPISODES',context);
  const opening=season[0],funeral=opening.scenes[0];
  assert.equal(opening.title,'งานศพของน้อง');
  assert.match(funeral.moments[0].description,/กรอบรูปหน้าศาลา.*มาลา/);
  assert.match(funeral.moments[1].description,/ลดาในชุดคนไข้/);
  const middle=season.flatMap(e=>e.scenes.flatMap(s=>s.moments));
  const admissions=middle.map(m=>m.subtitle).filter(Boolean);
  assert.match(admissions.find(c=>c.text.includes('เราสองคนทำร้ายพี่')).text,/เราสองคน.*ทำร้าย.*งานศพของฉัน/);
  assert.ok(admissions.some(c=>c.speaker==='ลุงเสริม'&&c.text.includes('ชีพจร')));
  assert.ok(admissions.some(c=>c.speaker==='ผู้จัดการมรดก'&&c.text.includes('ลูกสาวคนโต')));
  assert.ok(admissions.some(c=>c.speaker==='ธีรวัฒน์'&&c.text.includes('ร่วมตัดสินใจตั้งแต่ก่อนจัดงานศพ')));
  assert.ok(!admissions.some(c=>/ไฟไหม้|กลิ่นไฟ|ลบเทป/.test(c.text)));
});


test('the funeral exchange keeps distinct private and public delivery, safe marks, and one visible speaker',()=>{
  const result=vm.runInContext(`(()=>{
    const story=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[0]),film=new CinematicStory(story,story.scenes,dramaFuneralFrame);
    const project=(f,aspect)=>{
      const fov=aspect<1?Math.min(102,2*Math.atan(Math.tan(f.camera.fov*Math.PI/360)*1.35/aspect)*180/Math.PI):f.camera.fov;
      const m=storyStageMultiply(storyStagePerspective(aspect,fov),storyStageLookAt(f.camera.eye,f.camera.target));
      const a=f.actors.find(a=>a.speaking),x=a.x,y=a.y,z=a.z+1.62*a.scale,w=m[3]*x+m[7]*y+m[11]*z+m[15];
      return {x:.5+(m[0]*x+m[4]*y+m[8]*z+m[12])/(2*w),y:.5-(m[1]*x+m[5]*y+m[9]*z+m[13])/(2*w),w};
    };
    const privateLine=story.scenes[1].moments[1].subtitle,publicLine=story.scenes[2].moments[1].subtitle;
    const tone=line=>film.sample(line.start+.6).actors.find(a=>a.id==='mala').performance.tone;
    const samples=[];
    for(const s of story.scenes.slice(1,3))for(let t=s.start;t<s.end;t+=.15){
      const f=film.sample(t),cast=f.actors.slice(0,3);
      const sep=Math.min(...cast.flatMap((a,i)=>cast.slice(i+1).map(b=>Math.hypot(a.x-b.x,a.y-b.y))));
      samples.push({t,sep,projected:f.subtitle?[16/9,9/16].map(r=>project(f,r)):[]});
    }
    const before=film.sample(story.scenes[1].start-.001).actors.slice(0,3),after=film.sample(story.scenes[1].start).actors.slice(0,3);
    return {whisper:tone(privateLine),public:tone(publicLine),samples,travel:before.map((a,i)=>Math.hypot(a.x-after[i].x,a.y-after[i].y))};
  })()`,context);
  assert.equal(result.whisper,'concern');assert.equal(result.public,'warm');
  assert.ok(result.travel.every(d=>d<.01),'continues from the opening marks');
  for(const {t,sep,projected} of result.samples){
    assert.ok(sep>.60,'cast intersects at '+t);
    for(const p of projected)assert.ok(p.w>.12&&p.x>.05&&p.x<.95&&p.y>.08&&p.y<.76,
      'speaking face visible '+t+' '+JSON.stringify(p));
  }
});

test('the temple road keeps the choice between cars visible and cues each speaker without changing the cut',()=>{
  const result=vm.runInContext(`(()=>{
    const story=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[0]),s=story.scenes[3],film=new CinematicStory(story,story.scenes,dramaFuneralFrame);
    const mesh=new StoryMesh();buildDramaTempleRoad(mesh);
    const cues=s.moments.map(a=>a.subtitle).filter(Boolean);
    const samples=[];
    for(let t=s.start;t<s.end;t+=.10){
      const f=film.sample(t),a=f.actors.find(x=>x.id==='lada'),talker=f.actors.find(x=>x.speaking);
      const close=Math.min(...f.actors.filter(x=>x!==a).map(x=>Math.hypot(a.x-x.x,a.y-x.y)));
      const carClear=f.actors.every((p)=>!(Math.abs(p.x+3.92)<.99&&Math.abs(p.y+7.76)<2.1)
        &&!(Math.abs(p.x-3.58)<1.09&&Math.abs(p.y+8.16)<2.34));
      let angle=0;
      if(talker){
        const dx=f.camera.eye[0]-talker.x,dy=f.camera.eye[1]-talker.y;
        angle=(dx*Math.cos(talker.heading)+dy*Math.sin(talker.heading))/Math.hypot(dx,dy);
      }
      samples.push({t,set:f.setId,close,carClear,speaking:f.actors.filter(x=>x.speaking).length,
        subtitle:f.subtitle?.speaker,name:talker?.name,angle});
    }
    const a=film.sample(s.start+1.55).actors.find(x=>x.id==='lada'),b=film.sample(s.end-.025).actors.find(x=>x.id==='lada');
    return {samples,cues:cues.map(c=>c.speaker).join('|'),next:film.sample(s.end).setId==='drama-office',
      crossed:a.x<-1.5&&b.x>1.4,finite:mesh.data.every(Number.isFinite),triangles:mesh.data.length/27};
  })()`,context);
  assert.equal(result.cues,'ลุงเสริม|ลดา');
  assert.ok(result.crossed&&result.next&&result.finite);
  assert.ok(result.triangles>1000&&result.triangles<12000,'triangle budget: '+result.triangles);
  for(const f of result.samples){
    assert.equal(f.set,'drama-temple-road');
    assert.ok(f.close>.72&&f.carClear,JSON.stringify(f));
    assert.equal(f.speaking,f.subtitle?1:0);
    assert.equal(f.name,f.subtitle);
    if(f.name)assert.ok(f.angle>.40,'speaking face turns toward camera: '+f.name+' '+f.angle);
  }
});

test('the office hands visibly land the ribbon and folder before the two exact inheritance cues',()=>{
  const result=vm.runInContext(`(()=>{
    const story=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[0]),scene=story.scenes[4],u=scene.start;
    const film=new CinematicStory(story,story.scenes,dramaFuneralFrame);
    const mesh=new StoryMesh();buildDramaOfficeSet(mesh);
    const world=(a,p)=>{const c=Math.cos(a.heading),s=Math.sin(a.heading),k=a.scale;
      return [a.x+(p[0]*c-p[1]*s)*k,a.y+(p[0]*s+p[1]*c)*k,a.z+p[2]*k];};
    let correct=true,maxReach=0,noCollision=true,finite=true;
    for(let t=u;t<scene.end;t+=.08){
      const f=film.sample(t),target=f.actors.filter(a=>a.speaking);
      correct&&=f.setId==='drama-office'&&(!f.subtitle?!target.length:target.length===1&&target[0].name===f.subtitle.speaker);
      for(const [i,a] of f.actors.entries()){
        const pose=storyActorPose(a,t),g=a.contacts[i];
        noCollision&&=a.y<=.53||a.y>=2.21;
        if(g.weight>.99)maxReach=Math.max(maxReach,Math.hypot(...world(a,pose.hands[i]).map((x,j)=>x-g.point[j])));
      }
      const dynamic=new StoryMesh();drawDramaOfficeProps(dynamic,f);
      finite&&=dynamic.data.every(Number.isFinite)&&f.props.every(p=>p.point.every(Number.isFinite)&&p.point[2]>=.89);
    }
    const justBefore=film.sample(u+4.25),after=film.sample(u+5.1),again=film.sample(scene.end-.01);
    const rested=JSON.stringify(after.props)===JSON.stringify(again.props);
    const successive=justBefore.props[0].point[2]===after.props[0].point[2]&&justBefore.props[1].point[2]>after.props[1].point[2];
    return {correct,maxReach,rested,successive,noCollision,finite:finite&&mesh.data.every(Number.isFinite)};
  })()`,context);
  assert.ok(result.correct&&result.rested&&result.successive&&result.noCollision&&result.finite,JSON.stringify(result));
  assert.ok(result.maxReach<.025,'desk hand contact error '+result.maxReach);
});

test('the flashback cuts from empty water to dry ground and retains authentic Thai speaker marks',()=>{
  const data=vm.runInContext(`(()=>{
    const source=DRAMA_PREVIEW_EPISODES[1],story=dramaFuneralEpisode(source);
    const film=new CinematicStory(story,story.scenes,dramaFuneralFrame),s=story.scenes[0],rows=[];
    const mesh=new StoryMesh();buildDramaRiverBank(mesh);
    for(let t=0;t<s.end;t+=.12){
      const f=film.sample(t);const actor=f.actors.find(a=>a.speaking);
      rows.push({title:f.openingTitle,ground:f.actors.every(a=>a.y>1.12&&a.z>=0),
        visible:f.actors.filter(a=>a.visible).length,closed:t<1.47,
        voice:actor?.name,subtitle:f.subtitle?.speaker,
        dry:f.actors.every(a=>a.costume!=='hospital-gown'),set:f.setId});
    }
    return {rows,unchanged:source.scenes===story.scenes,after:film.sample(s.end).setId==='drama-emergency',
      finite:mesh.data.every(Number.isFinite),tris:mesh.data.length/27};
  })()`,context);
  assert.ok(data.unchanged&&data.after&&data.finite&&data.tris<12000);
  for(const f of data.rows){
    assert.ok(f.ground&&f.dry);
    assert.equal(f.set,'drama-river-bank');
    assert.equal(f.visible,f.closed?0:2);
    assert.equal(f.voice,f.subtitle);
  }
});

test('Bangkok has a varied waterfront silhouette and a reusable day skyline, with repeatable city motion',()=>{
  const sample=vm.runInContext(`(()=>{
    const skyline=new StoryMesh();buildDramaBangkokSkyline(skyline);
    const day=new StoryMesh();buildDramaBangkokSkyline(day,-61,false);
    const river=new StoryMesh();buildDramaBangkokWaterfront(river);
    const transit=t=>{const m=new StoryMesh();drawDramaBangkokTransit(m,t);return m.data;};
    const at=transit(.5),next=transit(1.5),replay=transit(.5);
    const highest=Math.max(...skyline.data.filter((_,i)=>i%9===2));
    return {highest,staticTris:river.data.length/27,dayTris:day.data.length/27,motionTris:at.length/27,shift:next[0]-at[0],
      seek:at.length===replay.length&&at.every((v,i)=>v===replay[i]),finite:[...at,...day.data].every(Number.isFinite)};
  })()`,context);
  assert.ok(sample.highest>=39&&sample.highest<50);
  assert.ok(sample.staticTris<12000&&sample.dayTris<3000&&sample.motionTris<2500);
  assert.ok(Math.abs(sample.shift-2.82)<.001&&sample.seek&&sample.finite);
});

test('Somjai clears the bed, draws the privacy curtain and stays distinct from Lada on the exact cues',()=>{
  const out=vm.runInContext(`(()=>{
    const story=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[1]),scene=story.scenes[1],film=new CinematicStory(story,story.scenes,dramaFuneralFrame);
    const range=[];
    for(let t=scene.start;t<scene.end;t+=.08){
      const f=film.sample(t),n=f.actors.find(a=>a.id==='somjai'),l=f.actors.find(a=>a.id==='lada'),c=f.props[0];
      const m=new StoryMesh();drawDramaEmergencyCurtain(m,f);
      range.push({t,set:f.setId,clear:n.x>1.17||n.y>3.22,open:c.open,dual:n.facialGeometry.width!==l.facialGeometry.width&&n.villager.hat!==l.villager.hat,
        finite:m.data.every(Number.isFinite)&&c.point.every(Number.isFinite),subtitle:f.subtitle?.speaker,spoken:f.actors.find(a=>a.speaking)?.name});
    }
    const hand=film.sample(scene.start+5.95).actors.map(a=>a.contacts.find(Boolean));
    return {range,handGap:Math.hypot(...hand[0].point.map((x,i)=>x-hand[1].point[i])),next:film.sample(scene.end).setId==='drama-family-house'};
  })()`,context);
  assert.ok(out.next&&out.handGap<.07);
  assert.equal(out.range[0].open,0);
  assert.equal(out.range.at(-1).open,1);
  for(let i=0;i<out.range.length;i++){
    const f=out.range[i];assert.ok(f.clear&&f.dual&&f.finite,JSON.stringify(f));
    assert.equal(f.set,'drama-emergency');assert.equal(f.spoken,f.subtitle);
    if(i)assert.ok(f.open+1e-9>=out.range[i-1].open);
  }
});

test('the family confrontation keeps the unverified death in its question and moves adjacent audio cues together',()=>{
  const data=vm.runInContext(`(()=>{
    const story=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[1]),s=story.scenes[2],film=new CinematicStory(story,story.scenes,dramaFuneralFrame);
    const lines=s.moments.map(m=>m.subtitle).filter(Boolean);
    const final=film.sample(s.end-.025),table=[];
    for(let t=s.start;t<s.end;t+=.10){
      const f=film.sample(t),cast=f.actors;
      const sep=Math.min(...cast.flatMap((a,i)=>cast.slice(i+1).map(b=>Math.hypot(a.x-b.x,a.y-b.y))));
      table.push({t,set:f.setId,sep,count:cast.filter(a=>a.speaking).length,voice:cast.find(a=>a.speaking)?.name,sub:f.subtitle?.speaker});
    }
    return {table,lines,anchors:story.scenes.map(s=>s.start),neighbours:[story.scenes[1].moments[1].subtitle.start,
      story.scenes[3].moments[1].subtitle.start],cutoff:s.end,last:final.camera.label,
      held:final.actors.filter(a=>a.speaking).length,next:film.sample(s.end).setId==='drama-pickup-cabin'};
  })()`,context);
  assert.deepEqual(Array.from(data.anchors),[0,14.25,32.5,48.25]);
  assert.deepEqual(Array.from(data.neighbours),[20.57,55.57]);
  assert.match(data.lines[0].text,/ใครบอก/);assert.match(data.lines[1].text,/พักก่อน/);
  assert.match(data.lines[2].text,/ดีใจ/);
  assert.deepEqual(Array.from(data.lines,l=>l.speaker),['คุณนภา','ธีรวัฒน์','มาลา']);
  assert.equal(data.last,'คุณนภาฟัง แต่ยังไม่เชื่อ');
  assert.equal(data.held,0);assert.ok(data.next);
  for(const f of data.table){
    assert.equal(f.set,'drama-family-house');
    assert.ok(f.sep>.76,JSON.stringify(f));assert.equal(f.count,f.sub?1:0);assert.equal(f.voice,f.sub);
  }
});

test('Mala finishes the public reassurance before her private reaction gives her away',()=>{
  const out=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[0]),f=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const line=s.scenes[2].moments[1].subtitle;
    const visible=t=>{const a=f.sample(t).actors.find(x=>x.id==='mala');return [!!a.speaking,a.performance?.tone,a.reaction?.tone,a.gazeWeight];};
    return {speak:visible(line.end-.55),slip:visible(line.end+.50),settle:visible(line.end+1.19)};
  })()`,context);
  assert.equal(out.speak[0],true);assert.equal(out.speak[1],'warm');
  assert.equal(out.slip[0],false);assert.equal(out.slip[2],'concern');assert.ok(out.slip[3]>.7);
  assert.equal(out.settle[2],undefined);
});

test('the pickup follows the revised closing cues with seated performers and both hands at the wheel',()=>{
  const data=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[1]),c=s.scenes[3];
    const film=new CinematicStory(s,s.scenes,dramaFuneralFrame),mesh=new StoryMesh();buildDramaPickupCabin(mesh);
    const rows=[];
    for(let t=c.start;t<c.end;t+=.19){
      const f=film.sample(t),serm=f.actors.find(a=>a.id==='serm'),pose=storyActorPose(serm,t);
      const handErrors=pose.hands.map((h,i)=>{
        const w=[serm.x-h[1]*serm.scale,serm.y+h[0]*serm.scale,serm.z+h[2]*serm.scale];
        return Math.hypot(...w.map((x,j)=>x-serm.contacts[i].point[j]));
      });
      const motion=new StoryMesh();drawDramaPickupTraffic(motion,f);
      rows.push({t,set:f.setId,seated:f.actors.every(a=>a.action==='sit'),hand:Math.max(...handErrors),
        light:motion.data.every(Number.isFinite),voice:f.actors.find(a=>a.speaking)?.name,sub:f.subtitle?.speaker});
    }
    return {rows,finite:mesh.data.every(Number.isFinite),triangles:mesh.data.length/27,len:c.end,
      cues:c.moments.map(b=>b.subtitle?.start).filter(Boolean),mirror:film.sample(c.start+2.2).camera.label};
  })()`,context);
  assert.equal(data.len,67.75);
  assert.deepEqual(Array.from(data.cues),[55.57,62.57]);
  assert.equal(data.mirror,'ไฟบนถนนไหลผ่านกระจกข้าง');
  assert.ok(data.finite&&data.triangles<5500);
  for(const f of data.rows){
    assert.equal(f.set,'drama-pickup-cabin');assert.equal(f.voice,f.sub);
    assert.ok(f.seated&&f.light&&f.hand<.04,JSON.stringify(f));
  }
});

test('the inheritance briefing opens the folder by hand and the mother does not answer for Mala',()=>{
  const out=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[2]),scene=s.scenes[0],film=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const mesh=new StoryMesh();buildDramaBriefingRoom(mesh);
    let maxReach=0,count=0;
    for(let t=2.2;t<4.14;t+=.08){
      const f=film.sample(t),m=f.actors[0],h=storyActorPose(m,t).hands[1],g=m.contacts[1];
      const hand=[m.x+h[1],m.y-h[0],m.z+h[2]];
      maxReach=Math.max(maxReach,Math.hypot(...hand.map((x,j)=>x-g.point[j])));
      const dy=new StoryMesh();drawDramaBriefingFolder(dy,f);if(dy.data.every(Number.isFinite))count++;
    }
    const c=film.sample(18.5),last=film.sample(21.23);
    return {maxReach,count,end:scene.end,line:scene.moments[1].subtitle.start,cue:scene.moments[2].subtitle.start,
      angle:film.sample(5).props[0].angle,reply:c.actors.find(a=>a.speaking)?.id,looking:c.actors.find(a=>a.id==='mala').lookAt[0],
      last:last.camera.label,mother:last.actors.find(a=>a.id==='napha').speaking,after:film.sample(scene.end).setId==='drama-office-hall',
      finite:mesh.data.every(Number.isFinite)};
  })()`,context);
  assert.equal(out.end,21.25);assert.equal(out.line,6.32);assert.equal(out.cue,16.32);
  assert.ok(out.finite&&out.count>20&&out.maxReach<.025&&out.angle>2.6);
  assert.equal(out.reply,'mala');assert.ok(out.looking<-.75);
  assert.equal(out.last,'คุณนภาไม่ตอบแทน');assert.equal(out.mother,false);assert.ok(out.after);
});

test('the hall conversation shows a real shared hand contact and releases it before the reply',()=>{
  const out=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[2]),l=s.scenes[1],film=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    let maxError=0,maxPalmGap=0,minActorGap=Infinity;
    const samples=[];
    for(let t=l.start;t<l.end;t+=.095){
      const f=film.sample(t),[a,b]=f.actors;
      minActorGap=Math.min(minActorGap,Math.hypot(a.x-b.x,a.y-b.y));
      if(a.contacts[1].weight>.99){
        const palms=[[a,1],[b,0]].map(([who,i])=>{
          const h=storyActorPose(who,t).hands[i],c=Math.cos(who.heading),s=Math.sin(who.heading),scale=who.scale;
          const w=[who.x+(c*h[0]-s*h[1])*scale,who.y+(s*h[0]+c*h[1])*scale,who.z+h[2]*scale];
          maxError=Math.max(maxError,Math.hypot(...w.map((v,n)=>v-who.contacts[i].point[n])));
          return w;
        });
        maxPalmGap=Math.max(maxPalmGap,Math.hypot(...palms[0].map((v,n)=>v-palms[1][n])));
      }
      if(f.subtitle)samples.push({set:f.setId,expected:f.subtitle.speaker,actual:f.actors.find(a=>a.speaking)?.name});
    }
    const response=film.sample(34.5),later=film.sample(l.end);
    return {maxError,maxPalmGap,minActorGap,samples,next:later.setId==='drama-bangkok-cafe',letGo:response.actors[0].contacts[1].weight,
      start:l.start,end:l.end};
  })()`,context);
  assert.equal(out.start,21.25);assert.equal(out.end,39.25);assert.ok(out.next&&out.letGo===0);
  assert.ok(out.maxError<.05&&out.maxPalmGap>.015&&out.maxPalmGap<.09&&out.minActorGap>.96,JSON.stringify({err:out.maxError,gap:out.maxPalmGap,space:out.minActorGap}));
  assert.ok(out.samples.every(s=>s.set==='drama-office-hall'&&s.expected===s.actual));
});

test('the cafe and lodging reveal the human stakes without moving earlier cue keys',()=>{
  const out=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[2]),a=s.scenes[2],b=s.scenes[3],film=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const samples=[];
    for(let t=a.start;t<b.end;t+=.15){
      const f=film.sample(t);samples.push({stage:f.setId,voice:f.actors.find(x=>x.speaking)?.name,sub:f.subtitle?.speaker,
        finite:f.props.every(q=>q.point.every(Number.isFinite)),named:f.actors.slice(0,2).map(a=>a.id).join('/')});
    }
    const p1=film.sample(a.start+.2).props[0].point[0],p2=film.sample(a.start+5.1).props[0].point[0];
    const h1=film.sample(b.start+.2).props[0].point[2],h2=film.sample(b.start+5.2).props[0].point[2],h3=film.sample(b.end-.02).props[0].point[2];
    const cues=s.scenes.flatMap(scene=>scene.moments.map(m=>m.subtitle?.start).filter(Boolean));
    return {samples,p1,p2,h1,h2,h3,end:s.duration,cues};
  })()`,context);
  assert.deepEqual(Array.from(out.cues),[6.32,16.32,27.57,32.82,46.57,53.57,65.57,72.82]);assert.equal(out.end,76.75);
  assert.ok(out.p1-out.p2>.24&&out.h2-out.h1>.28&&out.h1===out.h3);
  assert.ok(out.samples.some(f=>f.stage==='drama-bangkok-cafe')&&out.samples.some(f=>f.stage==='drama-lodging'));
  for(const f of out.samples){assert.ok(f.finite);assert.equal(f.voice,f.sub);assert.equal(f.named,'lada/ploen');}
});

test('the workshop introduces two witnesses without inventing or revealing patient records',()=>{
  const data=vm.runInContext(`(()=>{
    const story=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[3]),film=new CinematicStory(story,story.scenes,dramaFuneralFrame);
    const rows=[];
    for(const scene of story.scenes.slice(0,2))for(let t=scene.start;t<scene.end;t+=.18){
      const f=film.sample(t),[a,b]=f.actors;
      rows.push({stage:f.setId,sep:Math.hypot(a.x-b.x,a.y-b.y),s:f.subtitle?.speaker,a:f.actors.find(x=>x.speaking)?.name,
        sealed:f.setId==='drama-records-hall'?f.props.length===0:true});
    }
    const a=film.sample(1).props[0].point,b=film.sample(6).props[0].point;
    return {rows,next:film.sample(story.scenes[2].start).setId==='drama-inheritance-office',moved:a[0]-b[0],keys:story.scenes.map(s=>s.start)};
  })()`,context);
  assert.deepEqual(Array.from(data.keys),[0,19,39.5]);assert.ok(data.next&&data.moved>.19);
  for(const f of data.rows){
    assert.equal(f.s,f.a);assert.ok(f.sep>1.05&&f.sealed);
    assert.ok(f.stage==='drama-riverside-workshop'||f.stage==='drama-records-hall');
  }
});

test('the evidence briefing keeps the appointment paper distinct and the response does not move the edit points',()=>{
  const out=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[3]),film=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const f=film.sample(46.9),a=film.sample(55.2),end=film.sample(60.999);
    return {cuts:s.scenes.map(q=>q.start),end:s.duration,stage:end.setId,papers:f.props.map(p=>p.id),speaker:[f.subtitle?.speaker,a.subtitle?.speaker],
      visible:[f.actors.find(x=>x.speaking)?.name,a.actors.find(x=>x.speaking)?.name]};
  })()`,context);
  assert.deepEqual(Array.from(out.cuts),[0,19,39.5]);assert.equal(out.end,61);
  assert.equal(out.stage,'drama-inheritance-office');assert.deepEqual(Array.from(out.papers),['evidence-ledger','appointment-paper']);
  assert.deepEqual(Array.from(out.speaker),['ผู้จัดการมรดก','ลดา']);assert.deepEqual(Array.from(out.visible),Array.from(out.speaker));
});

test('Still Alive episode five preserves the visible refusal and finishes all five stages',()=>{
  const r=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[4]),f=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const stages=s.scenes.map(scene=>f.sample(scene.start+.1).setId);
    const lines=s.scenes.flatMap(scene=>scene.moments.filter(x=>x.subtitle).map(x=>x.subtitle));
    const speech=lines.map(line=>{const fr=f.sample(line.start+.2);return [fr.subtitle.text,fr.actors.find(x=>x.speaking)?.name,fr.camera.eye.every(Number.isFinite)];});
    const hand=t=>f.sample(t).actors.find(x=>x.id==='teera').contacts[0].weight;
    const box=t=>f.sample(t).props.find(p=>p.id==='dressing-keepsake').open;
    return {stages,speech,lines,beat:[hand(23.1),hand(31.2),box(74.6),box(78)],duration:s.duration,
      last:f.sample(s.duration-.001).shot.number,city:f.sample(21).actors.filter(x=>x.id.startsWith('parking-')).length};
  })()`,context);
  assert.deepEqual(Array.from(r.stages),['drama-dressing-room','drama-office-parking','drama-perfume-hall','drama-lodging','drama-dressing-room']);
  assert.equal(r.lines.length,10);assert.equal(r.duration,86.75);assert.equal(r.last,5);assert.equal(r.city,2);
  assert.match(r.lines[3].text,/ผมเลือกคุณ เรื่องอื่นค่อยคุยกันนะ/);
  assert.ok(r.beat[0]>.99&&r.beat[1]===0&&r.beat[2]>.99&&r.beat[3]===0);
  for(let i=0;i<r.lines.length;i++)assert.deepEqual(Array.from(r.speech[i]),[r.lines[i].text,r.lines[i].speaker,true]);
});

test('Still Alive episode six shows memory first and separates it from the archive evidence',()=>{
  const r=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[5]),f=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const stages=s.scenes.map(scene=>f.sample(scene.start+.1).setId);
    const lines=s.scenes.flatMap(scene=>scene.moments.filter(x=>x.subtitle).map(x=>x.subtitle));
    const voice=lines.map(line=>{const fr=f.sample(line.start+.2);return [fr.subtitle.text,fr.actors.find(x=>x.speaking)?.name,fr.camera.eye.every(Number.isFinite)];});
    const hold=f.sample(26.2).actors.map(a=>a.contacts?.find(Boolean)?.weight||0);
    const release=f.sample(36).actors.map(a=>a.contacts?.find(Boolean)?.weight||0);
    const bottle=t=>f.sample(t).props.find(p=>p.id==='greenhouse-bottle').point;
    const notice=f.sample(60.1).props.map(x=>x.id);
    const reply=f.sample(69).props.map(x=>x.id);
    const archive=f.sample(46).props.map(x=>x.id);
    return {stages,lines,voice,hold,release,x0:bottle(.5)[0],x1:bottle(4.5)[0],archive,notice,reply,duration:s.duration};
  })()`,context);
  assert.deepEqual(Array.from(r.stages),['drama-greenhouse','drama-greenhouse','drama-perfume-archive','drama-private-hall']);
  assert.equal(r.duration,73.5);assert.equal(r.lines.length,8);
  assert.ok(r.x1-r.x0>.48&&r.hold.every(x=>x>.98)&&r.release.every(x=>x===0));
  assert.deepEqual(Array.from(r.archive),['family-archive-folder']);
  assert.deepEqual(Array.from(r.notice),['family-archive-folder']);
  assert.deepEqual(Array.from(r.reply),['drama-device']);
  for(let i=0;i<r.lines.length;i++)assert.deepEqual(Array.from(r.voice[i]),[r.lines[i].text,r.lines[i].speaker,true]);
});

test('Still Alive episode seven lets the audience see both ways Teera evades the question',()=>{
  const r=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[6]),f=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const stages=s.scenes.map(scene=>f.sample(scene.start+.15).setId);
    const lines=s.scenes.flatMap(scene=>scene.moments.filter(x=>x.subtitle).map(x=>x.subtitle));
    const voice=lines.map(line=>{const fr=f.sample(line.start+.2);return [fr.subtitle.text,fr.actors.find(x=>x.speaking)?.name,fr.camera.eye.every(Number.isFinite)];});
    const file=t=>f.sample(t).props.find(p=>p.id==='family-archive-folder');
    const stair=f.sample(72),z=stair.actors.map(a=>a.z);
    return {stages,lines,voice,duration:s.duration,folderShift:file(43).point[0]-file(47).point[0],
      before:file(62.77)?.name,after:file(67)?.name,last:stair.shot.number,z};
  })()`,context);
  assert.deepEqual(Array.from(r.stages),['drama-inheritance-office','drama-office-hall','drama-perfume-archive','drama-company-stairs']);
  assert.equal(r.duration,77.5);assert.equal(r.lines.length,8);assert.ok(r.folderShift>.59);
  assert.equal(r.before,'หนังสือเชิญ');assert.equal(r.after,undefined);assert.equal(r.last,4);
  assert.ok(r.z.every(z=>Math.abs(z-.904)<1e-9));
  assert.match(r.lines[1].text,/บริษัทไม่หยุด/);assert.match(r.lines[3].text,/ทีมเดียวกัน/);
  for(let i=0;i<r.lines.length;i++)assert.deepEqual(Array.from(r.voice[i]),[r.lines[i].text,r.lines[i].speaker,true]);
});

test('Still Alive episode eight frames the public excerpt and the private review differently',()=>{
  const r=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[7]),f=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const stages=s.scenes.map(scene=>f.sample(scene.start+.15).setId);
    const lines=s.scenes.flatMap(scene=>scene.moments.filter(x=>x.subtitle).map(x=>x.subtitle));
    const voice=lines.map(line=>{const fr=f.sample(line.start+.18);return {text:fr.subtitle.text,talker:fr.actors.find(x=>x.speaking)?.id,
      good:fr.camera.eye.every(Number.isFinite)&&fr.camera.target.every(Number.isFinite)};});
    const clip=f.sample(7.7),room=f.sample(13.2),privateReplay=f.sample(45.3);
    const final=f.sample(88.749);
    return {stages,lines,voice,duration:s.duration,firstPart:s.scenes[3].start,clip:clip.setId,
      room:room.setId,archiveSteps:privateReplay.props.map(x=>[x.id,x.flat]),last:final.shot.number};
  })()`,context);
  assert.deepEqual(Array.from(r.stages),['drama-bangkok-cafe','drama-flower-shop','drama-perfume-archive','drama-office','drama-family-house']);
  assert.equal(r.duration,93);assert.equal(r.firstPart,59);assert.equal(r.lines.length,10);assert.equal(r.last,5);
  assert.equal(r.clip,'drama-funeral');assert.equal(r.room,'drama-bangkok-cafe');
  assert.deepEqual(Array.from(r.archiveSteps,p=>Array.from(p)),[['drama-device',true]]);
  assert.deepEqual(Array.from(r.voice,q=>q.talker),['teera','ploen','flower-vendor','lada',undefined,'registrar','mala','teera','napha','lada']);
  for(let i=0;i<r.lines.length;i++){assert.equal(r.voice[i].text,r.lines[i].text);assert.ok(r.voice[i].good);}
});

test('Still Alive episode nine keeps the witness record separate and returns both portraits',()=>{
  const r=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[8]),f=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const stages=s.scenes.map(scene=>f.sample(scene.start+.15).setId);
    const lines=s.scenes.flatMap(scene=>scene.moments.filter(x=>x.subtitle).map(x=>x.subtitle));
    const voice=lines.map(line=>{const fr=f.sample(line.start+.18);return {text:fr.subtitle.text,id:fr.actors.find(x=>x.speaking)?.id,
      good:fr.camera.eye.every(Number.isFinite)&&fr.camera.target.every(Number.isFinite)};});
    const witness=f.sample(26.98),meeting=f.sample(8.0),apology=f.sample(44.2),final=f.sample(82.249);
    return {stages,lines,voice,duration:s.duration,
      docs:meeting.props.map(x=>x.id),witness:witness.props.length,photos:final.props.map(x=>x.name),last:final.shot.number,
      gap:Math.hypot(apology.actors[0].x-apology.actors[1].x,apology.actors[0].y-apology.actors[1].y)};
  })()`,context);
  assert.deepEqual(Array.from(r.stages),['drama-inheritance-office','drama-perfume-archive','drama-lift-hall','drama-office-parking','drama-greenhouse']);
  assert.equal(r.duration,84.25);assert.equal(r.lines.length,10);assert.equal(r.last,5);
  assert.deepEqual(Array.from(r.docs),['family-archive-folder','appointment-paper']);assert.equal(r.witness,2);
  assert.deepEqual(Array.from(r.photos),['รูปมาลา','รูปลดา']);assert.ok(r.gap>1.5);
  assert.deepEqual(Array.from(r.voice,q=>q.id),['registrar','mala','somjai','serm','teera','lada','mala','teera','napha','lada']);
  for(let i=0;i<r.lines.length;i++){assert.equal(r.voice[i].text,r.lines[i].text);assert.ok(r.voice[i].good);}
});

test('Still Alive episode ten puts responsibility on the people rather than reenacting the harm',()=>{
  const out=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[9]),f=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const lines=s.scenes.flatMap(scene=>scene.moments.filter(x=>x.subtitle).map(x=>x.subtitle));
    const shots=s.scenes.map(scene=>scene.start);
    const stages=shots.map(t=>f.sample(t+.1).setId);
    const talkers=lines.map(line=>f.sample(line.start+.19).actors.find(a=>a.speaking)?.id);
    const gift=f.sample(2.4).props.find(p=>p.id==='dressing-keepsake');
    const ring=f.sample(s.scenes[1].end-.05).props.find(p=>p.id==='drama-garden-ring');
    const hall=f.sample(s.duration-.001);
    return {stages,talkers,lines,gift:gift?.gift,ring:ring?.point[2],
      gap:Math.hypot(hall.actors[0].x-hall.actors[1].x,hall.actors[0].y-hall.actors[1].y)};
  })()`,context);
  assert.deepEqual(Array.from(out.stages),['drama-dressing-room','drama-rear-garden','drama-perfume-archive','drama-office-hall']);
  assert.deepEqual(Array.from(out.talkers),['mala','teera','teera','mala','mala','interviewer','mala','lada']);
  assert.ok(out.gift&&Math.abs(out.ring-.851)<1e-9&&out.gap>1.6);
  assert.match(out.lines[4].text,/เราสองคนทำร้ายพี่/);
  assert.doesNotMatch(out.lines[4].text,/ถ่วงน้ำ/);
});

test('Still Alive episode eleven uses two separate names and keeps responsibility in the dialogue',()=>{
  const r=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[10]),f=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const starts=s.scenes.map(scene=>scene.start);
    const stages=starts.map(t=>f.sample(t+.2).setId);
    const lines=s.scenes.flatMap(scene=>scene.moments.filter(x=>x.subtitle).map(x=>x.subtitle));
    const sample=lines.map(line=>{const fr=f.sample(line.start+.17);return [fr.subtitle.text,fr.actors.find(a=>a.speaking)?.id,fr.camera.eye.every(Number.isFinite)];});
    const props=f.sample(starts.at(-1)+5).props.map(x=>[x.name,x.point[2]]);
    const staff=f.sample(starts[3]+3).actors.filter(x=>x.id.startsWith('lounge-staff')).length;
    const handoff=f.sample(starts[1]+4).props[0].name;
    return {stages,lines,sample,props,staff,handoff,last:f.sample(s.duration-.001).shot.number};
  })()`,context);
  assert.deepEqual(Array.from(r.stages),['drama-inheritance-office','drama-office-hall','drama-family-house','drama-staff-lounge','drama-inheritance-office']);
  assert.equal(r.last,5);assert.equal(r.lines.length,10);assert.equal(r.staff,2);assert.equal(r.handoff,'หนังสือขอถอนตัว');
  assert.deepEqual(Array.from(r.props,q=>q[0]),['ป้ายชื่อลดา','ป้ายชื่อมาลา']);
  assert.ok(r.props.every(x=>x[1]<.95),'both name tags rest on the table');
  assert.match(r.lines[0].text,/คดีที่ริมน้ำจะดำเนินต่อ/);
  assert.doesNotMatch(r.lines[0].text,/อุบัติเหตุ/);
  assert.equal(r.lines[0].start,8.32);assert.equal(r.lines[0].end,18.22);
  assert.match(r.lines[3].text,/ไม่ได้ลบมัน/);
  assert.deepEqual(Array.from(r.sample,q=>q[1]),['registrar','board-chair','teera','lada','napha','mala','ploen','lada','board-secretary','mala']);
  for(let i=0;i<r.lines.length;i++){assert.equal(r.sample[i][0],r.lines[i].text);assert.ok(r.sample[i][2]);}
});

test('all 55 Still Alive scenes are illustrated and the finale keeps both family names',()=>{
  const r=vm.runInContext(`(()=>{
    const s=dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[11]),f=new CinematicStory(s,s.scenes,dramaFuneralFrame);
    const starts=s.scenes.map(scene=>scene.start);
    const stages=starts.map(t=>f.sample(t+.2).setId);
    const lines=s.scenes.flatMap(scene=>scene.moments.filter(x=>x.subtitle).map(x=>x.subtitle));
    const sample=lines.map(line=>{const fr=f.sample(line.start+.17);return [fr.subtitle.text,fr.actors.find(a=>a.speaking)?.id,fr.camera.eye.every(Number.isFinite)];});
    const seam=f.sample(starts[4]+4),staff=f.sample(starts[5]+3).actors.filter(a=>a.id.startsWith('final-staff')).length;
    const final=f.sample(s.duration-.001);
    return {stages,lines,sample,staff,gap:Math.min(...seam.actors.map(a=>a.y)),props:final.props.map(p=>p.id),shot:final.shot.number,
      count:DRAMA_PREVIEW_EPISODES.reduce((x,e)=>x+dramaFuneralEpisode(e).illustratedShots,0),duration:s.duration};
  })()`,context);
  assert.deepEqual(Array.from(r.stages),['drama-inheritance-office','drama-inheritance-office','drama-office-hall','drama-perfume-archive','drama-morning-bank','drama-staff-lounge','drama-temple-empty']);
  assert.equal(r.count,55);assert.equal(r.duration,124.25);assert.equal(r.shot,7);assert.equal(r.lines.length,14);
  assert.ok(r.gap>2&&r.staff===3);
  assert.deepEqual(Array.from(r.props),['drama-empty-ribbon']);
  assert.match(r.lines.at(-1).text,/พวกเรายังไม่ตาย/);
  assert.deepEqual(Array.from(r.sample,q=>q[1]),['board-chair','lada','teera','lada','mala','teera','napha','lada','lada','serm','lada','ploen','flower-vendor','lada']);
  for(let i=0;i<r.lines.length;i++){assert.equal(r.sample[i][0],r.lines[i].text);assert.ok(r.sample[i][2]);}
});
