// Render the application's real Canvas fallback without a browser or network.
// This is visual evidence for the software renderer, not a WebGL/browser test.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(import.meta.url);
let canvasPackage;
try{canvasPackage=require('@napi-rs/canvas');}
catch(error){
  if(!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES)throw error;
  canvasPackage=require(join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'@napi-rs/canvas'));
}
const {createCanvas,GlobalFonts}=canvasPackage;
const style=await readFile(join(root,'game/style.css'),'utf8');
const font=style.match(/base64,([A-Za-z0-9+/=]+)/);
if(font)GlobalFonts.register(Buffer.from(font[1],'base64'),'Story Thai');
const context=vm.createContext({console,performance,running:false,
  document:{createElement(tag){if(tag!=='canvas')throw Error('Unsupported element '+tag);return createCanvas(1,1);}}});
for(const name of ['story-gait','story-props','story-film','story-season','story-drama-preview','story-drama-funeral','story-drama-stage','story-heads','story-villagers','story-actors','story-stage','story-season-stage']){
  const file=join(root,'game/js/'+name+'.js');
  try{vm.runInContext(await readFile(file,'utf8'),context,{filename:file});}
  catch(error){if(name==='story-season-stage'&&error.code==='ENOENT')continue;throw error;}
}
const api=vm.runInContext('({drawStorySoftware,filmFrameAt,FILM_SHOTS,STORY_FILM,PLANNED_EPISODES,plannedEpisodeFrame,DRAMA_PREVIEW_EPISODES,dramaFuneralEpisode,dramaFuneralFrame})',context);
const args=process.argv.slice(2),out=resolve(root,args.find(a=>a.startsWith('--out='))?.slice(6)||'test-results/frame-review');
const filter=args.find(a=>a.startsWith('--film='))?.slice(7);
const exact=args.includes('--exact');
const quick=args.includes('--quick');
const phase=Number(args.find(a=>a.startsWith('--phase='))?.slice(8)??.52);
const shotFilter=args.find(a=>a.startsWith('--shot='))?.slice(7).split(',').map(Number);
const portrait=args.includes('--portrait');
if(!Number.isFinite(phase)||phase<0||phase>1)throw Error('Review phase must be between 0 and 1.');
if(shotFilter?.some(n=>!Number.isInteger(n)||n<1))throw Error('Shot numbers must be positive integers.');
const entries=[{story:api.STORY_FILM,shots:api.FILM_SHOTS,sample:t=>api.filmFrameAt(t)},
  ...api.PLANNED_EPISODES.map(story=>({story,shots:story.scenes,sample:t=>api.plannedEpisodeFrame(t,story)})),
  ...api.DRAMA_PREVIEW_EPISODES.map(api.dramaFuneralEpisode).map(story=>({story,shots:story.scenes,sample:t=>api.dramaFuneralFrame(t,story)}))];
await mkdir(out,{recursive:true});
const report=[];
for(const entry of entries){
  if(filter&&(exact?entry.story.id!==filter:!entry.story.id.includes(filter)))continue;
  if(quick&&!['gate-of-dawn','still-alive-ep01'].includes(entry.story.id))continue;
  const shots=entry.shots.filter((_,i)=>(!quick||[0,2,7,9,20,30,33].includes(i))&&(!shotFilter||shotFilter.includes(i+1)));
  if(!shots.length)continue;
  const columns=Math.min(3,shots.length),tileW=portrait?270:480,tileH=portrait?480:270,labelH=32;
  const sheet=createCanvas(columns*tileW,Math.ceil(shots.length/columns)*(tileH+labelH)),g=sheet.getContext('2d');
  g.fillStyle='#101922';g.fillRect(0,0,sheet.width,sheet.height);
  let at=0;
  for(const shot of shots){
    const time=Math.min(shot.end-.001,shot.start+(shot.end-shot.start)*phase),frame=entry.sample(time);
    const c=createCanvas(tileW,tileH),p=c.getContext('2d');
    let rendered=false;
    if(frame.camera)rendered=api.drawStorySoftware(p,frame,tileW,tileH);
    if(!rendered){p.fillStyle='#1c2330';p.fillRect(0,0,tileW,tileH);p.fillStyle='#fff';p.font='18px "Story Thai"';p.fillText(frame.board?'Storyboard only':'No frame',20,40);}
    const x=at%columns*tileW,y=Math.floor(at/columns)*(tileH+labelH);
    g.drawImage(c,x,y);g.fillStyle='#dce8ed';g.font='16px "Story Thai"';
    const number=entry.shots.indexOf(shot)+1;
    g.fillText(number+' · '+(shot.label||shot.title)+' · '+time.toFixed(2)+'s',x+10,y+tileH+22,tileW-20);
    report.push({film:entry.story.id,shot:number,time,rendered,set:frame.setId||'city',actors:frame.actors?.length||0,width:tileW,height:tileH});
    at++;
  }
  await writeFile(join(out,entry.story.id+'.png'),sheet.toBuffer('image/png'));
  console.log(entry.story.id+': '+shots.length+' frames');
}
await writeFile(join(out,'frames.json'),JSON.stringify(report,null,2)+'\n');
console.log('Rendered '+report.filter(x=>x.rendered).length+'/'+report.length+' sampled frames to '+out);
