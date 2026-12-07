// Sample every timeline frame at a declared review rate. This validates frame
// data and continuous motion; it does not claim human inspection of all pixels.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const args=process.argv.slice(2),fps=Number(args.find(a=>a.startsWith('--fps='))?.slice(6)||60);
if(!Number.isInteger(fps)||fps<1||fps>120)throw Error('Review fps must be an integer from 1 to 120.');
const out=resolve(root,args.find(a=>a.startsWith('--out='))?.slice(6)||'test-results/film-audit.json');
const filter=args.find(a=>a.startsWith('--film='))?.slice(7);
const context=vm.createContext({});
for(const name of ['story-gait','story-props','story-film','story-season','story-drama-preview','story-drama-funeral','story-drama-stage']){
  vm.runInContext(await readFile(join(root,'game/js/'+name+'.js'),'utf8'),context,{filename:name+'.js'});
}
const api=vm.runInContext('({filmFrameAt,FILM_SHOTS,STORY_FILM,PLANNED_EPISODES,plannedEpisodeFrame,DRAMA_PREVIEW_EPISODES,dramaFuneralEpisode,dramaFuneralFrame})',context);
const entries=[{story:api.STORY_FILM,shots:api.FILM_SHOTS,sample:t=>api.filmFrameAt(t)},
  ...api.PLANNED_EPISODES.map(story=>({story,shots:story.scenes,sample:t=>api.plannedEpisodeFrame(t,story)})),
  ...api.DRAMA_PREVIEW_EPISODES.map(api.dramaFuneralEpisode).map(story=>({story,shots:story.scenes,sample:t=>api.dramaFuneralFrame(t,story)}))];
const results=[],issues=[],seen=new Map();
function record(kind,film,frame,detail,actor=''){
  const key=[kind,film,frame.shotIndex,actor].join('/');
  const previous=seen.get(key);
  if(previous){previous.samples++;previous.last=frame.time;return;}
  const item={kind,film,shot:frame.shotIndex+1,actor,time:frame.time,last:frame.time,samples:1,detail};
  seen.set(key,item);issues.push(item);
}
for(const entry of entries){
  if(filter&&!entry.story.id.includes(filter))continue;
  let previous=null,samples=0,actorSamples=0,peakStep=0,dialogueSamples=0;
  const actorsSeen=new Set(),sets=new Set();
  const steps=Math.ceil(entry.story.duration*fps);
  for(let index=0;index<=steps;index++){
    const time=Math.min(index/fps,entry.story.duration),frame=entry.sample(time),id=entry.story.id;
    samples++;sets.add(frame.setId||'city');
    if(frame.board||!frame.camera)record('unillustrated-frame',id,frame,'A playable episode has no rendered scene.');
    if(frame.camera){
      const {eye,target,fov}=frame.camera;
      if(!eye?.every(Number.isFinite)||!target?.every(Number.isFinite)||!Number.isFinite(fov)||fov<15||fov>105||Math.hypot(...eye.map((v,i)=>v-target[i]))<.1)
        record('invalid-camera',id,frame,JSON.stringify(frame.camera));
    }
    const ids=new Set();
    for(const actor of frame.actors||[]){
      actorSamples++;actorsSeen.add(actor.id);
      if(ids.has(actor.id))record('duplicate-actor',id,frame,'Duplicate identity in one frame.',actor.id);ids.add(actor.id);
      if(![actor.x,actor.y,actor.z??0,actor.heading,actor.scale??1].every(Number.isFinite)||actor.scale<=0)
        record('invalid-transform',id,frame,'Non-finite transform or non-positive scale.',actor.id);
      for(const contact of Object.values(actor.contacts||{})){
        if(contact?.point&&!contact.point.every(Number.isFinite))record('invalid-contact',id,frame,'Non-finite hand target.',actor.id);
      }
      const old=previous?.actors.get(actor.id);
      if(old&&actor.visible!==false&&old.visible!==false&&previous.set===frame.setId&&previous.scene===frame.sceneIndex){
        const dt=time-previous.time;
        const distance=Math.hypot(actor.x-old.x,actor.y-old.y,(actor.z||0)-(old.z||0));
        peakStep=Math.max(peakStep,distance);
        if(dt>0&&distance>.25&&distance/dt>15)record('position-jump',id,frame,{metres:distance,speed:distance/dt,from:[old.x,old.y,old.z],to:[actor.x,actor.y,actor.z]},actor.id);
        const turn=Math.abs(Math.atan2(Math.sin(actor.heading-old.heading),Math.cos(actor.heading-old.heading)));
        if(dt>0&&turn>.35&&turn/dt>18)record('instant-turn',id,frame,{radians:turn},actor.id);
      }
    }
    if(frame.subtitle){
      dialogueSamples++;
      if(!frame.subtitle.text||!(frame.subtitle.end>frame.subtitle.start))record('invalid-dialogue',id,frame,'Empty line or invalid duration.');
    }
    previous={time,set:frame.setId,scene:frame.sceneIndex,actors:new Map((frame.actors||[]).map(actor=>[actor.id,actor]))};
  }
  const summary={film:entry.story.id,title:entry.story.title,duration:entry.story.duration,shots:entry.shots.length,samples,actorSamples,dialogueSamples,cast:actorsSeen.size,sets:[...sets],largestFrameStep:peakStep};
  results.push(summary);
  console.log(entry.story.id+': '+samples.toLocaleString()+' frames, '+actorSamples.toLocaleString()+' actor transforms');
}
const report={scope:'Timeline data at every sampled frame; Canvas contact sheets and browser validation are separate.',fps,
  episodes:results.length,shots:results.reduce((sum,x)=>sum+x.shots,0),frames:results.reduce((sum,x)=>sum+x.samples,0),
  actorTransforms:results.reduce((sum,x)=>sum+x.actorSamples,0),results,issues};
await mkdir(dirname(out),{recursive:true});await writeFile(out,JSON.stringify(report,null,2)+'\n');
console.log(report.frames.toLocaleString()+' frames at '+fps+' fps; '+issues.length+' grouped issues. '+out);
if(issues.length)process.exitCode=1;
