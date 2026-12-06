import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve, join, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
let playwright;
try { playwright = require('playwright'); }
catch (error) {
  if (!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES) throw error;
  playwright = require(join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, 'playwright'));
}
let server, browser, base;
before(async () => {
  server = createServer(async (request, response) => {
    try {
      const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
      const filename = resolve(root, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
      if (!filename.startsWith(root) || !(await stat(filename)).isFile()) throw Error('Not found');
      const type = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript' }[extname(filename)] || 'text/plain';
      response.writeHead(200, { 'Content-Type': type });
      response.end(await readFile(filename));
    } catch { response.writeHead(404); response.end('Not found'); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await playwright.chromium.launch({ headless: true, args:['--enable-unsafe-swiftshader'],
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {})
  });
});
after(async () => { await browser?.close(); await new Promise(resolve => server?.close(resolve)); });

async function open(t, viewport = { width: 1280, height: 800 }, touch = false) {
  const context = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch });
  t.after(() => context.close());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, [], 'No uncaught browser errors'));
  await page.goto(base + '/game/');
  await page.getByRole('button',{name:/จัดทัพและสู้รบ/}).click();
  await page.waitForFunction(() => typeof sim !== 'undefined' && sim.n === 200);
  return page;
}

test('standalone builder, pause, canvas reframe and clean view preserve a live scene', { timeout: 30000 }, async t => {
  const page = await open(t);
  await page.locator('#togglePanel').click();
  await page.locator('#army0_1').fill('-1');
  assert.equal(await page.locator('#generate').isDisabled(), true);
  for (let team = 0; team < 2; team++) for (let kind = 0; kind < 6; kind++) await page.locator(`#army${team}_${kind}`).fill('0');
  await page.locator('#army0_4').fill('2');
  await page.locator('#army1_0').fill('40');
  assert.equal(await page.locator('#generate').isEnabled(), true);
  await page.locator('#generate').click();
  assert.deepEqual(await page.evaluate(() => sim.count), [2, 40]);
  await page.locator('#quickCamera').click();
  await page.locator('#introToggle').click();
  await page.locator('#theme').selectOption('snow');
  await page.locator('#quality').selectOption('high');
  await page.locator('#hud').click();
  await page.locator('#togglePanel').click();
  await page.locator('#start').click();
  await page.waitForFunction(() => sim.time > .15);
  await page.locator('#start').click();
  const state = await page.evaluate(() => {
    window.testCanvas = canvas;
    return { time: sim.time, n: sim.n, seed: sim.seed, x: cam.x, y: cam.y, stream: battleAudio.capture?.stream.id };
  });
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => sim.time), state.time);
  await page.locator('#quickCamera').click();
  for (const resolution of ['1080x1920', '1080x1080', '1920x1080']) {
    await page.locator('#resolution').selectOption(resolution);
    assert.deepEqual(await page.evaluate(() => ({ time: sim.time, n: sim.n, seed: sim.seed, x: cam.x, y: cam.y, stream: battleAudio.capture?.stream.id })), state);
    assert.equal(await page.evaluate(() => canvas === testCanvas), true);
  }
  await page.evaluate(() => setCaptureClean(true));
  assert.equal(await page.locator('#exitClean').isVisible(), true);
  const zoom = await page.evaluate(() => cam.z);
  await page.locator('#game').hover();
  await page.mouse.wheel(0, -200);
  await page.waitForFunction(z => cam.z > z, zoom);
  await page.locator('#exitClean').click();
  assert.equal(await page.evaluate(() => running), false);
  assert.equal(await page.locator('#tools').isVisible(), true);
});

