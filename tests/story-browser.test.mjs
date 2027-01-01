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
  await page.goto(base+'/game/');
  await chooseFilm(page);
  await page.evaluate(()=>document.fonts.ready);
  return page;
}
async function chooseFilm(page){
  await page.locator('#openLibrary').click();
  assert.equal(await page.getByRole('button',{name:/ตอนที่ 1 · ชามใบบิ่น/}).count(),0);
  await page.getByRole('button',{name:/ประตูแห่งรุ่งอรุณ.*12 ตอน/}).click();
  await page.getByRole('button',{name:/ตอนที่ 1 · ชามใบบิ่น/}).click();
  await page.waitForFunction(()=>storyPlayer.frame&&filmMode);
}

test('episode, series and home menus go back one level in the player and Studio',async t=>{
  const page=await open(t,{sdk:true});
  const choices=()=>page.evaluate(()=>filmRegistration.scene.controls.find(c=>c.id==='workspace').options.map(o=>o.value));
  await page.locator('#storyPanelToggle').click();
  await page.locator('#storyLibrary').click();
  assert.equal(await page.getByRole('group',{name:'เลือกตอน'}).getByRole('button').count(),12);
  assert.ok((await choices()).includes('gate-of-dawn-12'));
  await page.locator('#libraryBack').click();
  assert.equal(await page.locator('#menuTitle').textContent(),'เลือกเรื่อง');
  assert.equal(await page.locator('#filmChoices').isVisible(),false);
  assert.ok((await choices()).includes('series-gate-of-dawn'));
  assert.ok(!(await choices()).includes('gate-of-dawn'));
  await page.locator('#libraryBack').click();
  assert.equal(await page.locator('#openLibrary').isVisible(),true);
  assert.deepEqual(await choices(),['home','battle','films']);
});

test('scene PNG downloads contain the displayed film frame and a compact upper-right reference', {timeout:35000},async t=>{
  const page=await open(t,{sdk:true});
  for(const [id,time,ratio,playing] of [['gate-of-dawn',27.375,'1280x720',true],['gate-of-dawn-2',91.625,'1080x1920',false]]){
    const downloaded=page.waitForEvent('download');
    const expected=await page.evaluate(({id,time,ratio,playing})=>{
      selectWorkspace(id);setResolution(ratio);seekStoryFilm(time);
      if(playing)setPaused(false);
      const {story,frame}=storyPlayer;
      window.photoPixels=ctx.getImageData(0,0,canvas.width,canvas.height);
      const texts=[],prototype=CanvasRenderingContext2D.prototype,fill=prototype.fillText;
      try{
        prototype.fillText=function(text,...args){if(this.canvas!==canvas)texts.push(text);return fill.call(this,text,...args);};
        if(playing)$('storySnapshot').click();
        else filmRegistration.scene.controls.find(c=>c.id==='storySnapshot').apply();
      }finally{prototype.fillText=fill;}
      const state={time:storyPlayer.film.time,running};
      const live=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const liveUnchanged=live.every((value,i)=>value===photoPixels.data[i]);
      // Change cuts before the encoder callback delivers the download.
      chooseStoryScene(frame.shot.index+1);
      return {series:story.series,episode:story.episode,title:story.title,shot:frame.shot,texts,state,liveUnchanged};
    },{id,time,ratio,playing});
    const file=await downloaded;
    assert.equal(file.suggestedFilename(),id+'-ep'+expected.episode+'-shot'+String(expected.shot.number).padStart(2,'0')+'-'+time*1000+'ms.png');
    assert.deepEqual(expected.state,{time,running:playing});assert.ok(expected.liveUnchanged);
    const compact=text=>text.replace(/\s/g,'');
    const text=compact(expected.texts.join(''));
    for(const label of [expected.series,'ตอนที่ '+expected.episode,expected.title,'ฉาก '+expected.shot.number+'/'+expected.shot.total,expected.shot.label,playing?'0:27.375':'1:31.625']){
      assert.ok(text.includes(compact(label)),label);
    }
    const bytes=await readFile(await file.path());
    const pixels=await page.evaluate(async encoded=>{
      const bitmap=await createImageBitmap(await (await fetch('data:image/png;base64,'+encoded)).blob());
      const image=document.createElement('canvas');image.width=bitmap.width;image.height=bitmap.height;
      const g=image.getContext('2d');g.drawImage(bitmap,0,0);bitmap.close();
      const {width,height,data}=g.getImageData(0,0,image.width,image.height);
      let changed=0,minX=width,maxY=0;
      for(let i=0;i<data.length;i+=4){
        if(data[i]===photoPixels.data[i] && data[i+1]===photoPixels.data[i+1] && data[i+2]===photoPixels.data[i+2])continue;
        const pixel=i/4;changed++;minX=Math.min(minX,pixel%width);maxY=Math.max(maxY,Math.floor(pixel/width));
      }
      return {size:width+'x'+height,changed,left:minX/width,bottom:maxY/height,area:changed/(width*height)};
    },bytes.toString('base64'));
    assert.equal(pixels.size,ratio);
    assert.ok(pixels.changed>100 && pixels.left>.58 && pixels.bottom<.20 && pixels.area<.06,JSON.stringify(pixels));
  }
});

test('single-shot mode restarts and holds the selected cut even when a playback tick spans several shots',{timeout:30000},async t=>{
  const page=await open(t,{sdk:true});
  await page.locator('#storyPanelToggle').click();
  await page.locator('#storyTab3').click();
  await page.locator('#storyReference').check();
  const result=await page.evaluate(()=>{
    const control=id=>filmRegistration.scene.controls.find(c=>c.id===id);
    const recording=filmRegistration.recording;
    const reports=[];
    for(const [id,chapter] of [['gate-of-dawn',5],['gate-of-dawn-12',4]]){
      selectWorkspace(id);
      const initial=control('storyReference').read();
      control('chapter').apply(chapter);control('storyReference').apply(true);
      const {start,end,total}=storyPlayer.frame.shot;
      const range=[+$('storySeek').min,+$('storySeek').max,control('storyTime').min,control('storyTime').max];
      $('storySeek').value=end;$('storySeek').dispatchEvent(new Event('input'));
      const sliderLast=storyPlayer.film.time;
      control('storyTime').apply(end);const hostLast=storyPlayer.film.time;
      seekStoryFilm(start+.25);recording.prepareRestart();
      const prepared=storyPlayer.film.time;
      recording.launch();updateStoryLoop(performance.now(),.1,200);
      const held=storyPlayer.film.time,index=storyPlayer.frame.shot.number,stopped=!running;
      updateStoryLoop(performance.now(),.1,200);
      const frozen=storyPlayer.film.time===held;
      recording.launch();const replay=storyPlayer.film.time;
      control('storyReference').apply(false);seekStoryFilm(end-.05);
      recording.launch();updateStoryLoop(performance.now(),.1,.1);setPaused(true);
      reports.push({initial,start,end,total,range,sliderLast,hostLast,prepared,held,index,stopped,frozen,replay,next:storyPlayer.frame.shot.number,chapter});
    }
    return reports;
  });
  assert.equal(result[0].initial,true);assert.equal(result[1].initial,false);
  for(const shot of result){
    assert.equal(shot.prepared,shot.start);assert.equal(shot.replay,shot.start);
    assert.deepEqual(shot.range,[shot.start,shot.end,shot.start,shot.end]);
    assert.equal(shot.held,shot.sliderLast);assert.equal(shot.held,shot.hostLast);
    assert.equal(shot.index,shot.chapter);assert.ok(shot.stopped && shot.frozen && shot.held<shot.end && shot.held>shot.end-.002);
    assert.equal(shot.next,Math.min(shot.total,shot.chapter+1));
  }
});

