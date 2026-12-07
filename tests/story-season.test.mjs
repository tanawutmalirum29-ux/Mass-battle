import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-season','story-drama-preview','story-drama-funeral','story-drama-stage','story-stage'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context);
const {STORY_FILM,CinematicStory,PLANNED_EPISODES,plannedEpisodeFrame,planEpisode,FILM_SHOTS}=
  vm.runInContext('({STORY_FILM,CinematicStory,PLANNED_EPISODES,plannedEpisodeFrame,planEpisode,FILM_SHOTS})',context);

test('every episode has an unbroken screenplay of at least five minutes; only the premiere is illustrated',()=>{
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
        assert.equal(frame.board.location,scene.location);
        assert.equal(frame.board.description,beat.description);
        assert.ok(beat.description.length>16);
        assert.ok(!descriptions.has(beat.description),'no repeated filler card');descriptions.add(beat.description);
        assert.equal(frame.actors.length,0);assert.equal(frame.camera,undefined);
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
    assert.ok(dialogues>0,'each planning reel has exchanges as well as staging');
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
  assert.equal(cuts,55);assert.equal(lines,111);
});

test('the first Still Alive shot has a separate Thai pavilion and timed cast, leaving later cards and voice cues intact',()=>{
  const x=vm.runInContext(`(()=>{
    const source=DRAMA_PREVIEW_EPISODES[0], story=dramaFuneralEpisode(source);
    const film=new CinematicStory(story,story.scenes,dramaFuneralFrame);
    const mesh=new StoryMesh();buildDramaFuneralSet(mesh);
    return {source,story,film,mesh,second:dramaFuneralEpisode(DRAMA_PREVIEW_EPISODES[1])};
  })()`,context);
  const {source,story,film,mesh,second}=x;
  assert.equal(story.illustratedShots,1);
  assert.equal(second.illustratedShots,undefined);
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
  assert.ok(film.sample(story.scenes[1].start).board);
  assert.equal(film.sample(story.scenes[1].start).setId,undefined);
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
  assert.match(admissions.find(c=>c.text.includes('ถ่วงน้ำ')).text,/เราร่วมกัน.*ถ่วงน้ำ.*งานศพของฉัน/);
  assert.ok(admissions.some(c=>c.speaker==='ลุงเสริม'&&c.text.includes('ชีพจร')));
  assert.ok(admissions.some(c=>c.speaker==='ผู้จัดการมรดก'&&c.text.includes('ลูกสาวคนโต')));
  assert.ok(admissions.some(c=>c.speaker==='ธีรวัฒน์'&&c.text.includes('ร่วมตัดสินใจตั้งแต่ก่อนจัดงานศพ')));
  assert.ok(!admissions.some(c=>/ไฟไหม้|กลิ่นไฟ|ลบเทป/.test(c.text)));
});
