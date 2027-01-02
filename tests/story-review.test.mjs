import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

function review(){
  const context=vm.createContext({atob,document:{createElement:()=>({}),addEventListener(){}},window:{addEventListener(){}}});
  for(const name of ['story-gait','story-props','story-film','story-player','story-reference'])
    vm.runInContext(readFileSync(new URL('../game/js/'+name+'.js',import.meta.url),'utf8'),context);
  vm.runInContext('const storyVideo={local:null,active:false};let recordingPrepared=false,running=false;seekStoryFilm=time=>{storyPlayer.film.seek(time);running=false;};',context);
  return {context,run:code=>vm.runInContext(code,context)};
}

test('frame review pauses playback, aligns to 30 fps and round-trips without time drift',()=>{
  const {run}=review();
  run('storyPlayer.film.seek(8);running=true;stepStoryFrame(1)');
  assert.equal(run('running'),false);
  assert.equal(run('storyPlayer.film.time'),241/30);
  run('stepStoryFrame(-1)');assert.equal(run('storyPlayer.film.time'),8);
  run('for(let i=0;i<120;i++)stepStoryFrame(1)');assert.equal(run('storyPlayer.film.time'),12);
  run('for(let i=0;i<120;i++)stepStoryFrame(-1)');assert.equal(run('storyPlayer.film.time'),8);
  run('storyPlayer.film.seek(8.017);stepStoryFrame(-1)');assert.equal(run('storyPlayer.film.time'),8);
});

test('frame review respects current shot and recording locks',()=>{
  const {run}=review();
  run('storyPlayer.film.seek(8);storyPlayer.referenceMode=true');
  const bounds=Array.from(run('storyJumpBounds()'));
  run('storyPlayer.film.seek(storyJumpBounds()[0]);stepStoryFrame(-1)');
  assert.equal(run('storyPlayer.film.time'),bounds[0]);
  run('storyPlayer.film.seek(storyJumpBounds()[1]);stepStoryFrame(1)');
  assert.equal(run('storyPlayer.film.time'),bounds[1]);
  run('storyPlayer.film.seek(8)');
  for(const lock of ['recordingPrepared','storyVideo.active','storyVideo.local']){
    run(lock+'=true;stepStoryFrame(1)');assert.equal(run('storyPlayer.film.time'),8);
    run(lock+'=false');
  }
  run('storyPlayer.referenceMode=false;storyPlayer.film.seek(0);stepStoryFrame(-1)');
  assert.equal(run('storyPlayer.film.time'),0);
  run('storyPlayer.film.seek(STORY_FILM.duration);stepStoryFrame(1)');
  assert.equal(run('storyPlayer.film.time'),run('STORY_FILM.duration'));
});

function audioReview(){
  const harness=review();
  for(const name of ['story-season','story-villagers','story-actors'])
    vm.runInContext(readFileSync(new URL('../game/js/'+name+'.js',import.meta.url),'utf8'),harness.context);
  harness.run(`
    let started=true,speed=1;running=true;
    const tones=[],steps=[];
    const battleAudio={context:{state:'running'},mix:{},update(){},footstep(...args){steps.push(args);}};
    const storyVoice={tick(){}};
    storyTone=(...args)=>tones.push(args);
    storyPlayer.score=false;storyPlayer.film={time:0,finished:false};
    storyPlayer.frame={time:0,actors:[],setId:'gate-season-workshop',camera:{eye:[0,0,3],target:[0,2,1]}};
  `);
  return harness;
}

test('Gate sound effects follow authored absolute contacts once and retain the premiere cues',()=>{
  const {run}=audioReview();
  for(const type of ['answer','bell']){
    run(`storyPlayer.story=PLANNED_EPISODES.find(story=>story.soundCues.some(cue=>cue.type==='${type}'))`);
    assert.ok(run('!!storyPlayer.story'),'the real season must contain this cue');
    const contacts=Array.from(run(`storyPlayer.story.soundCues.filter(cue=>cue.type==='${type}').map(cue=>cue.at)`));
    for(const time of contacts){
      run(`tones.length=0;storyPlayer.lastAudioTime=${time}-.01;storyPlayer.film.time=${time}-.001;updateStoryAudio()`);
      assert.equal(run('tones.length'),0,'a contact must not sound early');
      run(`storyPlayer.film.time=${time};updateStoryAudio()`);
      assert.deepEqual(Array.from(run('tones.map(tone=>tone[0])')),type==='answer'?[296,424,253]:[523.25,783.99]);
      const count=run('tones.length');
      run('updateStoryAudio()');assert.equal(run('tones.length'),count,'a repeated paint must not replay a sound');
    }
  }
  run("storyPlayer.story={id:'episode-without-cues'};tones.length=0;storyPlayer.lastAudioTime=35.99;storyPlayer.film.time=36;updateStoryAudio()");
  assert.equal(run('tones.length'),0,'episodes without cues must not inherit the premiere bell');
  run('storyPlayer.story=STORY_FILM;storyPlayer.lastAudioTime=35.99;updateStoryAudio()');
  assert.deepEqual(Array.from(run('tones.map(tone=>tone[0])')),[523.25,783.99]);
  run('tones.length=0;running=false;storyPlayer.lastAudioTime=35.99;updateStoryAudio()');
  assert.equal(run('tones.length'),0,'paused timeline review is silent');
});