test('film is reachable by its Thai title and keeps the battle editor off screen on mobile',{timeout:45000},async t=>{
  for(const [width,height]of [[1280,800],[320,640],[768,1024],[844,390],[568,320]]) {
    const page=await open(t,{viewport:{width,height}});
    assert.match(await page.locator('#filmChoices').textContent(),/5:36 นาที · ภาพยนตร์ · 36 ฉาก/,'The library and player use the same scene definition');
    assert.equal(await page.title(),'ตอนที่ 1 · ชามใบบิ่น · Mass Battle');
    assert.deepEqual(await page.evaluate(()=>[canvas.width,canvas.height,storyPlayer.film.time,running]),[1920,1080,0,false]);
    assert.equal(await page.locator('#panel').isVisible(),false);
    assert.equal(await page.locator('#presets').isVisible(),false);
    assert.equal(await page.locator('#storyShotMonitor').isVisible(),true);
    assert.equal(await page.locator('#storyShotPosition').textContent(),'ฉาก 1 / 36');
    await page.locator('#storyPanelToggle').click();
    for(let tab=0;tab<4;tab++){
      await page.locator('#storyTab'+tab).click();
      const metrics=await page.evaluate(()=>({scroll:document.body.scrollWidth,width:innerWidth,stage:$('stage').clientHeight,
        stageBottom:$('stage').getBoundingClientRect().bottom,monitorTop:$('storyShotMonitor').getBoundingClientRect().top,
        bottom:$('storyControls').getBoundingClientRect().bottom}));
      assert.ok(metrics.scroll<=width+1,'Film UI must not overflow horizontally');
      assert.ok(metrics.stage>50,'The film remains visible while editing');
      assert.ok(metrics.bottom<=height+1,'Transport remains reachable');
      assert.ok(metrics.monitorTop>=metrics.stageBottom,'Shot notes stay outside the film picture');
    }
    await page.close();
  }
});
test('each camera cut is a reachable scene with immediate timing after seeks, playback and take preparation',{timeout:45000},async t=>{
  const page=await open(t,{sdk:true});
  const report=await page.evaluate(()=>{
    const controls=window.filmRegistration.scene.controls,control=id=>controls.find(item=>item.id===id);
    const summary=()=>({index:storyPlayer.frame.shotIndex,time:storyPlayer.film.time,running,
      number:$('storyShotPosition').textContent,timing:$('storyShotTiming').textContent,host:control('shotPosition').read()});
    const all=FILM_SHOTS.map((shot,index)=>{
      control('chapter').apply(index+1);
      return {index:storyPlayer.frame.shotIndex,time:storyPlayer.film.time,number:$('storyShotPosition').textContent,
        active:Number($('storyChapters').querySelector('[aria-current="step"]').dataset.scene),start:shot.start};
    });
    seekStoryFilm(27.4);const middle=summary();
    $('storyShotReplay').click();const replay=summary();
    $('storyShotNext').click();const next=summary();
    $('storyShotPrevious').click();const previous=summary();
    seekStoryFilm(4.95);running=true;updateStoryLoop(performance.now(),.1,.1);running=false;
    const played=summary();
    window.filmRegistration.recording.prepareRestart();const prepared=summary();
    seekStoryFilm(34.95);window.filmRegistration.recording.launch();
    updateStoryLoop(performance.now(),.1,.1);running=false;const take=summary();
    seekStoryFilm(storyPlayer.film.duration);const finished=summary();
    return {all,middle,replay,next,previous,played,prepared,take,finished,
      sceneCards:$('storyChapters').children.length,keypad:control('chapter').input,
      previousDisabled:$('storyShotPrevious').disabled,nextDisabled:$('storyShotNext').disabled};
  });
  assert.equal(report.sceneCards,36);assert.equal(report.keypad,'keypad');
  report.all.forEach((state,index)=>{
    assert.equal(state.index,index);assert.equal(state.active,index);assert.equal(state.time,state.start);
    assert.equal(state.number,`ฉาก ${index+1} / 36`);
  });
  assert.match(report.middle.timing,/ผ่าน 4\.4 \/ 12\.0 วิ/);
  assert.match(report.middle.timing,/0:23–0:35/);
  assert.equal(report.replay.time,23);assert.equal(report.replay.running,false);assert.match(report.replay.timing,/ผ่าน 0\.0/);
  assert.equal(report.next.time,35);assert.equal(report.next.index,4);
  assert.equal(report.previous.time,23);assert.equal(report.previous.index,3);
  assert.equal(report.played.index,1);assert.equal(report.played.number,'ฉาก 2 / 36');
  assert.match(report.played.host,/ฉาก 2 \/ 36/);
  assert.equal(report.prepared.time,0);assert.equal(report.prepared.index,0);assert.match(report.prepared.timing,/ผ่าน 0\.0 \/ 5\.0 วิ/);
  assert.equal(report.take.index,4);assert.equal(report.take.number,'ฉาก 5 / 36');
  assert.equal(report.finished.number,'ฉาก 36 / 36');assert.match(report.finished.timing,/ผ่าน 14\.0 \/ 14\.0 วิ · เหลือ 0\.0/);
  assert.equal(report.previousDisabled,false);assert.equal(report.nextDisabled,true);
});
test('shot notes follow the visible cast, camera and current gestures without listing the whole city',{timeout:30000},async t=>{
  const page=await open(t,{sdk:true});
  const report=await page.evaluate(()=>{
    const at=time=>{seekStoryFilm(time);const {cast,activity,context,visibleIds}=storyShotInspector();return {cast,activity,context,visibleIds};};
    const mother=at(23.5),palaceWide=at(35.5),palace=at(37),king=at(41.1),ward=at(63.2),scout=at(114.5),treatment=at(232),escort=at(240);
    seekStoryFilm(37);storyPlayer.camera='follow';storyPlayer.actor='king';
    storyPlayer.cues=[{actor:'king',action:'wave',start:36,duration:3}];
    const cue=storyShotInspector().activity;
    storyPlayer.camera='follow';storyPlayer.actor='medic';
    const follow=storyShotInspector();
    storyPlayer.camera='scripted';storyPlayer.cues=[];
    const sizes=FILM_SHOTS.flatMap(shot=>{
      storyPlayer.film.seek(shot.start+.1);
      const info=storyShotInspector();
      return [info.cast.length,info.activity.length,info.context.length];
    });
    return {mother,palaceWide,palace,king,ward,scout,treatment,escort,cue,follow:follow.label,sizes};
  });
  assert.match(report.mother.cast,/สาย.*มะลิ/);assert.doesNotMatch(report.mother.cast,/ราชาอัคริน|ราชินีมาลินี/);
  assert.match(report.mother.activity,/มะลิ: พูด/);assert.match(report.mother.context,/เกวียนครอบครัวติดร่อง/);
  // The establishing view lists both; the two speaking close-ups must not
  // pad their notes with listeners the lens has deliberately cropped out.
  assert.ok(report.palaceWide.visibleIds.includes('scout')&&report.palaceWide.visibleIds.includes('king'));
  assert.match(report.palace.cast,/ริน/);assert.doesNotMatch(report.palace.cast,/ราชาอัคริน|พิม|มะลิ/);
  assert.ok(report.palace.visibleIds.includes('scout')&&!report.palace.visibleIds.includes('king'));
  assert.match(report.king.cast,/ราชาอัคริน/);assert.ok(report.king.visibleIds.includes('king'));
  assert.ok(!report.palace.visibleIds.includes('medic')&&!report.palace.visibleIds.includes('child'));
  assert.match(report.ward.cast,/พิม/);assert.match(report.ward.context,/เตียงในหอผู้ป่วย/);
  assert.ok(report.scout.visibleIds.includes('scout'),'A tower bounding square must not hide a clear view of Rin');
  assert.match(report.treatment.activity,/คุกเข่ารักษาคนเจ็บ/);
  assert.match(report.escort.cast,/ราชินีมาลินี.*พิม.*ทหารเหนือ/);assert.match(report.escort.activity,/พยุงคนเจ็บ/);
  assert.match(report.cue,/ราชา: โบกมือ/);assert.match(report.follow,/ติดตาม พิม/);
  assert.ok(report.sizes.every(length=>length<=235),'Host summaries fit without slicing a Thai word or an item');
});
test('shot diagnostics and numbered chapter or location cards never enter landscape or portrait recordings',{timeout:25000},async t=>{
  const page=await open(t);
  const report=await page.evaluate(()=>{
    const text=[],original=ctx.fillText;
    try {
      ctx.fillText=function(value){text.push(String(value));};
      for(const [width,height]of [[1280,720],[1080,1920]]){
        for(const prepared of [false,true]){
          recordingPrepared=prepared;
          for(const shot of FILM_SHOTS)drawStoryCaptions(storyPlayer.film.sample(shot.start+.5),width,height);
        }
      }
      return {text,oldToggle:$('storyTitles')!==null,oldControl:buildStorySceneControls().some(item=>item.id==='storyTitles'),
        chapterNames:storyPlayer.story.scenes.map(scene=>scene.title)};
    } finally {ctx.fillText=original;recordingPrepared=false;}
  });
  assert.equal(report.oldToggle,false);assert.equal(report.oldControl,false);
  assert.ok(report.text.some(line=>line.includes('ประตูแห่งรุ่งอรุณ')),'The movie title remains');
  assert.ok(report.text.some(line=>line==='มะลิ'),'Dialogue speaker captions remain');
  for(const line of report.text){
    assert.doesNotMatch(line,/^\d{1,2}\s*\/|^ฉาก \d|^ผ่าน \d|^ในกล้อง ·|^การแสดง ·|^รอบฉาก ·/);
    assert.notEqual(line,'พระราชวัง','Location cards belong to the monitor, not the recording');
    assert.ok(!report.chapterNames.some(name=>new RegExp('^\\d+.*'+name).test(line)));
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
  assert.equal(state.same,true);assert.equal(state.dialogue.speaker,'commander');assert.match(state.dialogue.text,/ล้อ/);
  assert.ok(Math.abs(state.slowFrameAdvance-.4)<1e-8,'Slow drawing must not stretch the five-minute screenplay');
  assert.equal(state.clock,0);assert.equal(state.running,false);assert.equal(state.sameCanvas,true);assert.equal(state.sameStream,true);
});
test('dialogue is drawn on the capture canvas, wraps in all export ratios and ends cleanly',{timeout:45000},async t=>{
  const page=await open(t);
  const reports=await page.evaluate(()=>{
    const reports=[];const original=ctx.fillText;
    try{
      for(const resolution of ['1920x1080','1080x1920','1080x1080','1080x1350']){
        setResolution(resolution);seekStoryFilm(41.5);const texts=[];
        ctx.fillText=function(text,x,y,maxWidth){texts.push({text:String(text),x,y,width:this.measureText(String(text)).width,maxWidth});return original.call(this,text,x,y,maxWidth);};
        renderStoryFilm();ctx.fillText=original;
        reports.push({resolution,texts,width:canvas.width,height:canvas.height});
      }
      seekStoryFilm(storyPlayer.film.duration);const finished=storyPlayer.film.sample();
      return {reports,finished:finished.finished,goals:finished.goalState,playing:running};
    }finally{ctx.fillText=original;}
  });
  for(const report of reports.reports){
    assert.ok(report.texts.some(item=>item.text==='ราชาอัคริน'));
    assert.ok(report.texts.some(item=>item.text.includes('เปิดไว้')||item.text.includes('สองคน')));
    for(const item of report.texts){assert.ok(item.x>=0&&item.x<=report.width);assert.ok(item.y>=0&&item.y<report.height);assert.ok(!item.maxWidth||item.maxWidth<=report.width);}
  }
  assert.equal(reports.finished,true);assert.equal(reports.goals.complete,true);assert.equal(reports.playing,false);
});
test('portrait captions rebalance tiny last lines at Thai word boundaries without changing text or font',{timeout:35000},async t=>{
  const page=await open(t);
  const report=await page.evaluate(async()=>{
    await document.fonts.ready;
    const original=ctx.fillText,checks=[];
    try{
      for(const [width,height] of [[360,640],[432,768],[720,1280],[1080,1920]]){
        const max=width-2*Math.max(22,width*.05)-2*Math.round(width*.047)*.95;
        for(const start of [82,89,254,272,290,301,327]){
          const frame=storyPlayer.film.sample(start+.25),drawn=[];
          ctx.fillText=function(text,x,y,maxWidth){
            drawn.push({text:String(text),x,y,width:this.measureText(text).width,maxWidth,font:this.font});
          };
          drawStoryCaptions(frame,width,height);
          checks.push({width,height,start,text:frame.subtitle.text,max,lines:drawn.slice(1)});
        }
      }
    } finally {ctx.fillText=original;}
    return checks;
  });
  const strip=text=>text.replace(/\s+/gu,'');
  for(const {start,text,max,width,height,lines} of report){
    assert.ok(lines.length>=1&&lines.length<=2,`${width} at ${start}`);
    assert.equal(strip(lines.map(line=>line.text).join('')),strip(text));
    for(const line of lines){
      assert.equal(line.maxWidth,max);
      assert.ok(line.width<=line.maxWidth+.01&&line.x+line.width<=width&&line.y<height);
      assert.ok(line.font.includes(Math.round(width*.047)+'px'));
      assert.doesNotMatch(line.text,/^\p{M}/u);
    }
    if(lines.length===2)assert.ok(lines[1].width>=max*.28);
  }
  assert.deepEqual(report.find(x=>x.width===360&&x.start===254).lines.map(l=>l.text),
    ['ลูกจำทางได้ด้วยหรือ','ตลาดคนแน่นขนาดนี้']);
});
test('authored performance cues persist across restart and reload without changing blocking',{timeout:30000},async t=>{
  const page=await open(t);
  const result=await page.evaluate(()=>{
    const queen=frame=>frame.actors.find(a=>a.id==='queen');
    $('storyActor').value='queen';$('storyAction').value='wave';$('storyActionDuration').value='3';
    // The revised route has the queen walking at 32s and opening the hatch
    // at 46.5s. Neither a new nor an old cue may break these authored actions.
    seekStoryFilm(32);const moving=queen(storyPlayer.film.sample());addStoryCue();
    const walkingRejected=storyPlayer.cues.length===0;
    storyPlayer.cues=[{actor:'queen',action:'wave',start:32,duration:3}];
    seekStoryFilm(33);const walking=queen(storyDirectionFrame()),route=queen(storyPlayer.film.sample());
    storyPlayer.cues=[];
    seekStoryFilm(46.5);const opening=queen(storyPlayer.film.sample());addStoryCue();
    const contactRejected=storyPlayer.cues.length===0;
    storyPlayer.cues=[{actor:'queen',action:'wave',start:46,duration:3}];
    const protectedOpening=queen(storyDirectionFrame());
    storyPlayer.cues=[];
    // At 80s she is stationary in the ward, clear of scripted hand contacts.
    seekStoryFilm(80);const position=queen(storyPlayer.film.sample());addStoryCue();
    seekStoryFilm(81);const changed=queen(storyDirectionFrame());
    resetStoryFilm();seekStoryFilm(81);const repeated=queen(storyDirectionFrame());
    return {walkingRejected,walking:moving.moving&&walking.action==='walk',routeUnchanged:walking.x===route.x&&walking.y===route.y,
      contactRejected,contactPreserved:!!opening.contacts?.[0]&&protectedOpening.action===opening.action&&!!protectedOpening.contacts?.[0],
      beforeAction:position.action,action:changed.action,repeat:repeated.action,samePosition:changed.x===position.x&&changed.y===position.y,cues:storyPlayer.cues.length};
  });
  assert.equal(result.walkingRejected,true);assert.equal(result.walking,true);assert.equal(result.routeUnchanged,true);
  assert.equal(result.contactRejected,true);assert.equal(result.contactPreserved,true);assert.equal(result.beforeAction,'idle');
  assert.equal(result.action,'wave');assert.equal(result.repeat,'wave');assert.equal(result.samePosition,true);assert.equal(result.cues,1);
  await page.reload();await chooseFilm(page);
  assert.equal(await page.evaluate(()=>{seekStoryFilm(81);return storyDirectionFrame().actors.find(a=>a.id==='queen').action;}),'wave');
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
    config.recording.prepareRestart();const ready={time:storyPlayer.film.time,running,prepared:recordingPrepared,clean:captureClean};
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
    config.scene.setHostedUI(false);
    const monitorDuringRecording=$('storyShotMonitor').getBoundingClientRect().height>0&&$('storyControls').getBoundingClientRect().height>0&&!captureClean;
    await new Promise(resolve=>setTimeout(resolve,650));recorder.stop();await stopped;
    setPaused(true);const played=storyPlayer.film.time>0;
    const at=storyPlayer.film.time;config.recording.launch();setPaused(true);const resumed=storyPlayer.film.time===at;
    video.getVideoTracks().forEach(track=>track.stop());
    config.scene.setHostedUI(false);
    const monitorAfterRecording=$('storyShotMonitor').getBoundingClientRect().height>0;
    setCaptureClean(true);config.recording.prepareRestart();config.recording.launch();setPaused(true);
    const explicitClean=captureClean;setCaptureClean(false);
    return {ids,registered:window.filmRegistrations,hosted,ready,frozen,preparedUntilEncoder,played,resumed,monitorDuringRecording,monitorAfterRecording,explicitClean,bytes:new Blob(chunks).size,
      sameCanvas:originalCanvas===canvas,sameStream:stream===battleAudio.capture.stream.id,audioLive:battleAudio.capture.stream.getAudioTracks().every(track=>track.readyState==='live')};
  });
  assert.equal(report.registered,1);assert.equal(new Set(report.ids).size,report.ids.length);
  assert.ok(report.ids.includes('chapter')&&report.ids.includes('storyAddCue'));
  assert.ok(!report.ids.some(id=>/army|preset|generate|deploy|clear/.test(id)));
  assert.equal(report.hosted,true);assert.deepEqual(report.ready,{time:0,running:false,prepared:true,clean:false});
  assert.equal(report.frozen,true);assert.equal(report.played,true);assert.equal(report.resumed,true);assert.ok(report.bytes>1000);
  assert.equal(report.preparedUntilEncoder,true,'Encoder startup must not advance the prepared screenplay');
  assert.equal(report.sameCanvas,true);assert.equal(report.sameStream,true);assert.equal(report.audioLive,true);
  assert.equal(report.monitorDuringRecording,true);assert.equal(report.monitorAfterRecording,true);assert.equal(report.explicitClean,true);
});
test('software rendering preserves the film and subtitles without WebGL',{timeout:45000},async t=>{
  const page=await open(t,{noGL:true});
  const result=await page.evaluate(()=>{
    seekStoryFilm(128);renderStoryFilm();
    const pixels=ctx.getImageData(canvas.width/2,canvas.height/2,12,12).data;
    return {fallback:storyPlayer.fallback,scene:storyPlayer.frame.sceneIndex,dialogue:storyPlayer.frame.subtitle.text,painted:[...pixels].some((v,i)=>i%4!==3&&v>25)};
  });
  assert.equal(result.fallback,true);assert.equal(result.scene,5);assert.ok(result.painted);assert.match(result.dialogue,/ผลัก|ลูก|ล้อ/);
});

