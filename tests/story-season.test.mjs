import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-season'])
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
