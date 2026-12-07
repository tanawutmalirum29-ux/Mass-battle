import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const context=vm.createContext({atob});
for(const name of ['story-gait','story-props','story-film','story-season','story-voice'])
  vm.runInContext(readFileSync(new URL('../game/js/'+name+'.js',import.meta.url),'utf8'),context);
const {story,lines,parse,Track}=vm.runInContext('({story:STORY_FILM,lines:storyVoiceLines(STORY_FILM),parse:parseStoryVoicePack,Track:StoryVoiceTrack})',context);
function pack(){const {start,end,speaker,text}=lines[0];return {schema:1,engine:'makham',episodeId:story.id,lines:[{start,end,speaker,text,sampleRate:24000,pcm:'AAAAAA=='}]};}
test('voice packs match exact episode, cues and PCM, reject stale or duplicated lines',()=>{
  assert.ok(lines.length>10);
  assert.equal(parse(pack(),story).clips[0].samples.length,2);
  const bad=pack();bad.lines[0].text+='x';assert.throws(()=>parse(bad,story));
  const duplicate=pack();duplicate.lines.push(duplicate.lines[0]);assert.throws(()=>parse(duplicate,story));
  assert.throws(()=>parse({...pack(),episodeId:'wrong'},story));
  const malformed=pack();malformed.lines[0].pcm='!';assert.throws(()=>parse(malformed,story));
});
test('audio is routed into capture mix and stopped on pause or seek',()=>{
  const p=pack();p.lines[0].pcm=Buffer.alloc(24000*2).toString('base64');
  const track=new Track();track.pack=parse(p,story);
  let starts=0,stops=0,route=null;
  const gain={gain:{},connect:x=>{route=x;},disconnect(){}};
  const source={playbackRate:{},connect(){},disconnect(){},start(){starts++;},stop(){stops++;}};
  const ctx={state:'running',currentTime:0,createBuffer:(_,n)=>({getChannelData:()=>new Float32Array(n)}),createGain:()=>gain,createBufferSource:()=>source};
  const mix={};track.tick(story,lines[0].start,true,1,ctx,mix);
  assert.equal(starts,1);assert.equal(route,mix);
  track.tick(story,lines[0].start,true,1,ctx,mix);assert.equal(starts,1);
  track.tick(story,lines[0].start,false,1,ctx,mix);assert.equal(stops,1);
});

test('repeated voice seeks reuse PCM buffers while preserving cue offsets',()=>{
  const p=pack();p.lines[0].pcm=Buffer.alloc(24000*4).toString('base64');
  const track=new Track();track.pack=parse(p,story);let buffers=0;
  const offsets=[];
  const ctx={state:'running',currentTime:0,createBuffer:(_,n)=>{buffers++;return {getChannelData:()=>new Float32Array(n)};},
    createGain:()=>({gain:{},connect(){},disconnect(){}}),
    createBufferSource:()=>({playbackRate:{},connect(){},disconnect(){},start:(_,offset)=>offsets.push(offset),stop(){}})};
  track.tick(story,lines[0].start,true,1,ctx,{});track.stop();
  track.tick(story,lines[0].start+.5,true,1,ctx,{});
  assert.equal(buffers,1);assert.deepEqual(offsets,[0,.5]);
  track.clear();track.pack=parse(p,story);track.tick(story,lines[0].start,true,1,ctx,{});
  assert.equal(buffers,2,'new packs cannot reuse stale PCM');
});

test('moment-based scripts keep their own dialogue when rendered as a film',()=>{
  const checks=vm.runInContext('PLANNED_EPISODES.map(story=>storyVoiceLines({...story,storyboard:false}).length===storyVoiceLines(story).length)',context);
  assert.ok(checks.every(Boolean));
  const track=new Track();assert.match(track.status(story),/ยังไม่มีเสียงพากย์/);
  track.pack=parse(pack(),story);assert.match(track.status(story),/บางประโยคยังไม่มีเสียง/);
});

test('an asynchronous import cannot replace a soundtrack after playback or the episode changes',async()=>{
  const track=new Track(),original=parse(pack(),story);track.pack=original;
  let release;const file={size:100,text:()=>new Promise(resolve=>{release=resolve;})};
  let paused=true;
  const loading=track.load(file,story,()=>paused);
  paused=false;release(JSON.stringify(pack()));
  assert.equal(await loading,false);assert.equal(track.pack,original);
  paused=true;
  const accepted=await track.load({size:100,text:async()=>JSON.stringify(pack())},story,()=>paused);
  assert.equal(accepted,true);assert.notEqual(track.pack,original);
});