test('the bowl foot stays in front of the pottery shelf in the Canvas close-up',{timeout:35000},async t=>{
  const page=await open(t,{noGL:true,viewport:{width:360,height:640}});
  const result=await page.evaluate(()=>{
    seekStoryFilm(284.2);
    const output=document.createElement('canvas');output.width=360;output.height=640;
    const g=output.getContext('2d');
    drawStorySoftware(g,storyPlayer.frame,360,640);
    const glazes=[[135,365],[135,370],[145,367]].map(([x,y])=>Array.from(g.getImageData(x,y,1,1).data));
    const wood=Array.from(g.getImageData(135,381,1,1).data);
    return {shot:storyPlayer.frame.shot.number,text:storyPlayer.frame.subtitle?.text,glazes,wood};
  });
  assert.equal(result.shot,31);
  assert.match(result.text,/พ่อยังไม่ได้กิน/);
  for(const [r,g,b] of result.glazes)assert.ok(b>r+22&&g>r+22,'the turquoise bowl foot must not be painted over by brown wood');
  assert.ok(result.wood[0]>result.wood[2]+35,'the shelf still shows directly beneath the bowl');
});

test('the shelf never paints over the bowl during either tapping shot in Canvas',{timeout:35000},async t=>{
  const page=await open(t,{noGL:true,viewport:{width:360,height:640}});
  const report=await page.evaluate(()=>{
    const output=document.createElement('canvas');output.width=360;output.height=640;
    const g=output.getContext('2d');
    return [[304,[[135,394],[140,401]]],[316.4,[[232,423],[240,435]]]].map(([time,points])=>{
      seekStoryFilm(time);
      const frame=storyPlayer.frame;
      drawStorySoftware(g,frame,360,640);
      return {shot:frame.shot.number,text:frame.subtitle?.text,
        pixels:points.map(([x,y])=>Array.from(g.getImageData(x,y,1,1).data))};
    });
  });
  assert.deepEqual(report.map(row=>row.shot),[33,34]);
  assert.match(report[0].text,/เคาะสองที/);assert.match(report[1].text,/ทีสุดท้าย/);
  for(const row of report)for(const [r,g,b] of row.pixels)
    assert.ok(g>r+25&&b>r+25,'glaze must be visible instead of brown shelf');
});