test('portrait touch placement maps to the displayed battlefield and can be undone', { timeout: 15000 }, async t => {
  const page = await open(t, { width: 390, height: 844 }, true);
  await page.locator('#togglePanel').click();
  await page.locator('#editorTab1').click();
  await page.locator('#amount').fill('1');
  await page.locator('#blue').click();
  await page.locator('#unit2').click();
  await page.locator('#togglePanel').click();
  const before = await page.evaluate(() => ({ n: sim.n, x: cam.x, y: cam.y }));
  const box = await page.locator('#game').boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  const placed = await page.evaluate(() => ({ n: sim.n, x: sim.x[sim.n-1], y: sim.y[sim.n-1], type: sim.type[sim.n-1], team: sim.team[sim.n-1] }));
  assert.equal(placed.n, before.n + 1);
  assert.equal(placed.type, 2);
  assert.equal(placed.team, 0);
  assert.ok(Math.abs(placed.x - before.x) < 3 && Math.abs(placed.y - before.y) < 3);
  await page.locator('#togglePanel').click();
  await page.locator('#undo').click();
  assert.equal(await page.evaluate(() => sim.n), before.n);
});

test('battle recording keeps the chosen editor and live monitor visible outside the captured canvas', { timeout: 30000 }, async t => {
  const page = await open(t, { width: 768, height: 1024 }, true);
  await page.locator('#togglePanel').click();
  const report = await page.evaluate(async () => {
    setIntro(false);
    const originalCanvas = canvas, originalAudio = battleAudio.capture.stream;
    const visible = id => $(id).getBoundingClientRect().height > 0 && getComputedStyle($(id)).display !== 'none';
    recordingPrepare();
    const prepared = {clean:captureClean, panel:visible('panel'), monitor:visible('battleMonitor'), running, time:sim.time};
    const video = canvas.captureStream(15), chunks = [];
    const recorder = new MediaRecorder(new MediaStream([...video.getVideoTracks(), ...originalAudio.getAudioTracks()]));
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    const stopped = new Promise(resolve => recorder.onstop = resolve);
    const ready = new Promise(resolve => recorder.onstart = resolve);
    recorder.start(); await ready; recordingLaunch();
    await new Promise(resolve => setTimeout(resolve, 450));
    const recording = {clean:captureClean, panel:visible('panel'), monitor:visible('battleMonitor'), time:sim.time,
      activity:$('battleMonitor_activity').textContent,
      monitorOutside: $('battleMonitor').getBoundingClientRect().top >= $('stage').getBoundingClientRect().bottom};
    recorder.stop(); await stopped; setPaused(true);
    video.getVideoTracks().forEach(track => track.stop());
    const preserved = originalCanvas === canvas && originalAudio === battleAudio.capture.stream && originalAudio.getAudioTracks().every(track => track.readyState === 'live');
    setCaptureClean(true); recordingPrepare(); recordingLaunch(); setPaused(true);
    return {prepared, recording, preserved, bytes:new Blob(chunks).size, explicitClean:captureClean};
  });
  assert.deepEqual(report.prepared, {clean:false,panel:true,monitor:true,running:false,time:0});
  assert.equal(report.recording.clean, false); assert.equal(report.recording.panel, true); assert.equal(report.recording.monitor, true);
  assert.ok(report.recording.time > 0); assert.ok(report.recording.activity.length > 0); assert.equal(report.recording.monitorOutside, true);
  assert.equal(report.preserved, true); assert.ok(report.bytes > 1000); assert.equal(report.explicitClean, true);
  await page.locator('#exitClean').click();
  assert.equal(await page.locator('#panel').isVisible(), true);
  assert.equal(await page.locator('#battleMonitor').isVisible(), true);
  await page.locator('#togglePanel').click();
  await page.evaluate(() => { recordingPrepare(); recordingLaunch(); setPaused(true); });
  assert.equal(await page.locator('#panel').isVisible(), false, 'An explicitly collapsed editor stays collapsed');
  assert.equal(await page.locator('#battleMonitor').isVisible(), true, 'Scene information is available with the editor collapsed');
});

