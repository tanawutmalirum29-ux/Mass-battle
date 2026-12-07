import {readFile,stat,mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const root=fileURLToPath(new URL('../',import.meta.url));
const backend=process.env.BENCH_BACKEND||'webgl',profile=process.env.BENCH_PROFILE||'phone';
const size=profile==='tablet'?{width:1280,height:720}:{width:720,height:1280};
const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!p.startsWith(root)||!(await stat(p)).isFile())throw Error();res.setHeader('Content-Type',{'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css'}[extname(p)]||'application/octet-stream');res.end(await readFile(p));}catch{res.writeHead(404);res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
  browser=await chromium.launch({headless:true,args:['--enable-unsafe-swiftshader'],...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
  const context=await browser.newContext({viewport:size,hasTouch:true}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  if(backend==='canvas')await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args);};});
  await page.goto('http://127.0.0.1:'+server.address().port+'/game/index.html');await page.evaluate(()=>document.fonts.ready);
  const films=await page.evaluate(async({backend,size})=>{
    const preview=document.createElement('canvas');preview.style.cssText='position:fixed;inset:0;max-width:100vw;max-height:100vh;z-index:100';document.body.append(preview);
    try{return await massPerf.runFilmSuite({backend,...size,preview});}finally{preview.remove();}
  },{backend,size});
  const battles=[];
  for(const count of [200,2000,10000]){
    const mode=backend==='webgl'?'3d':'2d';
    await page.evaluate(({count,mode})=>{
      selectWorkspace('battle');running=false;started=false;intro=null;introEnabled=false;quality='high';low=false;
      plan=[[0,1,count/2,1200,1300,'block'],[1,0,count/2,2800,1300,'block']];resetWorld();fitArmy();setDisplayMode(mode);
      if(displayMode!==mode||(mode==='3d'&&!battle3D?.ready))throw Error('Battle renderer unavailable');
      if(sim.n!==count)throw Error('Expected '+count+' units, got '+sim.n);
      started=true;running=true;massPerf.enable(false);
    },{count,mode});
    await page.waitForTimeout(1000);await page.evaluate(()=>massPerf.enable(true));await page.waitForTimeout(5000);
    battles.push({count,mode,...await page.evaluate(()=>massPerf.liveReport())});
    await page.evaluate(()=>{running=false;massPerf.enable(false);});
  }
  const playback=[];
  // Live film playback includes the actual audio, captions, UI and frame-copy path.
  for(const id of ['gate-of-dawn','gate-of-dawn-2','still-alive-ep01']){
    await page.evaluate(({id,size})=>{
      selectWorkspace(id);canvas.width=size.width;canvas.height=size.height;quality='high';low=false;
      seekStoryFilm(Math.min(8,storyPlayer.story.duration*.15));massPerf.enable(false);
    },{id,size});
    await page.locator('#storyPlay').click();
    await page.waitForTimeout(800);
    await page.evaluate(()=>massPerf.enable(true));await page.waitForTimeout(4000);
    playback.push({id,...await page.evaluate(()=>massPerf.liveReport())});
    await page.evaluate(()=>{running=false;massPerf.enable(false);});
  }
  const comparison=backend==='canvas'?await page.evaluate(()=>{
    const output=document.createElement('canvas');output.width=360;output.height=640;const g=output.getContext('2d');
    const create=disableCull=>({world:null,drama:new Map(),canvas:document.createElement('canvas'),key:null,disableCull});
    const old=create(true),fast=create(false),report=[];
    const episodeTwo=filmLibrary.find(entry=>entry.story.id==='gate-of-dawn-2').create();
    const cases=[...[4,28.24,284.2,304,316.4].map(time=>({id:'gate-of-dawn',time,frame:filmFrameAt(time)})),...[8,150,430].map(time=>({id:'gate-of-dawn-2',time,frame:episodeTwo.sample(time)}))];
    for(const {id,time,frame} of cases){
      let a=performance.now();drawStorySoftware(g,frame,360,640,old);const baselineMs=performance.now()-a,reference=g.getImageData(0,0,360,640).data;
      a=performance.now();drawStorySoftware(g,frame,360,640,fast);const optimizedMs=performance.now()-a,pixels=g.getImageData(0,0,360,640).data;
      report.push({id,time,baselineMs,optimizedMs,pixelEqual:pixels.every((v,i)=>v===reference[i])});
    }
    return report;
  }):[];
  const output={schema:1,profile,backend,note:'Headless Chromium on CI hardware, not a physical iPad; CPU submission and callback intervals are distinct from GPU time.',films,battles,playback,comparison,errors};
  await mkdir(resolve(root,'test-results'),{recursive:true});await writeFile(resolve(root,'test-results/benchmark-'+profile+'-'+backend+'.json'),JSON.stringify(output,null,2));
  console.log(JSON.stringify({coverage:films.completedScenes,total:films.expectedScenes,summary:films.summary,worst:[...films.scenes].sort((a,b)=>b.summary.cpu.p95-a.summary.cpu.p95).slice(0,10).map(s=>({story:s.story,shot:s.shot,p95:s.summary.cpu.p95,phases:s.summary.phases})),battles:battles.map(b=>({count:b.count,mode:b.mode,summary:b.summary})),playback:playback.map(p=>({id:p.id,summary:p.summary})),comparison,errors},null,2));
  assert.equal(films.expectedScenes,140);assert.equal(films.completedScenes,films.expectedScenes);assert.equal(films.errors.length,0);assert.deepEqual(errors,[]);
  assert.ok(battles.every(b=>b.summary.samples>0&&b.summary.callbackFps>0&&(backend==='webgl'?b.summary.counts.battleWebGL>0: b.summary.counts.battleCanvas>0)));
  assert.ok(playback.every(p=>p.summary.samples>0&&p.summary.phases.audio&&p.summary.phases.ui),'Live playback must exercise audio and UI');
  assert.ok(comparison.every(c=>c.pixelEqual),'Static culling must not change the rendered image');
  await context.close();
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}