test('the Canvas axle insert shows silt water between the wheel and raised mud banks',{timeout:35000},async t=>{
  const page=await open(t,{noGL:true,viewport:{width:360,height:640}});
  const report=await page.evaluate(()=>{
    const out=document.createElement('canvas');out.width=360;out.height=640;
    const g=out.getContext('2d');
    const sample=(x,y)=>Array.from(g.getImageData(x,y,1,1).data);
    // Cover the insert rather than only its midpoint, then seek back.
    return [27.6,27.9,28.24,28.55,28.8,28.24].map(time=>{
      seekStoryFilm(time);
      drawStorySoftware(g,storyPlayer.frame,360,640);
      return {time,shot:storyPlayer.frame.shot.number,water:[sample(48,407),sample(87,375),sample(131,378)],bank:sample(110,356)};
    });
  });
  for(const result of report){
    assert.equal(result.shot,4);
    for(const [r,g,b] of result.water)
      assert.ok(g>r+8&&b>r+6,`the continuous wet surface must not show an overdrawn mud wedge or lose its cool tint at ${result.time}s: rgb(${r},${g},${b})`);
    assert.ok(result.bank[0]>result.bank[2]+30,`the nearby raised bank remains warm mud at ${result.time}s`);
  }
  assert.deepEqual(report[2],report[5],'seeking back to the same frame preserves the wet surface and bank');
});

test('mode changes keep the army, playback times, draft counts and recording surface', {timeout:35000}, async t=>{
  const page=await open(t);
  await page.evaluate(()=>{window.previousCanvas=canvas; seekStoryFilm(55);});
  await page.locator('#storyHome').click();
  await page.locator('#openBattle').click();
  await page.locator('#togglePanel').click();
  await page.locator('#editorTab3').click();
  page.once('dialog',dialog=>dialog.accept());
  await page.locator('#clear').click();
  await page.locator('#editorTab1').click();
  await page.locator('#unit1').click();
  await page.locator('#amount').fill('10');
  const field=await page.locator('#game').boundingBox();
  await page.locator('#game').click({position:{x:field.width*.46,y:field.height*.50}});
  assert.deepEqual(await page.evaluate(()=>[...sim.count]),[10,0]);
  await page.locator('#red').click();
  await page.locator('#game').click({position:{x:field.width*.54,y:field.height*.50}});
  assert.deepEqual(await page.evaluate(()=>[...sim.count]),[10,10]);
  await page.evaluate(()=>setIntro(false));
  await page.locator('#start').click();
  await page.waitForFunction(()=>sim.time>.1);
  await page.locator('#brand').click();
  const paused=await page.evaluate(()=>sim.time);
  await chooseFilm(page);
  assert.equal(await page.evaluate(()=>storyPlayer.film.time),55);
  await page.locator('#storyHome').click();await page.locator('#openBattle').click();
  assert.deepEqual(await page.evaluate(()=>[sim.time,started,running,canvas===previousCanvas]),[paused,true,false,true]);
});

test('a moving soldier can stow equipment without changing his route or gait', {timeout:20000}, async t=>{
  const page=await open(t);
  const result=await page.evaluate(()=>{
    seekStoryFilm(43); $('storyActor').value='store-guard'; $('storyAction').value='stow';
    $('storyActionDuration').value='4'; addStoryCue(); seekStoryFilm(44.5);
    const actual=storyDirectionFrame().actors.find(a=>a.id==='store-guard');
    const base=storyPlayer.film.sample(44.5).actors.find(a=>a.id==='store-guard');
    return {saved:storyPlayer.cues.length,gear:actual.gear,walking:actual.moving,route:[actual.x-base.x,actual.y-base.y,actual.gaitCycles-base.gaitCycles]};
  });
  assert.deepEqual(result,{saved:1,gear:{sword:0,shield:0},walking:true,route:[0,0,0]});
});

test('Thai titles center on the canvas and caption lines fit inside their own panel', {timeout:20000},async t=>{
  const page=await open(t);
  const reports=await page.evaluate(()=>{
    const reports=[];
    for(const [w,h] of [[1280,720],[1080,1920]]){
      const text=[],panels=[],fill=ctx.fillText,rect=ctx.roundRect;
      try{
        ctx.fillText=function(line,x,y,max){text.push({line,x,width:Math.min(max,this.measureText(line).width)});};
        ctx.roundRect=function(x,y,width,...rest){panels.push([x,width]);return rect.call(this,x,y,width,...rest);};
        drawStoryCaptions(storyPlayer.film.sample(4),w,h);
        const title=text.find(t=>t.line===storyPlayer.story.title);
        const centered=Math.abs(title.x+title.width/2-w/2)<1;
        text.length=0;
        drawStoryCaptions(storyPlayer.film.sample(6.5),w,h);
        const marketClear=!text.some(t=>t.line===storyPlayer.story.title);
        text.length=0;
        drawStoryCaptions(storyPlayer.film.sample(42),w,h);
        const [left,width]=panels[0];
        reports.push({centered,marketClear,inside:text.every(t=>t.x>left&&t.x+t.width<left+width),
          aligned:text.length>=2&&text.every(t=>t.x===text[0].x)});
      } finally {ctx.fillText=fill;ctx.roundRect=rect;}
    }
    return reports;
  });
  assert.ok(reports.every(r=>r.centered&&r.marketClear&&r.inside&&r.aligned));
});