test('controls remain reachable on phone, tablet, square and short landscape viewports', { timeout: 30000 }, async t => {
  for (const [width, height] of [[320, 640], [768, 1024], [900, 900], [844, 390]]) {
    const page = await open(t, { width, height }, true);
    await page.locator('#togglePanel').click();
    for (let tab = 0; tab < 4; tab++) {
      await page.locator('#editorTab' + tab).click();
      const metrics = await page.evaluate(() => ({ width: innerWidth, scroll: document.body.scrollWidth, stage: $('stage').clientHeight, tools: $('tools').getBoundingClientRect().bottom }));
      assert.ok(metrics.scroll <= metrics.width + 1, `${width}x${height} must not overflow horizontally`);
      assert.ok(metrics.stage > 60, `${width}x${height} must retain a battlefield`);
      assert.ok(metrics.tools <= height + 1, 'Primary actions must remain on screen');
    }
    await page.locator('#editorTab0').click();
    const button = await page.locator('#generate').boundingBox();
    assert.ok(button.y >= 0 && button.y + button.height < height, 'Generate stays reachable outside scrolling form');
    await page.close();
  }
});

test('a paused final volley can resume and finish instead of locking the battle', { timeout: 15000 }, async t => {
  const page = await open(t);
  const outcome = await page.evaluate(() => {
    setIntro(false); resetWorld();
    started = true;
    for (let i = 0; i < sim.n; i++) { sim.alive[i] = i === 0 ? 1 : 0; }
    sim.count[0] = 1; sim.count[1] = 0;
    const shot = sim.shots.add(), a = sim.shots.a;
    a.sx[shot] = a.x[shot] = sim.x[0] + 80;
    a.sy[shot] = a.y[shot] = sim.y[0];
    a.tx[shot] = sim.x[0]; a.ty[shot] = sim.y[0];
    a.age[shot] = 0; a.dur[shot] = .25; a.team[shot] = 1; a.kind[shot] = 1; a.dmg[shot] = 500;
    sim.rebuild(); setPaused(true); updateButtons();
    return { disabled: $('start').disabled, time: sim.time };
  });
  assert.equal(outcome.disabled, false);
  await page.locator('#start').click();
  await page.waitForFunction(() => sim.winner !== null);
  assert.equal(await page.evaluate(() => sim.winner), 2);
});

test('10,000-unit battlefield renders and advances with finite state', { timeout: 20000 }, async t => {
  const page = await open(t);
  await page.evaluate(() => { preset(4); setIntro(false); start(); });
  await page.waitForFunction(() => sim.tick >= 12);
  const result = await page.evaluate(() => {
    setPaused(true); render(1);
    return { n: sim.n, finite: [...sim.x.subarray(0,sim.n), ...sim.y.subarray(0,sim.n)].every(Number.isFinite), live: sim.count[0]+sim.count[1], drawn: ctx.getImageData(canvas.width / 2, canvas.height / 2, 1, 1).data[3] };
  });
  assert.equal(result.n, 10000);
  assert.equal(result.finite, true);
  assert.ok(result.live > 0);
  assert.equal(result.drawn, 255);
});

test('single-file build opens offline with no runtime network dependencies', { timeout: 15000 }, async t => {
  const context = await browser.newContext({ offline: true });
  t.after(() => context.close());
  const errors = [], network = [];
  const archiveURL = 'http://localhost/downloaded-game.html';
  context.on('page', tab => tab.on('pageerror', error => errors.push(error.message)));
  context.on('request', request => {
    const archiveNavigation = request.isNavigationRequest() && request.url() === archiveURL;
    if (/^https?:/.test(request.url()) && !archiveNavigation) network.push(request.url());
  });
  const manifest = JSON.parse(await readFile(join(root, 'simverse.game.json'), 'utf8'));
  const path = join(root, 'dist', `Mass-Battle-SimVerse-v${manifest.version}.html`);
  let page = await context.newPage();
  try {
    await page.goto(pathToFileURL(path).href);
  } catch (error) {
    // Some managed browsers block all file: navigation. Serve only the
    // original document bytes to a fresh tab; the network remains offline.
    if (!String(error).includes('ERR_BLOCKED_BY_ADMINISTRATOR')) throw error;
    await page.close();
    page = await context.newPage();
    const body = await readFile(path);
    await page.route(archiveURL, route => route.fulfill({ contentType: 'text/html; charset=utf-8', body }), { times: 1 });
    await page.goto(archiveURL);
  }
  await page.locator('#openLibrary').click();
  await page.getByRole('button', { name: /ประตูแห่งรุ่งอรุณ.*12 ตอน/ }).click();
  await page.getByRole('button', { name: /ตอนที่ 1 · ชามใบบิ่น/ }).click();
  await page.locator('#storyPlay').click();
  await page.waitForFunction(() => storyPlayer.film.time > .1);
  assert.deepEqual(errors, []);
  assert.deepEqual(network, []);
});


