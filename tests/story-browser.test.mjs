import test, {before,after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const root=fileURLToPath(new URL('../',import.meta.url)),require=createRequire(import.meta.url);
let playwright;
try{playwright=require('playwright');}catch(error){if(!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES)throw error;playwright=require(join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'playwright'));}
let server,browser,base;
before(async()=>{
  server=createServer(async(req,res)=>{
    try{
      const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
      const filename=resolve(root,'.'+path+(path.endsWith('/')?'index.html':''));
      if(!filename.startsWith(root)||!(await stat(filename)).isFile())throw Error();
      res.writeHead(200,{'Content-Type':{'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript'}[extname(filename)]||'text/plain'});res.end(await readFile(filename));
    }catch{res.writeHead(404);res.end('Not found');}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;
  browser=await playwright.chromium.launch({headless:true,args:['--enable-unsafe-swiftshader'],...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})});
});
after(async()=>{await browser?.close();await new Promise(resolve=>server?.close(resolve));});
async function open(t,{viewport={width:1280,height:800},sdk=false,noGL=false}={}) {
  const context=await browser.newContext({viewport});t.after(()=>context.close());
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));t.after(()=>assert.deepEqual(errors,[],'No uncaught film runtime errors'));
  if(sdk)await page.addInitScript(()=>{window.SimVerse={version:9,register(config){window.filmRegistration=config;window.filmRegistrations=(window.filmRegistrations||0)+1;}};});
  if(noGL)await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args);};});
  await page.goto(base+'/game/');await page.waitForFunction(()=>typeof storyPlayer!=='undefined'&&storyPlayer.frame&&filmMode);
  await page.evaluate(()=>document.fonts.ready);
  return page;
}
test('film is the public entry, has Thai titles and no army presets, with reachable mobile controls',{timeout:45000},async t=>{
  for(const [width,height]of [[1280,800],[320,640],[768,1024],[844,390]]) {
    const page=await open(t,{viewport:{width,height}});
    assert.equal(await page.title(),'เนื้อเรื่อง · ประตูแห่งรุ่งอรุณ');
    assert.deepEqual(await page.evaluate(()=>[canvas.width,canvas.height,storyPlayer.film.time,running]),[1920,1080,0,false]);
    assert.equal(await page.locator('#panel').isVisible(),false);
    assert.equal(await page.locator('#presets button').count(),0);
    await page.locator('#storyPanelToggle').click();
    for(let tab=0;tab<4;tab++){
      await page.locator('#storyTab'+tab).click();
      const metrics=await page.evaluate(()=>({scroll:document.body.scrollWidth,width:innerWidth,stage:$('stage').clientHeight,bottom:$('storyControls').getBoundingClientRect().bottom}));
      assert.ok(metrics.scroll<=width+1,'Film UI must not overflow horizontally');
      assert.ok(metrics.stage>50,'The film remains visible while editing');
      assert.ok(metrics.bottom<=height+1,'Transport remains reachable');
    }
    await page.close();
  }
});
test('playing, pausing, seeking and restarting keep frame and subtitle deterministic',{timeout:30000},async t=>{
  const page=await open(t);
  await page.locator('#storyPlay').click();await page.waitForFunction(()=>storyPlayer.film.time>.2);
  await page.locator('#storyPlay').click();
  const paused=await page.evaluate(()=>storyPlayer.film.time);await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>storyPlayer.film.time),paused);
  const state=await page.evaluate(()=>{
    const original=canvas,stream=battleAudio.capture.stream.id;
    seekStoryFilm(70);running=true;
    updateStoryLoop(performance.now(),.12,.4);running=false;
    const slowFrameAdvance=storyPlayer.film.time-70;
    seekStoryFilm(141);
    const snapshot=()=>JSON.stringify({frame:storyPlayer.frame,subtitle:storyPlayer.frame.subtitle});
    const before=snapshot();seekStoryFilm(27);seekStoryFilm(141);
    const same=before===snapshot();const dialogue=storyPlayer.frame.subtitle;
    resetStoryFilm();
    return {same,dialogue,slowFrameAdvance,clock:storyPlayer.film.time,running,sameCanvas:canvas===original,sameStream:battleAudio.capture.stream.id===stream};
  });
  assert.equal(state.same,true);assert.equal(state.dialogue.speaker,'commander');assert.match(state.dialogue.text,/บัง/);
  assert.ok(Math.abs(state.slowFrameAdvance-.4)<1e-8,'Slow drawing must not stretch the five-minute screenplay');
  assert.equal(state.clock,0);assert.equal(state.running,false);assert.equal(state.sameCanvas,true);assert.equal(state.sameStream,true);
});
test('dialogue is drawn on the capture canvas, wraps in all export ratios and ends cleanly',{timeout:45000},async t=>{
  const page=await open(t);
  const reports=await page.evaluate(()=>{
    const reports=[];const original=ctx.fillText;
    try{
      for(const resolution of ['1920x1080','1080x1920','1080x1080','1080x1350']){
        setResolution(resolution);seekStoryFilm(39.5);const texts=[];
        ctx.fillText=function(text,x,y,maxWidth){texts.push({text:String(text),x,y,width:this.measureText(String(text)).width,maxWidth});return original.call(this,text,x,y,maxWidth);};
        renderStoryFilm();ctx.fillText=original;
        reports.push({resolution,texts,width:canvas.width,height:canvas.height});
      }
      seekStoryFilm(300);const finished=storyPlayer.film.sample();
      return {reports,finished:finished.finished,goals:finished.goalState,playing:running};
    }finally{ctx.fillText=original;}
  });
  for(const report of reports.reports){
    assert.ok(report.texts.some(item=>item.text==='ราชาอัคริน'));
    assert.ok(report.texts.some(item=>item.text.includes('เปิดไว้')||item.text.includes('คนสุดท้าย')));
    for(const item of report.texts){assert.ok(item.x>=0&&item.x<=report.width);assert.ok(item.y>=0&&item.y<report.height);assert.ok(!item.maxWidth||item.maxWidth<=report.width);}
  }
  assert.equal(reports.finished,true);assert.equal(reports.goals.complete,true);assert.equal(reports.playing,false);
});
test('authored performance cues persist across restart and reload without changing blocking',{timeout:30000},async t=>{
  const page=await open(t);
  const result=await page.evaluate(()=>{
    seekStoryFilm(32);const position=storyPlayer.film.sample().actors.find(a=>a.id==='queen');
    $('storyActor').value='queen';$('storyAction').value='wave';$('storyActionDuration').value='3';addStoryCue();
    seekStoryFilm(33);const changed=storyDirectionFrame().actors.find(a=>a.id==='queen');
    resetStoryFilm();seekStoryFilm(33);const repeated=storyDirectionFrame().actors.find(a=>a.id==='queen');
    return {action:changed.action,repeat:repeated.action,samePosition:changed.x===position.x&&changed.y===position.y,cues:storyPlayer.cues.length};
  });
  assert.equal(result.action,'wave');assert.equal(result.repeat,'wave');assert.equal(result.samePosition,true);assert.equal(result.cues,1);
  await page.reload();await page.waitForFunction(()=>storyPlayer.frame&&filmMode);
  assert.equal(await page.evaluate(()=>{seekStoryFilm(33);return storyDirectionFrame().actors.find(a=>a.id==='queen').action;}),'wave');
  await page.evaluate(()=>$('storyClearCues').click());
  assert.equal(await page.evaluate(()=>storyPlayer.cues.length),0);
});
test('manual performance cues preserve a moving shield action, including stored cues',{timeout:30000},async t=>{
  const page=await open(t);
  const result=await page.evaluate(()=>{
    seekStoryFilm(150);
    const before=storyDirectionFrame().actors.find(actor=>actor.id==='commander');
    $('storyActor').value='commander';$('storyAction').value='wave';$('storyActionDuration').value='4';addStoryCue();
    const rejected=storyPlayer.cues.length===0;
    // A previously saved gesture may span the start of a moving action.
    storyPlayer.cues=[{actor:'commander',action:'wave',start:145,duration:12}];
    const after=storyDirectionFrame().actors.find(actor=>actor.id==='commander');
    return {moving:before.moving,before:before.action,after:after.action,rejected,
      samePosition:before.x===after.x&&before.y===after.y};
  });
  assert.equal(result.moving,true);assert.equal(result.before,'shield');
  assert.equal(result.rejected,true);assert.equal(result.after,'shield');assert.equal(result.samePosition,true);
});
test('choosing a cast card updates the follow camera while the film is paused',{timeout:30000},async t=>{
  const page=await open(t);
  await page.evaluate(()=>{
    seekStoryFilm(32);storyPlayer.camera='follow';storyPlayer.actor='queen';renderStoryFilm();
    storyPlayer.panelOpen=true;setStoryTab(1);updateStoryControls();
  });
  await page.locator('#storyCast [data-actor="king"]').click();
  await page.waitForFunction(()=>storyPlayer.frame.camera.label==='ติดตาม ราชาอัคริน');
  const result=await page.evaluate(()=>({target:storyPlayer.frame.camera.target,
    actor:storyPlayer.frame.actors.find(actor=>actor.id==='king'),time:storyPlayer.film.time,running}));
  assert.deepEqual(result.target,[result.actor.x,result.actor.y,result.actor.z+1.3]);
  assert.equal(result.time,32);assert.equal(result.running,false);
});
test('Studio registers only story controls and records the same paused/restarted canvas and audio stream',{timeout:45000},async t=>{
  const page=await open(t,{sdk:true});
  await page.locator('#storyPlay').click();await page.waitForFunction(()=>battleAudio.context.state==='running');
  const report=await page.evaluate(async()=>{
    setPaused(true);const config=window.filmRegistration,originalCanvas=canvas,stream=battleAudio.capture.stream.id;
    const ids=config.scene.controls.map(c=>c.id);
    const before=storyPlayer.film.time;config.scene.setHostedUI(true);
    const hosted=storyPlayer.film.time===before;
    config.recording.prepareRestart();const ready={time:storyPlayer.film.time,running,prepared:recordingPrepared};
    await new Promise(resolve=>setTimeout(resolve,150));const frozen=storyPlayer.film.time===0;
    const video=canvas.captureStream(20),tracks=[...video.getVideoTracks(),...battleAudio.capture.stream.getAudioTracks()];
    const capture=new MediaStream(tracks),chunks=[];
    const recorder=new MediaRecorder(capture);recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
    const stopped=new Promise(resolve=>recorder.onstop=resolve);
    const encoderReady=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Prepared film did not supply a frame to the encoder')),5000);
      recorder.onstart=()=>{clearTimeout(timer);resolve();};
    });
    recorder.start();await encoderReady;
    const preparedUntilEncoder=storyPlayer.film.time===0&&!running;
    config.recording.launch();
    await new Promise(resolve=>setTimeout(resolve,650));recorder.stop();await stopped;
    setPaused(true);const played=storyPlayer.film.time>0;
    const at=storyPlayer.film.time;config.recording.launch();setPaused(true);const resumed=storyPlayer.film.time===at;
    video.getVideoTracks().forEach(track=>track.stop());
    config.scene.setHostedUI(false);
    return {ids,registered:window.filmRegistrations,hosted,ready,frozen,preparedUntilEncoder,played,resumed,bytes:new Blob(chunks).size,
      sameCanvas:originalCanvas===canvas,sameStream:stream===battleAudio.capture.stream.id,audioLive:battleAudio.capture.stream.getAudioTracks().every(track=>track.readyState==='live')};
  });
  assert.equal(report.registered,1);assert.equal(new Set(report.ids).size,report.ids.length);
  assert.ok(report.ids.includes('chapter')&&report.ids.includes('storyAddCue'));
  assert.ok(!report.ids.some(id=>/army|preset|generate|deploy|clear/.test(id)));
  assert.equal(report.hosted,true);assert.deepEqual(report.ready,{time:0,running:false,prepared:true});
  assert.equal(report.frozen,true);assert.equal(report.played,true);assert.equal(report.resumed,true);assert.ok(report.bytes>1000);
  assert.equal(report.preparedUntilEncoder,true,'Encoder startup must not advance the prepared screenplay');
  assert.equal(report.sameCanvas,true);assert.equal(report.sameStream,true);assert.equal(report.audioLive,true);
});
test('software rendering preserves the film and subtitles without WebGL',{timeout:45000},async t=>{
  const page=await open(t,{noGL:true});
  const result=await page.evaluate(()=>{
    seekStoryFilm(128);renderStoryFilm();
    const pixels=ctx.getImageData(canvas.width/2,canvas.height/2,12,12).data;
    return {fallback:storyPlayer.fallback,scene:storyPlayer.frame.sceneIndex,dialogue:storyPlayer.frame.subtitle.text,painted:[...pixels].some((v,i)=>i%4!==3&&v>25)};
  });
  assert.equal(result.fallback,true);assert.equal(result.scene,5);assert.ok(result.painted);assert.match(result.dialogue,/เกวียน|ลูก|ขยับ/);
});