// The full season now paints real meshes on every seek. Give each renderer
// its own failure report and bounded budget instead of sharing one deadline.
for(const noGL of [false,true])test('offline mobile build plays every episode with physical scenes · '+(noGL?'Canvas':'WebGL'), {timeout:180000}, async t=>{
  const {execFileSync}=await import('node:child_process');
  execFileSync(process.execPath,[join(root,'scripts/build.mjs')]);
  const {version}=JSON.parse(await readFile(join(root,'simverse.game.json'),'utf8'));
  const html=await readFile(join(root,'dist','Mass-Battle-SimVerse-v'+version+'.html'));
    const context=await browser.newContext({viewport:{width:390,height:844},offline:true});
    t.after(()=>context.close());
    const page=await context.newPage(),errors=[],requests=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',request=>{if(!request.isNavigationRequest())requests.push(request.url());});
    if(noGL)await page.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args);};
    });
    const documentURL=base+'/offline.html';
    await page.route(documentURL,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:html}));
    await page.goto(documentURL);await chooseFilm(page);await page.evaluate(()=>document.fonts.ready);
    const result=await page.evaluate(()=>{
      setResolution('720x1280');seekStoryFilm(6.1);
      const mode=storyPlayer.fallback,pixel=ctx.getImageData(canvas.width*.5,canvas.height*.45,1,1).data;
      seekStoryFilm(309);
      const gesture=storyPlayer.frame.actors.find(a=>a.id==='child').action;
      const episodeCount=$('filmChoices').children.length,illustratedIDs=[];
      // Every later episode now renders authored sets; cast inspection is
      // available while unsupported direction editing stays hidden.
      setResolution('1280x720');
      for(const entry of filmLibrary.filter(({story})=>story.storyboard)){
        selectWorkspace(entry.story.id);
        const control=buildStorySceneControls().find(c=>c.id==='chapter');
        if(control.max!==entry.shots.length||$('storySeek').max!==String(entry.story.duration))throw Error('wrong episode controls');
        control.apply(entry.shots.length);
        if(storyPlayer.film.shotIndex!==entry.shots.length-1)throw Error('final chapter control did not seek');
        seekStoryFilm(entry.story.duration-.1);
        const frame=storyPlayer.frame;
        if(frame.shot.remaining>.11||$('storyTab1').hidden||!$('storyTab2').hidden)throw Error('wrong final-shot controls');
        if(frame.board||!frame.setId||!frame.camera||!frame.actors.length)throw Error('illustrated final shot is missing');
        if($('filmLength').textContent.includes('บทฉากดำ'))throw Error('incorrect storyboard label');
        illustratedIDs.push(entry.story.id);
      }
      selectWorkspace('gate-of-dawn-2');seekStoryFilm(5);storyPlayer.captions=false;
      const formats=[];
      for(const resolution of ['1280x720','720x1280','1080x1080']){
        setResolution(resolution);renderStoryFilm();
        const frame=storyPlayer.frame,p=ctx.getImageData(canvas.width*.5,canvas.height*.45,1,1).data;
        formats.push({resolution,rendered:!frame.board&&!!frame.camera&&p[0]+p[1]+p[2]>20});
      }
      selectWorkspace('gate-of-dawn');
      return {mode,painted:pixel[0]+pixel[1]+pixel[2]>20,gesture,episodeCount,illustratedIDs,formats,resumed:storyPlayer.film.time};
    });
    assert.equal(result.mode,noGL);assert.equal(result.painted,true);assert.equal(result.gesture,'tap');
    assert.equal(result.episodeCount,12);
    assert.deepEqual(result.illustratedIDs,[...Array.from({length:11},(_,i)=>'gate-of-dawn-'+(i+2)),...Array.from({length:12},(_,i)=>'still-alive-ep'+String(i+1).padStart(2,'0'))]);
    assert.ok(result.formats.every(format=>format.rendered),'landscape, portrait and square retain an actual scene when subtitles are hidden');
    assert.equal(result.resumed,309);
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
});


test('selected shot video plays only chosen cuts and requests scoped Studio stop after final paint', {timeout:35000},async t=>{
  const page=await open(t,{sdk:true});
  await page.locator('#storyVideoSelect').click();
  assert.equal(await page.locator('#storyVideoDialog').isVisible(),true);
  assert.equal(await page.locator('#storyVideoUse').count(),0,'No extra confirmation step');
  await page.locator('#storyVideoList input[data-shot="1"]').check();
  await page.locator('#storyVideoList input[data-shot="3"]').check();
  assert.deepEqual(await page.evaluate(()=>({selected:storyVideoIndices(),enabled:storyVideo.enabled,time:storyPlayer.film.time})),{selected:[1,3],enabled:true,time:0});
  await page.locator('#storyVideoClose').click();
  assert.equal(await page.locator('#storyVideoOpen').textContent(),'อัด 2 ฉาก');
  // Browsing/ordinary playback never consumes the next recording selection.
  await page.evaluate(()=>{chooseStoryScene(4);start();updateStoryLoop(500,.1,.1);setPaused(true);});
  assert.deepEqual(await page.evaluate(()=>({selected:storyVideoIndices(),shot:storyPlayer.film.shotIndex,active:storyVideo.active})),{selected:[1,3],shot:4,active:false});
  const result=await page.evaluate(()=>{
    const control=id=>filmRegistration.scene.controls.find(c=>c.id===id);
    const registration=filmRegistration.recording,shots=storyPlayer.film.shots;
    const selected=storyVideoIndices();
    registration.prepareRestart();const first=storyPlayer.film.time;
    registration.launch();let stops=0;registration.onCaptureStart({requestStop:()=>{stops++;return true;}});
    updateStoryLoop(1000,.1,shots[1].end-shots[1].start+.2);
    const jumped=storyPlayer.film.shotIndex,time=storyPlayer.film.time;
    updateStoryLoop(2000,.1,10000);const last=storyPlayer.film.time,ended=storyVideo.done,stopped=!running;
    const before=stops;updateStoryLoop(2300,.1,.1);updateStoryLoop(2600,.1,.1);
    const after=stops;
    control('shotVideoClear').apply();
    // The current-shot switch works without moving the playhead or enabling a mode.
    control('chapter').apply(2);control('shotVideoOnly').apply();
    control('chapter').apply(3);control('shotVideoToggle').apply(true);
    control('chapter').apply(4);control('shotVideoToggle').apply(true);
    const range=storyVideoIndices();
    if(!storyVideo.enabled||storyPlayer.film.shotIndex!==3)throw Error('Selection must apply immediately without seeking');
    registration.prepareRestart();registration.launch();
    updateStoryLoop(3000,.1,shots[1].end-shots[1].start+.1);
    return {selected,first,firstExpected:shots[1].start,jumped,time,nextStart:shots[3].start,last,end:shots[3].end,ended,stopped,before,after,range,continuous:storyPlayer.film.shotIndex};
  });
  assert.deepEqual(result.selected,[1,3]);assert.equal(result.first,result.firstExpected);
  assert.equal(result.jumped,3);assert.ok(result.time>result.nextStart && result.time<result.nextStart+.3);
  assert.ok(result.last<result.end&&result.last>result.end-.002);assert.ok(result.ended&&result.stopped);
  assert.equal(result.before,0);assert.equal(result.after,1);
  assert.deepEqual(result.range,[1,2,3]);assert.equal(result.continuous,2);
});


test('recording shots 1–10 holds Pim and the bed when the last tick crosses 1:06',async t=>{
  const page=await open(t,{sdk:true});
  const result=await page.evaluate(()=>{
    storyVideoSetSelection('1-10');
    filmRegistration.recording.prepareRestart();filmRegistration.recording.launch();
    updateStoryLoop(1000,.1,61);
    const first=storyPlayer.frame;
    updateStoryLoop(2000,.1,5.6);
    const last=storyPlayer.frame;
    return [first.time,first.shot.number,first.subtitle.speaker,last.shot.number,last.subtitle.speaker,last.time,storyVideo.done,running];
  });
  assert.deepEqual(result,[61,10,'medic',10,'medic',65.999,true,false]);
});