test('3D optional renderer shares simulation state, selects camera and returns to 2D', {timeout: 45000}, async t => {
  const page=await open(t,{width:960,height:680});
  await page.evaluate(() => setIntro(false));
  const before=await page.evaluate(() => ({n:sim.n,counts:[...sim.count],seed:sim.seed}));
  const outcome=await page.evaluate(() => {
    const canvasBefore=canvas;
    setDisplayMode('3d');
    if(displayMode!=='3d')return {fallback:true};
    setView3D('side');render(1);
    const side=battle3D.view;
    setView3D('ground');render(1);
    setView3D('follow');render(1);
    const target=battle3D.selected;
    const frame=battle3D.canvas.width>0&&battle3D.canvas.height>0;
    const selected=target>=0&&sim.alive[target]===1;
    const sameCanvas=canvas===canvasBefore;
    setDisplayMode('2d');render(1);
    return {fallback:false,side,target,frame,selected,sameCanvas,mode:displayMode,
      count:[...sim.count],n:sim.n,seed:sim.seed};
  });
  const webgl2 = await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'));
  assert.equal(outcome.fallback, !webgl2, '3D must run when WebGL2 is available');
  if(!outcome.fallback){
    assert.equal(outcome.side,'side');
    assert.equal(outcome.frame,true);
    assert.equal(outcome.selected,true);
    assert.equal(outcome.sameCanvas,true);
    assert.equal(outcome.mode,'2d');
    assert.deepEqual(outcome.count,before.counts);
    assert.equal(outcome.n,before.n);
    assert.equal(outcome.seed,before.seed);
  }
  assert.equal(await page.evaluate(() => canvas.getContext('2d')!==null),true);
});


test('3D auto camera survives manual orbit/zoom/pan and reframes after idle', {timeout:45000},async t=>{
  const page=await open(t,{width:870,height:1100});
  const result=await page.evaluate(()=>{
    setIntro(false);setDisplayMode('3d');
    if(displayMode!=='3d')return {fallback:true};
    setView3D('director');setAutoCamera(true);
    battle3D.updateCamera(performance.now());
    battle3D.orbit(150,24);battle3D.zoom(1.28);battle3D.panBy(18,-10);
    const held={view:battle3D.view,auto:auto&&battle3D.auto,manualUntil:battle3D.manualUntil,
      yaw:battle3D.aimYaw};
    battle3D.manualUntil=performance.now()-1;
    battle3D.updateCamera(performance.now()+100);
    const resumed={view:battle3D.view,auto:auto&&battle3D.auto,yaw:battle3D.aimYaw,shot:battle3D.shot};
    setDisplayMode('2d');
    return {held,resumed,mode:displayMode,fallback:false};
  });
  if(result.fallback){
    const support=await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'));
    assert.equal(support,false,'3D must be available if WebGL2 is supported');
    return;
  }
  assert.equal(result.held.view,'director');
  assert.equal(result.held.auto,true);
  assert.equal(result.resumed.auto,true);
  assert.equal(result.resumed.view,'director');
  assert.notEqual(result.held.yaw,result.resumed.yaw,'auto re-acquires its shot after gesture');
  assert.equal(result.mode,'2d');
});