test('director script covers every real line and all twelve episodes; stable cast and explicit emotional beats',()=>{
  const result=vm.runInContext('[STORY_FILM,...PLANNED_EPISODES].map(s=>({script:storyVoiceScript(s),count:storyVoiceLines(s).length}))',context);
  assert.equal(result.length,12);
  for(const {script,count} of result){
    assert.equal(script.lines.length,count);
    assert.ok(script.lines.every(l=>l.actor&&l.delivery&&l.direction&&l.text&&l.end>l.start));
  }
  const lines=result[0].script.lines;
  assert.equal(lines.find(l=>l.start===23).delivery,'concern');
  assert.equal(lines.find(l=>l.start===322).delivery,'wonder');
  assert.ok(lines.filter(l=>l.actor==='มะลิ').every(l=>l.voice==='leda'));
});

test('speech spelling is separate from authored Thai subtitles and exact cue keys',()=>{
  const cues=vm.runInContext('storyVoiceScript(STORY_FILM).lines',context);
  const axle=cues.find(l=>l.start===36),name=cues.find(l=>l.start===40);
  assert.equal(axle.text,'ล้อจมถึงแกนล้อ ข้าเห็นเด็กอยู่บนเกวียน');
  assert.equal(axle.speechText,'ล้อจมถึงแกนล้อ ข้าเห็นเด็กอยู่บนเกวียน');
  assert.equal(name.text,'เปิดไว้ ศรัณย์ ไปรับสองคนนั้นมา');
  assert.equal(name.speechText,'เปิดไว้ สะรัน ไปรับสองคนนั้นมา');
  assert.equal(vm.runInContext("storySpeechText('ถึงเพลาแล้ว')",context),'ถึงเพลาแล้ว');
  const p=pack();p.lines=[{start:axle.start,end:axle.end,speaker:axle.speaker,text:axle.text,sampleRate:24000,pcm:'AAAAAA=='}];
  assert.equal(parse(p,story).clips[0].text,axle.text);
  assert.equal(axle.text,axle.speechText,'spoken wheel dialogue must equal subtitles');
  p.lines[0].text='ล้อจมถึงเพลา ข้าเห็นเด็กอยู่บนเกวียน';assert.throws(()=>parse(p,story),'obsolete audio cues must be regenerated');
  assert.ok(vm.runInContext('[STORY_FILM,...PLANNED_EPISODES].every(s=>storyVoiceLines(s).every(l=>typeof l.speechText==="string"&&l.speechText.length>0))',context));
});


test('premiere voice timing follows PCM, restores on mute and never changes authored keys',()=>{
  const track=new Track();
  const p=pack();p.lines[0].pcm=Buffer.alloc(24000*2).toString('base64');
  track.pack=parse(p,story);track.enabled=true;
  try{
    assert.equal(vm.runInContext('filmFrameAt(7.5).subtitle.speaker',context),lines[0].speaker);
    assert.equal(vm.runInContext('filmFrameAt(9).subtitle',context),null);
    assert.equal(vm.runInContext('storyVoiceLines(STORY_FILM)[0].end',context),lines[0].end);
    track.enabled=false;
    assert.equal(vm.runInContext('filmFrameAt(9).subtitle.speaker',context),lines[0].speaker);
    track.enabled=true;track.clear();
    assert.equal(vm.runInContext('filmFrameAt(9).subtitle.speaker',context),lines[0].speaker);
  }finally{track.clear();}
});

test('a short voiced market take holds one bowl insert after the lift and preserves the cue keys',()=>{
  const track=new Track();
  const p=pack();
  const line=lines.find(cue=>cue.speaker==='town-0');
  p.lines.push({start:line.start,end:line.end,speaker:line.speaker,text:line.text,sampleRate:24000,
    pcm:Buffer.alloc(103680*2).toString('base64')});
  const edits=()=>vm.runInContext('({start:FILM_THUMB_INSERT.start,end:FILM_THUMB_INSERT.end,keys:storyVoiceLines(STORY_FILM).slice(0,2).map(c=>c.end)})',context);
  const baseline=edits();
  try{
    track.pack=parse(p,story);track.enabled=true;
    const {start,end,keys}=edits();
    assert.ok(start>=17.48&&end-start>=2.399&&end<=20.75);
    const continued=vm.runInContext('filmFrameAt(19.30).camera.eye.join()===filmFrameAt(19.60).camera.eye.join()',context);
    assert.ok(continued,'do not jump between a close-up and general shot during the read');
    assert.deepEqual(Array.from(keys),Array.from(baseline.keys));
    track.enabled=false;
    assert.deepEqual(edits(),baseline);
  }finally{track.clear();}
});