test('a fresh capture of shots 1–10 restarts at zero even after an earlier take advanced 11 seconds, and estimates wall time', {timeout:35000},async t=>{
  const page=await open(t,{sdk:true});
  const result=await page.evaluate(()=>{
    const recording=filmRegistration.recording;
    storyVideoSetSelection('1-10');
    const estimates=[.5,1,2].map(rate=>{speed=rate;return [storyVideoEstimatedSeconds(),storyVideoSummary()];});
    speed=1;
    recording.prepareRestart();recording.launch();
    recording.onCaptureStart({requestStop:()=>true});
    updateStoryLoop(1000,.1,11);
    const stale=storyPlayer.film.time;
    // The preceding Studio take was manually stopped, with no game callback.
    // Current-scene mode can start the next encoder without launch().
    let stops=0;
    recording.onCaptureStart({requestStop:()=>{stops++;return true;}});
    const fresh=storyPlayer.film.time;
    updateStoryLoop(2000,.1,55);
    const at55={time:storyPlayer.film.time,done:storyVideo.done,running};
    updateStoryLoop(3000,.1,11.1);
    updateStoryLoop(3300,.1,.1);
    return {estimates,stale,fresh,at55,done:storyVideo.done,stops,last:storyPlayer.film.time};
  });
  assert.deepEqual(result.estimates.map(x=>x[0]),[132,66,33]);
  assert.match(result.estimates[0][1],/2:12/);
  assert.match(result.estimates[1][1],/1:06/);
  assert.match(result.estimates[2][1],/0:33/);
  assert.equal(result.stale,11);
  assert.equal(result.fresh,0);
  assert.deepEqual(result.at55,{time:55,done:false,running:true});
  assert.equal(result.done,true);assert.equal(result.stops,1);assert.equal(result.last,65.999);
});

test('standalone shot-video button downloads a decodable clip and preserves shared audio and canvas', {timeout:35000}, async t=>{
  const page=await open(t,{noGL:true});
  if(!await page.evaluate(()=>typeof MediaRecorder!=='undefined'&&typeof canvas.captureStream==='function'))return t.skip('MediaRecorder unavailable');
  await page.evaluate(()=>{setResolution('1280x720');chooseStoryScene(1);speed=2;updateStoryControls();window.videoCanvas=canvas;window.videoAudio=battleAudio.capture?.stream;});
  const download=page.waitForEvent('download',{timeout:20000});
  assert.equal(await page.locator('#storyVideoOpen').textContent(),'อัดฉากนี้');
  await page.locator('#storyVideoOpen').click();
  assert.equal(await page.locator('#storyVideoDialog').isVisible(),false,'One tap starts recording without a dialog');
  await page.waitForFunction(()=>storyVideo.local?.recorder.state==='recording'&&running);
  // Let the encoder run for the real 8 story seconds / 2x = 4 seconds.
  // Do not fake completion by jumping the movie clock ahead.
  const clip=await download;
  assert.match(clip.suggestedFilename(),/^gate-of-dawn-ep1-shots-2\.(mp4|webm)$/);
  const bytes=await readFile(await clip.path());assert.ok(bytes.length>1000);
  const mime=clip.suggestedFilename().endsWith('.mp4')?'video/mp4':'video/webm';
  const result=await page.evaluate(async({encoded,mime})=>{
    const bytes=Uint8Array.from(atob(encoded),char=>char.charCodeAt(0));
    const url=URL.createObjectURL(new Blob([bytes],{type:mime})),video=document.createElement('video');
    video.muted=true;video.playsInline=true;video.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px';document.body.append(video);
    try{
      await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Selected video did not decode')),10000);
        video.onerror=()=>{clearTimeout(timer);reject(Error('Invalid selected video'));};
        video.requestVideoFrameCallback(()=>{clearTimeout(timer);resolve();});
        video.src=url;video.play().catch(error=>{clearTimeout(timer);reject(error);});
      });
      // MediaRecorder WebM can initially report an infinite duration.
      // Play to the end so this also checks the actual exported media clock.
      video.playbackRate=4;
      if(!video.ended)await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('Selected video did not reach its end')),10000);
        video.onended=()=>{clearTimeout(timer);resolve();};
        video.onerror=()=>{clearTimeout(timer);reject(Error('Selected video playback failed'));};
      });
      return {width:video.videoWidth,height:video.videoHeight,canvas:window.videoCanvas===canvas,audio:window.videoAudio===battleAudio.capture?.stream,live:window.videoAudio?.getAudioTracks().every(track=>track.readyState==='live')??true,stopped:!running&&!storyVideo.local,seconds:video.currentTime};
    }finally{video.pause();video.removeAttribute('src');video.load();video.remove();URL.revokeObjectURL(url);}
  },{encoded:bytes.toString('base64'),mime});
  const {seconds,...capture}=result;
  assert.deepEqual(capture,{width:1280,height:720,canvas:true,audio:true,live:true,stopped:true});
  assert.ok(seconds>=3.5&&seconds<=6,`Expected a roughly four-second video, got ${seconds}s`);
  assert.equal(await page.locator('#storyVideoOpen').textContent(),'อัดฉากนี้','One-shot take must not leave a stale selection');
  assert.deepEqual(await page.evaluate(()=>storyVideoIndices()),[]);
});


test('shot selection accepts a compact range, updates instantly, and clearing restores ordinary playback', {timeout:30000},async t=>{
  const page=await open(t,{sdk:true});
  await page.locator('#storyVideoSelect').click();
  const field=page.locator('#storyVideoRange');
  await field.fill('2,4-6,๘');await field.press('Enter');
  assert.deepEqual(await page.evaluate(()=>storyVideoIndices()),[1,3,4,5,7]);
  assert.equal(await page.locator('#storyVideoRecord').textContent(),'อัด 5 ฉาก');
  const invalid=await page.evaluate(()=>{try{storyVideoSetSelection('1,99');return false;}catch{return storyVideoIndices().join(',')==='1,3,4,5,7';}});
  assert.ok(invalid);
  await page.locator('#storyVideoClose').click();
  assert.equal(await page.locator('#storyVideoOpen').textContent(),'อัด 5 ฉาก');
  await page.locator('#storyVideoSelect').click();
  await page.locator('#storyVideoClear').click();
  await page.locator('#storyVideoClose').click();
  assert.deepEqual(await page.evaluate(()=>({enabled:storyVideo.enabled,selected:storyVideoIndices()})),{enabled:false,selected:[]});
  const controls=await page.evaluate(()=>{window.SimVerse.version=10;refreshStudioControls();const controls=filmRegistration.scene.controls.filter(c=>c.id.startsWith('shotVideo'));const input=controls.find(c=>c.id==='shotVideoSelection');input.apply('2,4-6');return {ids:controls.map(c=>c.id),value:input.read(),selected:storyVideoIndices(),enabled:storyVideo.enabled};});
  assert.deepEqual(controls,{ids:['shotVideoOnly','shotVideoToggle','shotVideoSelection','shotVideoSummary','shotVideoClear'],value:'2,4-6',selected:[1,3,4,5],enabled:true});
});


test('direct shot number and next-take range stay independent without opening any dialog', {timeout:30000},async t=>{
  const page=await open(t,{viewport:{width:844,height:390},sdk:true});
  const jump=page.locator('#storyShotNumber'),selection=page.locator('#storyVideoInline');
  await jump.fill('12');await jump.press('Enter');
  assert.equal(await page.evaluate(()=>storyPlayer.film.shotIndex),11);
  await selection.fill('2,5-8,12');
  assert.deepEqual(await page.evaluate(()=>({shot:storyPlayer.film.shotIndex,selected:storyVideoIndices(),active:storyVideo.active})),{shot:11,selected:[1,4,5,6,7,11],active:false});
  assert.equal(await page.locator('#storyVideoOpen').textContent(),'อัด 6 ฉาก');
  await selection.fill('2,999');
  assert.equal(await page.locator('#storyVideoOpen').isDisabled(),true);
  await selection.fill('2,5-8,12');await jump.fill('36');await jump.press('Enter');
  assert.equal(await page.evaluate(()=>storyPlayer.film.shotIndex),35);
  assert.equal(await page.locator('#storyVideoDialog').isVisible(),false);
  assert.deepEqual(await page.evaluate(()=>storyVideoIndices()),[1,4,5,6,7,11]);
  await page.locator('#storyVideoSelect').click();
  await page.getByRole('button',{name:'ดูฉาก 7',exact:true}).click();
  assert.equal(await page.evaluate(()=>storyPlayer.film.shotIndex),6);
  assert.deepEqual(await page.evaluate(()=>storyVideoIndices()),[1,4,5,6,7,11]);
  await page.evaluate(()=>{filmRegistration.recording.prepareRestart();});
  assert.deepEqual(await page.evaluate(()=>({shot:storyPlayer.film.shotIndex,active:storyVideo.active})),{shot:1,active:true});
});

