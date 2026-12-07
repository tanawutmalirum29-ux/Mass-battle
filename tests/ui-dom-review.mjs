import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const require=createRequire(import.meta.url);
function dependency(name){
  try{return require(name);}catch(error){
    if(!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES)throw error;
    return require(join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,name));
  }
}
const {JSDOM}=dependency('jsdom'),{createCanvas}=dependency('@napi-rs/canvas');
const root=fileURLToPath(new URL('../',import.meta.url));
const html=fs.readFileSync(root+'game/index.html','utf8');
const dom=new JSDOM(html,{url:'https://mass-battle.test/game/',runScripts:'outside-only',pretendToBeVisual:true});
const window=dom.window,context=dom.getInternalVMContext();
window.requestAnimationFrame=()=>1;window.cancelAnimationFrame=()=>{};
window.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
window.HTMLElement.prototype.scrollIntoView=function(){};
window.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
window.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new window.Event('close'));};
const surfaces=new WeakMap();
window.HTMLCanvasElement.prototype.getContext=function(type){
  if(type!=='2d')return null;
  let record=surfaces.get(this);
  if(!record){const canvas=createCanvas(this.width,this.height),ctx=canvas.getContext('2d');
    const draw=ctx.drawImage.bind(ctx);ctx.drawImage=(source,...args)=>{if(source instanceof window.HTMLCanvasElement)source.getContext('2d');return draw(surfaces.get(source)?.canvas||source,...args);};
    record={canvas,ctx};surfaces.set(this,record);
  }
  if(record.canvas.width!==this.width)record.canvas.width=this.width;
  if(record.canvas.height!==this.height)record.canvas.height=this.height;
  return record.ctx;
};
for(const [,name] of html.matchAll(/<script src="([^"]+)"/g)){
  if(name==='js/boot.js')continue;
  vm.runInContext(fs.readFileSync(root+'game/'+name,'utf8'),context,{filename:name});
}
// Exercise real workspace/controls and caption drawing; geometry is audited by
// the parent task separately. A colour surface avoids a slow software rerender
// for every control event in this DOM-only harness.
vm.runInContext("drawFilmPicture=(frame,target,w,h)=>{target.fillStyle='#123';target.fillRect(0,0,w,h);};",context);
vm.runInContext(fs.readFileSync(root+'game/js/boot.js','utf8'),context,{filename:'boot.js'});
const run=code=>vm.runInContext(code,context),$=id=>window.document.getElementById(id);
run("selectWorkspace('series-still-alive')");
assert.equal($('filmChoices').children.length,12);
assert.ok(!$('seriesChoices').textContent.includes('พรีวิวบท'));
run("selectWorkspace('still-alive-ep01')");
assert.equal($('storyVoiceToggle').disabled,true);
assert.match($('storyVoiceToggle').textContent,/ยังไม่มี/);
assert.equal($('storyTab1').hidden,false);
assert.equal($('storyTab2').hidden,true);
assert.match(window.document.querySelector('.story-shot-note').textContent,/ครบทุกฉาก/);
run('seekStoryFilm(8);stepStoryFrame(1)');
assert.equal($('storyFrameTime').textContent,'0:08.033');
assert.equal(run('running'),false);
run('stepStoryFrame(-1)');assert.equal(run('storyPlayer.film.time'),8);
$('storyVolume').value='35';$('storyVolume').dispatchEvent(new window.Event('input'));
assert.equal(run('battleAudio.volume'),.35);assert.equal($('storyVolumeValue').textContent,'35%');
run('seekStoryFilm(20)');
assert.ok($('storyAccessibleCaption').textContent.length>0);
run("selectWorkspace('series-still-alive')");
assert.match(window.document.querySelector('[data-film="still-alive-ep01"] .menu-resume').textContent,/0:20/);
run("selectWorkspace('still-alive-ep02')");
run('seekStoryFilm(storyPlayer.story.duration)');assert.equal($('storyNextEpisode').hidden,false);
$('storyNextEpisode').click();assert.equal(run('storyPlayer.story.id'),'still-alive-ep03');
run("selectWorkspace('still-alive-ep12');seekStoryFilm(storyPlayer.story.duration)");
assert.equal($('storyNextEpisode').hidden,true);
run("selectWorkspace('gate-of-dawn');seekStoryFilm(9.01)");
window.dispatchEvent(new window.KeyboardEvent('keydown',{key:'.',bubbles:true}));
assert.equal(run('storyPlayer.film.time'),271/30);
$('storyShotNumber').dispatchEvent(new window.KeyboardEvent('keydown',{key:'.',bubbles:true}));
assert.equal(run('storyPlayer.film.time'),271/30,'typing cannot advance the film');
run('recordingPrepared=true;stepStoryFrame(1)');assert.equal(run('storyPlayer.film.time'),271/30);
assert.ok(run("['storyFramePrevious','storyFrameNext','storyVoiceEnabled'].every(id=>buildStorySceneControls().find(control=>control.id===id)?.lockDuringRecording===true)"),'Studio frame and voice changes stay locked during capture');
run('recordingPrepared=false');
// Portrait frames keep actual modern metadata but strip authored world contacts.
run("selectWorkspace('still-alive-ep01');storyPlayer.stage={render:frame=>{window.portraitFrames.push(frame);return true;},canvas:document.createElement('canvas')};window.portraitFrames=[];drawStoryPortraits();");
assert.ok(window.portraitFrames.length>=3);
for(const f of window.portraitFrames){assert.equal(f.portrait,true);assert.equal(f.actors[0].moving,false);assert.equal(f.actors[0].contacts,null);}
assert.ok(window.portraitFrames.find(f=>f.actors[0].id==='lada').actors[0].facialGeometry);
const portraitCount=window.portraitFrames.length;
let sampledSceneStates=0;const setIds=new Set(),formats=['1920x1080','1080x1920','1080x1080'];
for(const id of run('filmLibrary.map(entry=>entry.story.id)')){
  run('selectWorkspace('+JSON.stringify(id)+')');
  assert.equal($('storyChapters').children.length,run('storyPlayer.film.shots.length'));
  assert.match($('playingTitle').textContent,new RegExp('ตอนที่ '+run('storyPlayer.story.episode')));
  assert.equal($('storyVoiceToggle').disabled,id!=='gate-of-dawn-2');
  assert.equal($('storyVoiceClear').disabled,true);
  if(id==='gate-of-dawn-2'){
    assert.match($('storyVoiceState').textContent,/เสียงผู้บรรยายไทย/);
    $('storyVoiceToggle').click();assert.equal($('storyVoiceToggle').getAttribute('aria-pressed'),'false');
    $('storyVoiceToggle').click();assert.equal($('storyVoiceToggle').getAttribute('aria-pressed'),'true');
  }
  for(const resolution of formats){
    run('setResolution('+JSON.stringify(resolution)+')');
    assert.equal($('storyResolution').value,resolution);
    assert.equal(run('canvas.width+"x"+canvas.height'),resolution);
  }
  for(const shot of run('storyPlayer.film.shots'))for(const time of [shot.start,(shot.start+shot.end)/2,shot.end-.001]){
    const frame=run('storyPlayer.film.sample('+time+')');
    assert.ok(!frame.board&&frame.camera,'rendered scene state in '+id+' at '+time);
    assert.ok(frame.camera.eye.every(Number.isFinite)&&frame.camera.target.every(Number.isFinite));
    setIds.add(frame.setId||'city');sampledSceneStates++;
  }
  if(run('storyPlayer.story.illustratedShots>=storyPlayer.film.shots.length'))assert.match(window.document.querySelector('.story-shot-note').textContent,/ครบทุกฉาก/);
}
const report={verification:'DOM behavior only; no browser layout or GPU verification',filmCount:run('filmLibrary.length'),scenarios:['24 episode controls','honest voice readiness','read-only cast tabs','30 fps stepping','keyboard input exclusion','master volume','accessible captions','resume progress','next episode','recording locks','portrait metadata','landscape portrait square settings','all scene state boundaries'],portraitCount,sampledSceneStates,setIds:[...setIds],progressStored:Object.keys(JSON.parse(window.localStorage.getItem('mass-battle-film-progress-v1'))).length};
console.log(JSON.stringify(report,null,2));
dom.window.close();