test('free 3D camera can walk, turn and fly without being forced to battlefield center', {timeout:45000},async t=>{
 const page=await open(t,{width:430,height:875});
 const result=await page.evaluate(()=>{
   setIntro(false);setResolution('1080x1920');setDisplayMode('3d');
   if(displayMode!=='3d')return {fallback:true};
   const base={n:sim.n,seed:sim.seed,counts:[...sim.count]};
   const binary=$('displayMode').tagName;
   // A rightward phone drag must turn yaw, not tilt pitch, in portrait.
   const drag=cameraDragDelta(0,-65);
   setView3D('walk');battle3D.updateCamera(performance.now());
   const eye=[...battle3D.freeEye],initial=battle3D.vp[12];
   battle3D.moveFree(1,.4,0,.6);
   battle3D.orbit(155,-25);
   battle3D.updateCamera(performance.now()+100);
   // For a camera looking toward +X, the right-hand strafe is -Y.
   battle3D.freeYaw=0;
   const yBefore=55; battle3D.freeEye[1]=yBefore;
   battle3D.moveFree(0,1,0,.3);
   const strafeRightY=battle3D.freeEye[1];
   const moved={eye:[...battle3D.freeEye],yaw:battle3D.freeYaw,view:battle3D.view,
     auto:battle3D.auto,vp:battle3D.vp[12],pose:[...battle3D.lastPose.eye]};
   const padVisible=!$('cameraPad').hidden;
   setView3D('fly');
   const height=battle3D.freeEye[2];
   battle3D.moveFree(0,0,1,.3);
   battle3D.updateCamera(performance.now()+180);
   const flying={height:battle3D.freeEye[2],view:battle3D.view};
   setAutoCamera(true);
   battle3D.updateCamera(performance.now()+220);
   const returned={view:battle3D.view,auto:auto&&battle3D.auto};
   return {fallback:false,binary,drag,base,strafeRightY,after:{n:sim.n,seed:sim.seed,counts:[...sim.count]},
      eye,initial,moved,padVisible,flying,height,returned};
 });
 if(result.fallback){
  assert.equal(await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2')),false);
  return;
 }
 assert.equal(result.binary,'BUTTON','exactly two view choices must use one direct button');
 assert.equal(result.drag.x,65);
 assert.equal(result.drag.y,0);
 assert.ok(result.strafeRightY<55,'D must move toward camera screen-right');
 assert.equal(result.moved.view,'walk');
 assert.equal(result.moved.auto,false);
 assert.ok(Math.hypot(result.moved.eye[0]-result.eye[0],result.moved.eye[1]-result.eye[1])>10);
 assert.notEqual(result.moved.vp,result.initial,'the physical 3D view matrix must change');
 assert.equal(result.padVisible,true);
 assert.equal(result.flying.view,'fly');
 assert.ok(result.flying.height>result.height);
 assert.deepEqual(result.after,result.base,'camera movement must not write battle state');
 assert.equal(result.returned.view,'director');
 assert.equal(result.returned.auto,true);
});


test('recorded canvas text is English in every aspect ratio while Thai game controls stay Thai', {timeout:45000},async t=>{
  const page=await open(t,{width:820,height:1000});
  const result=await page.evaluate(()=>{
    const thai=/[\u0E00-\u0E7F]/;
    const original=ctx.fillText;
    function capture(fn){
      const labels=[];
      ctx.fillText=function(value,...args){
        labels.push(String(value));
        return original.call(this,value,...args);
      };
      try{fn();}finally{ctx.fillText=original;}
      return labels;
    }
    const formats=['1920x1080','1080x1920','1080x1080','1080x1350'];
    const cases=[];
    const controls={
      blue:$('blue').textContent,red:$('red').textContent,
      unit:TYPES[1].name,
      camera:buildSceneControls().find(x=>x.id==='view3D')?.label
    };
    for(const resolution of formats){
      setResolution(resolution);
      if(!prepareIntro(true))throw Error('Cannot prepare the introduction');
      intro.t=intro.duration*.45;
      const introLabels=capture(()=>drawIntro(canvas.width,canvas.height));
      intro=null;
      const videoOrders=['ATTACK','DEFEND','FLANK','ADVANCE','SKIRMISH','CHARGE','MIXED TACTICS'];
      if(!introLabels.some(x=>x==='BLUE ARMY'||x==='BLUE ARMY  ↓'))throw Error(resolution+': missing English blue army intro');
      if(!introLabels.some(x=>x==='RED ARMY'||x==='RED ARMY  ↑'))throw Error(resolution+': missing English red army intro');
      if(!introLabels.some(x=>videoOrders.some(strategy=>x.includes(strategy))))throw Error(resolution+': intro strategy is not translated');
      const hudLabels=capture(()=>drawHud(canvas.width,canvas.height));
      if(!hudLabels.some(x=>x.includes('BLUE'))||!hudLabels.some(x=>x.includes('RED')))throw Error('HUD army names missing');
      if(!hudLabels.some(x=>x.includes('DEPLOYMENT')))throw Error('HUD deployment status missing');
      const winners=[];
      for(const winner of [0,1,2]){
        sim.winner=winner;resultElapsed=2.5;
        const texts=capture(()=>drawResult(canvas.width,canvas.height));
        if(!texts.includes(videoVictoryLabel(winner)))throw Error('Missing English victory '+winner);
        if(!texts.includes('BATTLE OVER'))throw Error('Missing end header');
        if(!texts.some(x=>x.startsWith('TOTAL LOSSES')))throw Error('Missing English total losses');
        winners.push(...texts);
      }
      sim.winner=null;
      const labels=[...introLabels,...hudLabels,...winners];
      cases.push({resolution,captured:labels.length,nonEnglish:labels.filter(x=>thai.test(x))});
    }
    // WebGL draws onto the same recording Canvas. Force the selected 3D
    // soldier into view so the label text, not camera framing, is tested.
    setResolution('1920x1080');
    let overlay3D=null;
    setDisplayMode('3d');
    if(displayMode==='3d'){
      intro=null;sim.winner=null;
      const previousProject=battle3D.project;
      battle3D.selected=0;
      battle3D.project=()=>({x:canvas.width/2,y:canvas.height/2});
      try{
        const labels=capture(()=>drawBattle3D(1));
        overlay3D={labels,expectedTeam:sim.team[0]?'RED':'BLUE',
          expectedUnit:videoUnitName(sim.type[0])};
      }finally{battle3D.project=previousProject;}
      setDisplayMode('2d');
    }
    return {cases,controls,overlay3D,unitNames:[...Array(6)].map((_,i)=>videoUnitName(i))};
  });
  for(const entry of result.cases){
    assert.ok(entry.captured>=25,entry.resolution+' must render real text');
    assert.deepEqual(entry.nonEnglish,[],entry.resolution+' recorded text must contain no Thai glyphs');
  }
  assert.match(result.controls.blue,/น้ำเงิน/);
  assert.match(result.controls.red,/แดง/);
  assert.equal(result.controls.unit,'อัศวิน');
  assert.match(result.controls.camera,/กล้อง/);
  assert.deepEqual(result.unitNames,['Zombie','Knight','Spearman','Archer','Giant','Mage']);
  if(result.overlay3D){
    assert.ok(result.overlay3D.labels.some(x=>x.startsWith(result.overlay3D.expectedTeam+' · '+
      result.overlay3D.expectedUnit)), 'selected soldier label in WebGL view must be English');
    assert.deepEqual(result.overlay3D.labels.filter(x=>/[\u0E00-\u0E7F]/.test(x)),[]);
  }
});

test('every faction and class has a decodable atlas with visible, distinct action frames', {timeout:30000}, async t=>{
  const page=await open(t);
  const report=await page.evaluate(async()=>{
    const result=[];
    const tile=document.createElement('canvas');tile.width=tile.height=120;
    const g=tile.getContext('2d',{willReadFrequently:true});
    for(let k=0;k<TYPES.length;k++){
      const samples=[];
      for(let team=0;team<2;team++){
        const sheet=figureSheet(k,team);await sheet.decode();
        const art=FIGURE_ATLAS[k];
        for(const row of art.frames){
          if(row.length!==FIGURE_DIRECTIONS*6)throw Error('Missing heading for '+k);
          for(let i=0;i<row.length;i+=6){
            if(row[i]<0||row[i+1]<0||row[i+2]<1||row[i+3]<1||
              row[i]+row[i+2]>sheet.naturalWidth||row[i+1]+row[i+3]>sheet.naturalHeight)throw Error('Atlas crop outside sheet');
          }
        }
        const poses=[figureFrame('idle',0),figureFrame('walk',.2),figureFrame('attack',.5),figureFrame('fall',.5)];
        const hashes=poses.map(frame=>{
          const row=art.frames[frame],n=6;
          g.clearRect(0,0,120,120);
          g.drawImage(sheet,row[n],row[n+1],row[n+2],row[n+3],55+row[n+4],80+row[n+5],row[n+2],row[n+3]);
          const pixels=g.getImageData(0,0,120,120).data;
          let hash=0,count=0;
          for(let p=0;p<pixels.length;p+=4)if(pixels[p+3]>64){
            hash=Math.imul(31,hash)+p+pixels[p]*7+pixels[p+1]*3+pixels[p+2]|0;count++;
          }
          if(count<60)throw Error('Empty figure '+k);
          return hash;
        });
        samples.push(hashes);
      }
      result.push(samples);
    }
    return result;
  });
  assert.equal(report.length,6);
  for(const [blue,red] of report){
    assert.equal(new Set(blue).size,4);assert.equal(new Set(red).size,4);
    assert.ok(blue.every((hash,i)=>hash!==red[i]),'both palettes must retain faction colours');
  }
});

test('portrait 3D director opens on a closer tilted shot with both default armies visible', {timeout:45000}, async t=>{
  const page=await open(t,{width:390,height:844},true);
  const report=await page.evaluate(()=>{
    setIntro(false);setResolution('1080x1920');setDisplayMode('3d');
    if(displayMode!=='3d')return {fallback:true};
    setView3D('director');setAutoCamera(true);
    render(1);
    battle3D.manualUntil=0;
    const now=performance.now();
    for(let i=1;i<=100;i++)battle3D.updateCamera(now+i*80);
    const bounds=battleFilmBounds(sim);
    const old=battleFilmPlan(bounds,9/16,'establish',sim,-1,false);
    const visible=[0,0],total=[0,0];
    for(let i=0;i<sim.n;i++)if(sim.alive[i]){
      total[sim.team[i]]++;
      const p=battle3D.project(sim.x[i],sim.y[i],TYPES[sim.type[i]].r*2.15);
      if(p&&p.x>=canvas.width*.03&&p.x<=canvas.width*.97&&
        p.y>=canvas.height*.03&&p.y<=canvas.height*.97)visible[sim.team[i]]++;
    }
    const result={fallback:false,shot:battle3D.shot,pitch:battle3D.pitch,ratio:battle3D.distance/old.distance,visible,total};
    setDisplayMode('2d');return result;
  });
  if(report.fallback){
    assert.equal(await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2')),false);
    return;
  }
  assert.equal(report.shot,'establish');
  assert.ok(Math.abs(report.pitch-1.07)<.005);
  assert.ok(report.ratio<.93&&report.ratio>=.79,'closer than the legacy overhead framing');
  assert.deepEqual(report.total,[100,100]);
  assert.deepEqual(report.visible,report.total,'both complete formations remain in the actual WebGL frame');
});