for(const noGL of [false,true])test('Still Alive keeps physical scenes throughout its twelve episodes · '+(noGL?'Canvas':'WebGL'), {timeout:noGL?180000:60000},async t=>{
    const page=await open(t,{sdk:true,noGL,viewport:{width:390,height:844}});
    const report=await page.evaluate(()=>{
      selectWorkspace('still-alive-ep01');setResolution('720x1280');seekStoryFilm(2.5);
      const f=storyPlayer.frame,metric=storyPlayer.stage?.metrics||null;
      // The front-lit, upright portrait replaces the black storyboard canvas.
      const c=ctx.getImageData(canvas.width*.5,canvas.height*.4,1,1).data;
      const first={shot:f.shot.number,set:f.setId,board:!!f.board,pixel:c[0]+c[1]+c[2],mode:storyPlayer.fallback,metric};
      seekStoryFilm(16.55);
      const voicePhase=storyPlayer.frame;
      const cue=voicePhase.subtitle.text,who=voicePhase.actors.filter(a=>a.speaking).map(a=>a.name);
      const staged=[];
      for(const index of [1,2,3]){
        const scene=storyPlayer.film.shots[index],line=scene.moments.find(x=>x.subtitle).subtitle;
        seekStoryFilm(line.start+.15);
        const frame=storyPlayer.frame;
        staged.push({shot:frame.shot.number,board:!!frame.board,set:frame.setId,
          voice:frame.subtitle.speaker,talkers:frame.actors.filter(a=>a.speaking).map(a=>a.name)});
      }
      const other=storyPlayer.film.shots[4].start+.1;
      seekStoryFilm(other);
      const finale={board:!!storyPlayer.frame.board,set:storyPlayer.frame.setId};
      selectWorkspace('still-alive-ep02');seekStoryFilm(8);
      const river={board:!!storyPlayer.frame.board,set:storyPlayer.frame.setId};
      seekStoryFilm(storyPlayer.film.shots[1].start+.1);
      const bay={board:!!storyPlayer.frame.board,set:storyPlayer.frame.setId};
      seekStoryFilm(storyPlayer.film.shots[2].start+.1);
      const home={board:!!storyPlayer.frame.board,set:storyPlayer.frame.setId};
      seekStoryFilm(storyPlayer.film.shots[3].start+.1);
      const tail={board:!!storyPlayer.frame.board,shot:storyPlayer.frame.shot.number};
      selectWorkspace('still-alive-ep03');seekStoryFilm(7.12);
      const estate={stage:storyPlayer.frame.setId,board:!!storyPlayer.frame.board,talker:storyPlayer.frame.actors.find(a=>a.speaking)?.name};
      seekStoryFilm(storyPlayer.film.shots[1].start+.1);
      estate.next=storyPlayer.frame.setId;
      seekStoryFilm(storyPlayer.film.shots[2].start+.1);
      estate.afterHall=storyPlayer.frame.setId;
      seekStoryFilm(storyPlayer.film.shots[3].start+.1);
      estate.lodging=storyPlayer.frame.setId;
      selectWorkspace('still-alive-ep05');
      const nextEpisode=storyPlayer.film.shots.map(s=>{seekStoryFilm(s.start+.26);return storyPlayer.frame.setId;});
      selectWorkspace('still-alive-ep06');
      const memoryEpisode=storyPlayer.film.shots.map(s=>{seekStoryFilm(s.start+.30);return storyPlayer.frame.setId;});
      selectWorkspace('still-alive-ep07');
      const governanceEpisode=storyPlayer.film.shots.map(s=>{seekStoryFilm(s.start+.31);return storyPlayer.frame.setId;});
      selectWorkspace('still-alive-ep08');
      const clipEpisode=storyPlayer.film.shots.map(s=>{seekStoryFilm(s.start+.28);return storyPlayer.frame.setId;});
      seekStoryFilm(7.55);
      const quotedScene={set:storyPlayer.frame.setId,voice:storyPlayer.frame.actors.find(a=>a.speaking)?.id};
      selectWorkspace('still-alive-ep09');
      const witnessEpisode=storyPlayer.film.shots.map(s=>{seekStoryFilm(s.start+.32);return storyPlayer.frame.setId;});
      selectWorkspace('still-alive-ep10');
      const accountabilityEpisode=storyPlayer.film.shots.map(s=>{seekStoryFilm(s.start+.34);return storyPlayer.frame.setId;});
      selectWorkspace('still-alive-ep11');
      const namingEpisode=storyPlayer.film.shots.map(s=>{seekStoryFilm(s.start+.36);return storyPlayer.frame.setId;});
      selectWorkspace('still-alive-ep12');
      const finaleEpisode=storyPlayer.film.shots.map(s=>{seekStoryFilm(s.start+.37);return storyPlayer.frame.setId;});
      selectWorkspace('gate-of-dawn');seekStoryFilm(6.1);
      return {first,tail,river,bay,home,finale,estate,staged,cue,who,nextEpisode,memoryEpisode,governanceEpisode,clipEpisode,quotedScene,witnessEpisode,accountabilityEpisode,namingEpisode,finaleEpisode,city:storyPlayer.frame.actors.length,cityStage:storyPlayer.stage?.metrics||null};
    });
    assert.equal(report.first.shot,1);assert.equal(report.first.set,'drama-funeral');
    assert.equal(report.first.board,false);assert.ok(report.first.pixel>70);assert.equal(report.first.mode,noGL);
    if(!noGL){
      assert.ok(report.first.metric.staticVertices<36000);
      assert.ok(report.cityStage.staticVertices>report.first.metric.staticVertices);
    }
    assert.equal(report.cue,'ธีร... ทำไมมาลาถึงยืนอยู่ข้างคุณ');assert.deepEqual(report.who,['ลดา']);
    assert.deepEqual(report.staged,[
      {shot:2,board:false,set:'drama-funeral',voice:'มาลา',talkers:['มาลา']},
      {shot:3,board:false,set:'drama-funeral',voice:'มาลา',talkers:['มาลา']},
      {shot:4,board:false,set:'drama-temple-road',voice:'ลุงเสริม',talkers:['ลุงเสริม']}
    ]);
    assert.deepEqual(report.nextEpisode,['drama-dressing-room','drama-office-parking','drama-perfume-hall','drama-lodging','drama-dressing-room']);
    assert.deepEqual(report.memoryEpisode,['drama-greenhouse','drama-greenhouse','drama-perfume-archive','drama-private-hall']);
    assert.deepEqual(report.governanceEpisode,['drama-inheritance-office','drama-office-hall','drama-perfume-archive','drama-company-stairs']);
    assert.deepEqual(report.clipEpisode,['drama-bangkok-cafe','drama-flower-shop','drama-perfume-archive','drama-office','drama-family-house']);
    assert.deepEqual(report.quotedScene,{set:'drama-funeral',voice:'teera'});
    assert.deepEqual(report.witnessEpisode,['drama-inheritance-office','drama-perfume-archive','drama-lift-hall','drama-office-parking','drama-greenhouse']);
    assert.deepEqual(report.accountabilityEpisode,['drama-dressing-room','drama-rear-garden','drama-perfume-archive','drama-office-hall']);
    assert.deepEqual(report.namingEpisode,['drama-inheritance-office','drama-office-hall','drama-family-house','drama-staff-lounge','drama-inheritance-office']);
    assert.deepEqual(report.finaleEpisode,['drama-inheritance-office','drama-inheritance-office','drama-office-hall','drama-perfume-archive','drama-morning-bank','drama-staff-lounge','drama-temple-empty']);
    assert.deepEqual(report.finale,{board:false,set:'drama-office'});
    assert.deepEqual(report.river,{board:false,set:'drama-river-bank'});
    assert.deepEqual(report.bay,{board:false,set:'drama-emergency'});
    assert.deepEqual(report.home,{board:false,set:'drama-family-house'});
    assert.deepEqual(report.tail,{board:false,shot:4});
    assert.deepEqual(report.estate,{stage:'drama-inheritance-office',board:false,talker:'ผู้จัดการมรดก',next:'drama-office-hall',afterHall:'drama-bangkok-cafe',lodging:'drama-lodging'});assert.ok(report.city>10);
    await page.close();
});