test('the two drama twins share a base voice but not their delivery, and playback aliases keep their actor',()=>{
  vm.runInContext(readFileSync(new URL('../game/js/story-drama-preview.js',import.meta.url),'utf8'),context);
  const scripts=vm.runInContext('DRAMA_PREVIEW_EPISODES.map(storyVoiceScript)',context);
  assert.equal(scripts.length,12);
  const cues=scripts.flatMap(s=>s.lines);
  assert.equal(cues.length,112);
  const shorts=cues.filter(c=>/ธีร(?!วัฒน์)/u.test(c.text));
  assert.equal(shorts.length,5);
  for(const c of shorts)assert.equal(c.speechText,c.text.replace(/ธีร(?!วัฒน์)/gu,'ทีระ'));
  const full=cues.filter(c=>c.text.includes('ธีรวัฒน์'));
  assert.equal(full.length,1);
  for(const c of full)assert.equal(c.speechText,c.text.replace(/ธีรวัฒน์/gu,'ทีระวัด'));
  assert.equal(vm.runInContext("storySpeechText('ธีร',STORY_FILM.id)",context),'ธีร');
  // Match the current Studio SDK's allowlist and ordering rules, even when
  // a director preset is richer than the host's supported synthesis moods.
  const studioMoods=['neutral','warm','question','urgent','firm','concern','relief','sorrow','tender','wonder'];
  for(const script of scripts){
    let end=0;
    for(const cue of script.lines){
      assert.ok(studioMoods.includes(cue.delivery),cue.actor+' '+cue.delivery);
      assert.ok(cue.direction.length<=240&&cue.start>=end-.001&&cue.end>cue.start&&cue.end<=3600);
      end=cue.end;
    }
  }
  assert.ok(cues.every(c=>c.direction&&c.voice&&c.scene&&c.pace>=.8&&c.pace<=1.18&&c.mixGain>=.65&&c.mixGain<=1.15));
  const [pilot]=scripts;
  const lada=pilot.lines.find(c=>c.actor==='ลดา'),mala=pilot.lines.find(c=>c.actor==='มาลา');
  assert.equal(lada.voice,mala.voice);
  assert.notEqual(lada.direction,mala.direction);assert.notEqual(lada.mixGain,mala.mixGain);
  const denial=pilot.lines.find(c=>c.actor==='ธีรวัฒน์');
  assert.equal(denial.delivery,'firm');assert.match(denial.direction,/สุภาพ/);
  const whisper=pilot.lines.find(c=>c.text.includes('พี่ขึ้นมาจากน้ำ'));
  assert.equal(whisper.delivery,'wonder');assert.match(whisper.direction,/เสียงต่ำ/);
  const archive=cues.find(c=>c.name==='เสียงในคลิป (ธีรวัฒน์)');
  assert.equal(archive.actor,'ธีรวัฒน์');assert.equal(archive.channel,'archive');
  const clip=cues.find(c=>c.name==='เสียงมาลา (จากคลิป)');
  const present=cues.find(c=>c.name==='มาลา');
  assert.equal(clip.actor,present.actor);assert.equal(clip.voice,present.voice);
  assert.equal(clip.channel,'archive');assert.equal(present.channel,'room');
});


test('episode two gives the narrator every beat and keeps the cast on the quoted subtitles',()=>{
  vm.runInContext(readFileSync(new URL('../game/art/dyehouse-narration.js',import.meta.url),'utf8'),context);
  const {story,script,sample}=vm.runInContext('({story:PLANNED_EPISODES[0],script:storyVoiceScript(PLANNED_EPISODES[0]),sample:plannedEpisodeFrame})',context);
  const track=new Track(),bundled=track.trackFor(story);
  assert.equal(story.scenes.length,9);assert.equal(story.duration,496);
  const moments=story.scenes.flatMap(scene=>scene.moments),quotes=moments.filter(beat=>beat.subtitle);
  assert.equal(quotes.length,20);assert.equal(script.lines.length,moments.length+quotes.length);
  assert.deepEqual([...new Set(script.lines.map(cue=>cue.actor))],['ผู้บรรยาย']);
  assert.equal(new Set(script.lines.map(cue=>cue.voice)).size,1);
  assert.equal(bundled.clips.length,script.lines.length);
  for(const beat of moments){
    const reading=beat.readings[0],f=sample(reading.start+.1,story);
    assert.equal(f.narration.text,beat.description);assert.equal(f.subtitle,null);
    assert.ok(!f.actors.some(a=>a.speaking));
    if(!beat.subtitle)continue;
    const {speaker,text,start}=beat.subtitle,spoken=beat.readings[1],q=sample(start+.1,story);
    assert.ok(reading.end<start&&spoken.start===start&&spoken.end<=beat.end);
    assert.ok(spoken.text.startsWith(speaker)&&spoken.text.includes('“'+text+'”'));
    assert.equal(q.narration,undefined);assert.equal(q.subtitle.text,text);
    assert.equal(q.actors.find(a=>a.speaking)?.name,speaker);
  }
  const replacement={episodeId:story.id,clips:[]};
  track.pack=replacement;assert.equal(track.trackFor(story),replacement);
  track.clear();assert.equal(track.trackFor(story),bundled);
});