test('Gate footsteps use the rendered sole contacts when actors have no explicit foot track',()=>{
  const {run}=audioReview();
  run(`
    const episode=PLANNED_EPISODES[0];let landing=null;
    for(let step=1;step<90&&!landing;step++){
      const before=(step-1)/30,after=step/30;
      const first=plannedEpisodeFrame(before,episode),second=plannedEpisodeFrame(after,episode);
      const a=first.actors.find(actor=>actor.id==='child'),b=second.actors.find(actor=>actor.id==='child');
      if(!a.moving||!b.moving||a.footwork||b.footwork)continue;
      const old=storyActorPose(a,before).feet,feet=storyActorPose(b,after).feet;
      const contacts=feet.filter((foot,side)=>old[side][2]>.115&&foot[2]<=.115).length;
      if(contacts)landing={first:{...first,actors:[a]},second:{...second,actors:[b]},before,after,contacts};
    }
  `);
  assert.ok(run('!!landing'),'the rendered Gate walk must contain a real foot landing');
  run('storyPlayer.story=episode;storyPlayer.frame=landing.first;storyPlayer.film.time=landing.before;storyPlayer.lastAudioTime=landing.before;updateStoryAudio()');
  assert.equal(run('steps.length'),0,'entering a shot seeds contacts without inventing a footstep');
  run('storyPlayer.frame=landing.second;storyPlayer.film.time=landing.after;updateStoryAudio()');
  assert.equal(run('steps.length'),run('landing.contacts'));
  assert.ok(run('steps.every(([level,pan])=>level>0&&level<=.032&&Math.abs(pan)<=.7)'));
  run('updateStoryAudio()');assert.equal(run('steps.length'),run('landing.contacts'));
  run(`
    steps.length=0;storyPlayer.footContacts.clear();
    for(const [frame,time] of [[landing.first,landing.before],[landing.second,landing.after]]){
      storyPlayer.frame={...frame,actors:frame.actors.map(actor=>({...actor,footwork:{feet:[[0,-.1,.1],[0,.1,.1]]}}))};
      storyPlayer.film.time=time;updateStoryAudio();
    }
  `);
  assert.equal(run('steps.length'),0,'an authored planted foot track takes priority over the fallback pose');
});

test('authored knocks use the audio clock through late paints without duplicates',()=>{
 const {run}=audioReview();
 run(`
   battleAudio.context.currentTime=10;
   storyPlayer.story=STORY_FILM;storyPlayer.film=new CinematicStory();
   storyPlayer.film.seek(318);storyPlayer.frame=storyPlayer.film.sample();storyPlayer.lastAudioTime=318;
   let stopped=0;
   storyTone=(frequency,seconds,level,delay=0,wave,pan,nodes)=>{
     tones.push({frequency,at:battleAudio.context.currentTime+delay});
     const node={stop(){stopped++;}};nodes?.add(node);storyPlayer.scoreNodes.add(node);
   };
   updateStoryAudio();
 `);
 const peaks=()=>Array.from(run('tones.filter(t=>t.frequency===296).map(t=>t.at)'));
 const round=xs=>xs.map(x=>Math.round(x*1000)/1000);
 assert.deepEqual(round(peaks()),[11.1,11.65]);
 // Both first knocks already have independent starts even if the next
 // rendering callback crosses them together. The final knock uses the
 // same origin rather than shifting with the late frame.
 run('battleAudio.context.currentTime=11.85;storyPlayer.film.seek(319.85);storyPlayer.frame=storyPlayer.film.sample();updateStoryAudio();updateStoryAudio()');
 assert.deepEqual(round(peaks()),[11.1,11.65,13.6]);
 run('running=false;updateStoryAudio()');
 assert.equal(run('storyPlayer.knockSchedule'),null);
 assert.equal(run('stopped'),9,'stop includes future scheduled sounds');
 run('tones.length=0;running=true;storyPlayer.film.seek(319.85);storyPlayer.lastAudioTime=319.85;battleAudio.context.currentTime=20;updateStoryAudio()');
 assert.deepEqual(round(peaks()),[21.75],'resume never repeats previous knocks');
});

test('knock scheduling respects recording cuts and playback speed',()=>{
 const {run}=audioReview();
 run(`
   battleAudio.context.currentTime=10;
   storyPlayer.story=STORY_FILM;storyPlayer.film=new CinematicStory();
   storyPlayer.film.seek(317.9);storyPlayer.frame=storyPlayer.film.sample();storyPlayer.lastAudioTime=317.9;
   storyVideo.active=true;const storyVideoIndices=()=>[33,35];
   storyTone=(f,s,l,delay=0)=>tones.push({f,at:battleAudio.context.currentTime+delay});
   updateStoryAudio();
 `);
 assert.equal(run('tones.length'),0,'selected shot 34 may not schedule a knock from excluded shot 35');
 run('storyVideo.active=false;stopStoryScore();storyPlayer.film.seek(318);storyPlayer.frame=storyPlayer.film.sample();storyPlayer.lastAudioTime=318;speed=2;updateStoryAudio()');
 const peaks=()=>Array.from(run('tones.filter(t=>t.f===296).map(t=>Math.round(t.at*1000)/1000)'));
 assert.deepEqual(peaks(),[10.55,10.825,11.8]);
 run('stopStoryScore();tones.length=0;speed=.5;storyPlayer.film.seek(318);storyPlayer.lastAudioTime=318;updateStoryAudio();battleAudio.context.currentTime=12;storyPlayer.film.seek(319);storyPlayer.frame=storyPlayer.film.sample();updateStoryAudio();battleAudio.context.currentTime=15;storyPlayer.film.seek(320.5);storyPlayer.frame=storyPlayer.film.sample();updateStoryAudio();battleAudio.context.currentTime=16;storyPlayer.film.seek(321);storyPlayer.frame=storyPlayer.film.sample();updateStoryAudio()');
 assert.deepEqual(peaks(),[12.2,13.3,17.2]);
});