test('five-second cinema controls preserve play or pause, clamp at the edges and lock during capture',{timeout:30000},async t=>{
  const page=await open(t,{sdk:true,viewport:{width:320,height:568}});
  const result=await page.evaluate(()=>{
    const record=()=>[storyPlayer.film.time,running];
    seekStoryFilm(8);setPaused(false);
    $('storyForwardFive').click();const forward=record();
    $('storyBackFive').click();const back=record();
    seekStoryFilm(2);setPaused(false);$('storyBackFive').click();const start=record();
    seekStoryFilm(20);$('storyForwardFive').click();const paused=record();
    seekStoryFilm(storyPlayer.film.duration-2);setPaused(false);$('storyForwardFive').click();const end=record();
    seekStoryFilm(8);setStoryReferenceMode(true);$('storyBackFive').click();const shotEdge=record();
    setStoryReferenceMode(false);storyVideoSetSelection('2,15');seekStoryFilm(8);
    const selection=storyVideoIndices().slice();
    const sdk=buildStorySceneControls().filter(x=>['storyBackFive','storyForwardFive'].includes(x.id));
    sdk[1].apply();const host=record();
    const before=storyPlayer.film.time;storyVideoBeginTake();updateStoryControls();
    $('storyForwardFive').click();sdk[0].apply();
    const locked=[before===storyPlayer.film.time,$('storyBackFive').disabled,$('storyForwardFive').disabled];
    storyVideoEndTake();
    return {forward,back,start,paused,end,shotEdge,host,selection,lockHost:sdk.every(x=>x.lockDuringRecording),locked};
  });
  assert.deepEqual(result,{forward:[13,true],back:[8,true],start:[0,true],paused:[25,false],end:[336,false],
    shotEdge:[5,false],host:[13,false],selection:[1,14],lockHost:true,locked:[true,true,true]});
  for(const [width,height] of [[320,568],[568,320]]){
    await page.setViewportSize({width,height});
    const box=await page.evaluate(()=>['storyBackFive','storySeek','storyForwardFive'].map(id=>{const r=$(id).getBoundingClientRect();return [r.left,r.right,r.width];}));
    assert.ok(box.every(([l,r,w])=>l>=0&&r<=width&&w>=40),JSON.stringify(box));
  }
});

test('shot recording selection previews the upper-right debug badge without seeking and can hide it',{timeout:30000},async t=>{
  const page=await open(t,{sdk:true});
  const result=await page.evaluate(()=>{
    seekStoryFilm(7.5);
    const draw=drawStoryReference,labels=[];
    drawStoryReference=(...args)=>{labels.push(args[2].shot.number);return draw(...args);};
    const probe=()=>{labels.length=0;renderStoryFilm();return {drawn:labels.slice(),time:storyPlayer.film.time};};
    const normal=probe();
    storyVideoSetSelection('15,29');const selected=probe();
    setStoryShotDebug(false);const hidden=probe();
    const debug=buildStorySceneControls().find(c=>c.id==='storyShotDebug');debug.apply(true);
    const restored=probe();storyVideoBeginTake();const active=probe();
    storyVideoEndTake();storyVideoSetSelection('');const cleared=probe();
    drawStoryReference=draw;
    return {normal,selected,hidden,restored,active,cleared,locked:debug.lockDuringRecording};
  });
  const at=(...drawn)=>({drawn,time:7.5});
  assert.deepEqual(result,{normal:at(),selected:at(2),hidden:at(),restored:at(2),active:at(2),cleared:at(),locked:true});
});

test('shot PNG always has exactly one reference badge with video debug on or off',{timeout:35000},async t=>{
  const page=await open(t,{sdk:true,noGL:true});
  for(const [selected,active,debug,reference,overlay] of [[true,false,true,false,true],[true,false,false,false,false],
    [true,true,true,false,true],[true,true,false,false,false],[false,false,false,true,true],[false,false,true,false,false]]){
    const file=page.waitForEvent('download');
    const evidence=await page.evaluate(({selected,active,debug,reference,overlay})=>{
      storyVideoEndTake();setStoryReferenceMode(false);storyVideoSetSelection(selected?'2,15':'');
      canvas.width=360;canvas.height=640;
      setStoryShotDebug(debug);
      if(reference)setStoryReferenceMode(true);
      const target=reference?storyPlayer.film.shots[storyPlayer.film.shotIndex].start+1.2:9.2;
      seekStoryFilm(target);
      if(active)storyVideoBeginTake();
      const actual=drawStoryReference,draws=[];
      try{
        drawStoryReference=(g,...args)=>{draws.push(g.canvas===canvas?'live':'photo');return actual(g,...args);};
        renderStoryFilm();
        const expected=document.createElement('canvas');expected.width=canvas.width;expected.height=canvas.height;
        const g=expected.getContext('2d',{alpha:false});g.drawImage(canvas,0,0);
        if(!overlay)actual(g,storyPlayer.story,storyPlayer.frame);
        window.expectedBadgePng=g.getImageData(0,0,expected.width,expected.height).data;
        saveStorySnapshot();
      } finally{drawStoryReference=actual;}
      return {draws,time:storyPlayer.film.time};
    },{selected,active,debug,reference,overlay});
    assert.deepEqual(evidence.draws,overlay?['live']:['photo']);
    const saved=await file;
    const bytes=await readFile(await saved.path());
    const exact=await page.evaluate(async encoded=>{
      const bitmap=await createImageBitmap(await (await fetch('data:image/png;base64,'+encoded)).blob());
      const image=document.createElement('canvas');image.width=bitmap.width;image.height=bitmap.height;
      const ctx=image.getContext('2d',{alpha:false});ctx.drawImage(bitmap,0,0);bitmap.close();
      const actual=ctx.getImageData(0,0,image.width,image.height).data;
      return actual.every((byte,i)=>byte===expectedBadgePng[i]);
    },bytes.toString('base64'));
    assert.ok(exact,'downloaded pixels must match the original frame with a single badge');
  }
});

test('episode two plays its bundled Thai narrator with the original speaker in the caption', {timeout:45000},async t=>{
  const page=await open(t);
  await page.locator('#storyPanelToggle').click();
  await page.locator('#storyLibrary').click();
  await page.getByRole('button',{name:/ตอนที่ 2 · เสียงจากโรงย้อม/}).click();
  await page.locator('#storyPlay').click();
  await page.waitForFunction(()=>storyVoice.source?.buffer?.duration>0);
  const playback=await page.evaluate(()=>{
    const samples=storyVoice.source.buffer.getChannelData(0);
    return {audible:samples.some(value=>Math.abs(value)>.015),capture:battleAudio.capture.stream.getAudioTracks().length,
      caption:$('storyAccessibleCaption').textContent};
  });
  assert.ok(playback.audible);assert.equal(playback.capture,1);assert.match(playback.caption,/ผู้บรรยาย/);
  const report=await page.evaluate(async()=>{
    setPaused(true);
    const story=storyPlayer.story,clipList=storyVoice.trackFor(story).clips,ctx=battleAudio.context;
    const quote=story.scenes[0].moments[1].subtitle;
    seekStoryFilm(quote.start+.2);
    const caption=$('storyAccessibleCaption').textContent;
    const script=storyVoiceScript(story);
    let decoded=0;
    for(const clip of clipList){
      const binary=Uint8Array.from(atob(clip.mp3),ch=>ch.charCodeAt(0));
      const audio=await ctx.decodeAudioData(binary.buffer);
      if(audio.duration<=.5||audio.duration>clip.end-clip.start+.1||
        !audio.getChannelData(0).some(value=>Math.abs(value)>.015))throw Error('Invalid narration at '+clip.start);
      decoded++;
    }
    return {decoded,caption,spoken:script.lines.find(line=>line.start===quote.start).speechText,
      voices:[...new Set(script.lines.map(line=>line.actor))]};
  });
  assert.equal(report.decoded,50);assert.match(report.caption,/^มะลิ · แม่ผูกหลวม/);
  assert.match(report.spoken,/^มะลิกระซิบบอกแม่ว่า/);assert.deepEqual(report.voices,['ผู้บรรยาย']);
});

test('WebGL context loss before its event paints Canvas immediately instead of a black recording frame',{timeout:35000},async t=>{
  const page=await open(t);
  const result=await page.evaluate(()=>{
    seekStoryFilm(52);
    const stage=storyPlayer.stage,gl=stage?.canvas?.getContext('webgl2'),ext=gl?.getExtension('WEBGL_lose_context');
    if(!ext||storyPlayer.fallback)return {supported:false};
    ext.loseContext();
    // Same JavaScript turn: webglcontextlost has not been dispatched yet.
    const lost=gl.isContextLost(),ready=stage.ready;
    renderStoryFilm();
    const pixels=ctx.getImageData(Math.floor(canvas.width*.2),Math.floor(canvas.height*.2),Math.floor(canvas.width*.6),Math.floor(canvas.height*.55)).data;
    let painted=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]+pixels[i+1]+pixels[i+2]>60)painted++;
    return {supported:true,lost,ready,fallback:storyPlayer.fallback,painted:painted/(pixels.length/4),time:storyPlayer.film.time};
  });
  if(!result.supported){t.skip('WebGL2 context loss unavailable on this browser');return;}
  assert.equal(result.lost,true);assert.equal(result.ready,false);assert.equal(result.fallback,true);assert.ok(result.painted>.6,JSON.stringify(result));assert.equal(result.time,52);
});
