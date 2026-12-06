import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// Optional compatibility test against the *actual* Studio runtime source.
// SIMVERSE_BRIDGE_FILE=/path/to/SimVerse/src/runtime/frame-bridge.js node --test tests/host-bridge.test.mjs
// Studio source is deliberately not copied into this game repository.
const bridgeFile = process.env.SIMVERSE_BRIDGE_FILE;
const gameDirectory = fileURLToPath(new URL('../game/', import.meta.url));

function playwright() {
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch (error) {
    if (!process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES) throw error;
    return require(join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, 'playwright'));
  }
}

async function inlineGame(bridge, origin, captureModule) {
  let html = await readFile(join(gameDirectory, 'index.html'), 'utf8');
  for (const match of [...html.matchAll(/<link\b[^>]*href="([^"]+)"[^>]*>/g)]) {
    const css = await readFile(resolve(gameDirectory, match[1]), 'utf8');
    html = html.replace(match[0], () => `<style>${css}</style>`);
  }
  for (const match of [...html.matchAll(/<script\s+src="([^"]+)"[^>]*><\/script>/g)]) {
    const script = await readFile(resolve(gameDirectory, match[1]), 'utf8');
    html = html.replace(match[0], () => `<script>${script.replace(/<\/script/gi, '<\\/script')}</script>`);
  }
  const config = JSON.stringify({ session: 'mass-battle-test', parentOrigin: origin, deferMedia: false });
  // Asset transport and WebCodecs aren't used by this self-contained package.
  // Native MediaRecorder stop is supplied explicitly; the bridge itself is unmodified.
  // Bundle the actual Studio scaler alongside its bridge, as the host does.
  // Older Studio sources have no scaler dependency and retain native capture.
  const captureSource = captureModule.replace(/^export /gm, '');
  const boot = `${captureSource}\n${bridge}\nboot(${config}, () => { throw Error('Unexpected asset fetch'); }, recorder => { recorder.stop(); return () => {}; }, () => { throw Error('Unexpected WebCodecs export'); }, ${captureModule ? 'createCaptureCanvas' : 'undefined'});`;
  return html.replace('<head>', () => `<head><script>${boot.replace(/<\/script/gi, '<\\/script')}</script>`);
}

test('actual Studio bridge switches between exact army placement and film controls and records restart/current-scene lifecycles in an opaque iframe', {
  skip: !bridgeFile,
  timeout: 90000
}, async t => {
  const bridge = await readFile(bridgeFile, 'utf8');
  const captureFile = resolve(dirname(bridgeFile), '../recording/capture-canvas.js');
  const requiresScaler = bridge.includes('createCaptureCanvas');
  const captureModule = requiresScaler && existsSync(captureFile) ? await readFile(captureFile, 'utf8') : '';
  assert.ok(captureModule || !requiresScaler,
    'The selected Studio bridge requires its adjacent recording/capture-canvas.js module');
  const version = Number(bridge.match(/version:\s*['"](\d+)['"]/)?.[1]);
  assert.ok(version >= 9, 'Audio-ready Studio SDK v9 or later is required');
  const server = createServer((request, response) => {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end('<!doctype html><html><head><title>Story film SDK compatibility</title></head><body style="margin:0"><iframe id="game-frame" sandbox="allow-scripts allow-downloads" allow="autoplay" style="border:0;width:100vw;height:100vh"></iframe></body></html>');
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (existsSync('/usr/lib/chromium/chromium') ? '/usr/lib/chromium/chromium' : undefined);
  const browser = await playwright().chromium.launch({ headless: true, args: ['--enable-unsafe-swiftshader'], ...(executablePath ? { executablePath } : {}) });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1080, height: 800 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(origin);
  const html = await inlineGame(bridge, origin, captureModule);
  await page.evaluate(source => {
    window.bridgeMessages = [];
    addEventListener('message', event => {
      if (event.source === document.querySelector('iframe').contentWindow && event.data?.source === 'simverse-frame') window.bridgeMessages.push(event.data);
    });
    document.querySelector('iframe').srcdoc = source;
  }, html);
  await page.waitForFunction(() => bridgeMessages.some(message => message.type === 'scene' && message.controls.some(control => control.id === 'workspace')));
  const frame = page.frames().find(frame => frame.parentFrame());
  assert.ok(frame);
  const send = payload => page.evaluate(payload => {
    document.querySelector('iframe').contentWindow.postMessage({ source: 'simverse-studio', session: 'mass-battle-test', ...payload }, '*');
  }, payload);
  let sequence = 0;
  const command = async (id, value) => {
    const requestId = `test-${++sequence}`;
    await send({ type: 'scene-command', requestId, id, value });
    await page.waitForFunction(requestId => bridgeMessages.some(message => message.type === 'scene-result' && message.requestId === requestId), requestId);
    const result = await page.evaluate(requestId => bridgeMessages.find(message => message.type === 'scene-result' && message.requestId === requestId), requestId);
    assert.equal(result.ok, true, `${id}: ${result.message || 'command failed'}`);
    return result;
  };
  const hostValues = () => page.evaluate(() => Object.fromEntries(
    bridgeMessages.findLast(message => message.type === 'scene').controls.map(control => [control.id, control.value])));
  const waitHostShot = number => page.waitForFunction(number => {
    const controls = bridgeMessages.findLast(message => message.type === 'scene')?.controls;
    return controls?.find(control => control.id === 'chapter')?.value === number;
  }, number);
  await send({type:'host-ui',enabled:true});
  await frame.waitForFunction(()=>document.body.classList.contains('studio-hosted'));
  await command('workspace','battle');
  const battleControls = await page.evaluate(() => bridgeMessages.findLast(message => message.type === 'scene').controls);
  assert.ok(battleControls.length <= 96, 'The complete battle editor and live monitor fit the SDK control budget');
  for (const id of ['battleStatus', 'battleTiming', 'liveCounts', 'battleActivity', 'battleObjective', 'filmStatus', 'result']) {
    const status = battleControls.find(control => control.id === id);
    assert.equal(status?.kind, 'status', 'Actual SDK exposes battle information ' + id);
    assert.equal(typeof status.value, 'string');
  }
  await command('clear',null); await command('team','0'); await command('unit','1');
  await command('amount',10); await command('deploy',null);
  await frame.locator('#game').click({position:{x:300,y:250}});
  assert.deepEqual(await frame.evaluate(()=>[...sim.count]),[10,0]);
  await command('team','1'); await command('amount',7);
  await frame.locator('#game').click({position:{x:520,y:260}});
  assert.deepEqual(await frame.evaluate(()=>[...sim.count]),[10,7]);
  await command('undo',null);
  assert.deepEqual(await frame.evaluate(()=>[...sim.count]),[10,0]);
  await command('workspace','films');
  await command('workspace','series-gate-of-dawn');
  await command('workspace','gate-of-dawn');
  const initial = await frame.evaluate(() => ({
    count: storyPlayer.frame.actors.length, time: storyPlayer.film.time,
    actors: JSON.stringify(storyPlayer.frame.actors), stream: battleAudio.capture.stream.id
  }));
  assert.ok(initial.count > 20);
  assert.equal(initial.time, 0);
  const controls = await page.evaluate(() => bridgeMessages.find(message =>
    message.type === 'scene' && message.controls.some(control => control.id === 'storyStatus')).controls);
  const ids = controls.map(control => control.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length <= 96);
  for (const id of ['start', 'pause', 'restart', 'chapter', 'storyTime', 'storyCamera', 'storyActor',
    'storyAction', 'storyActionDuration', 'storyAddCue', 'storyCaptions', 'resolution', 'audioStatus',
    'shotPosition', 'shotTiming', 'shotCast', 'shotActivity', 'shotPrevious', 'shotReplay', 'shotNext']) {
    assert.ok(ids.includes(id), 'Actual SDK exposes story control ' + id);
  }
  assert.ok(!ids.some(id => /^(?:army|preset|generate|deploy|formation|view3D)/.test(id)),
    'The film host surface shows controls for the selected film');
  assert.ok(!ids.includes('storyTitles'), 'Scene numbers are control information, not a burn-in title option');
  const shotControl = controls.find(control => control.id === 'chapter');
  assert.deepEqual([shotControl.kind, shotControl.min, shotControl.max, shotControl.step, shotControl.input],
    ['number', 1, 36, 1, 'keypad'], 'All 36 shots remain reachable despite the host select-option limit');
  assert.equal((await hostValues()).chapter, 1);

  await send({ type: 'host-ui', enabled: true });
  await frame.waitForFunction(() => document.body.classList.contains('studio-hosted'));
  assert.equal(await frame.locator('#storyTop').isVisible(), false);
  for (const resolution of ['1080x1920', '1080x1080', '1280x720']) {
    await command('resolution', resolution);
    assert.deepEqual(await frame.evaluate(() => [canvas.width, canvas.height]), resolution.split('x').map(Number));
    assert.deepEqual(await frame.evaluate(() => [storyPlayer.film.time, JSON.stringify(storyPlayer.frame.actors), battleAudio.capture.stream.id]),
      [initial.time, initial.actors, initial.stream]);
  }
  await command('quality', 'low');
  await command('speed', '2');
  await command('chapter', 36);
  assert.deepEqual(await frame.evaluate(() => [storyPlayer.film.time, storyPlayer.frame.shotIndex]), [322, 35]);
  assert.equal((await hostValues()).chapter, 36);
  await command('shotPrevious', null);
  assert.deepEqual(await frame.evaluate(() => [storyPlayer.film.time, storyPlayer.frame.shotIndex]), [318, 34]);
  await command('shotNext', null);
  assert.deepEqual(await frame.evaluate(() => [storyPlayer.film.time, storyPlayer.frame.shotIndex]), [322, 35]);
  await command('chapter', 4);
  assert.deepEqual(await frame.evaluate(() => [storyPlayer.film.time, storyPlayer.frame.shotIndex]), [23, 3]);
  const familyShot = await hostValues();
  assert.ok(familyShot.shotPosition && familyShot.shotTiming && familyShot.shotCast && familyShot.shotActivity,
    'A paused seek immediately publishes the scene, timing, visible cast and action');
  assert.match(familyShot.shotCast, /มะลิ/);
  await command('storyTime', 26);
  await command('shotReplay', null);
  assert.equal(await frame.evaluate(() => storyPlayer.film.time), 23);
  // Host status must follow ordinary playback without another control command.
  await command('storyTime', 4.8);
  await command('start', null);
  await waitHostShot(2);
  await command('pause', true);
  assert.equal(await frame.evaluate(() => storyPlayer.frame.shotIndex), 1);
  await command('storyTime', 32);
  await command('storyActor', 'queen');
  await command('storyCamera', 'follow');
  await frame.waitForFunction(() => storyPlayer.frame.camera.label.includes('ติดตาม'));
  assert.equal(await frame.evaluate(() => storyPlayer.actor), 'queen');
  await command('storyCamera', 'overview');
  await frame.waitForFunction(() => storyPlayer.frame.camera.label.includes('มุมกว้าง'));
  await command('storyCamera', 'scripted');
  await command('storyAction', 'wave');
  await command('storyActionDuration', 3);
  await command('storyAddCue', null);
  await command('storyTime', 33);
  assert.equal(await frame.evaluate(() => storyDirectionFrame().actors.find(actor => actor.id === 'queen').action), 'wave');
  await command('storyClearCues', null);
  assert.equal(await frame.evaluate(() => storyPlayer.cues.length), 0);
  await command('storyCaptions', false);
  assert.equal(await frame.evaluate(() => storyPlayer.captions), false);
  await command('storyCaptions', true);
  await command('pause', true);
  const beforeHostToggle = await frame.evaluate(() => storyPlayer.film.time);
  await send({ type: 'host-ui', enabled: false });
  await frame.waitForFunction(() => !document.body.classList.contains('studio-hosted'));
  assert.equal(await frame.evaluate(() => storyPlayer.film.time), beforeHostToggle);
  assert.equal(await frame.locator('#storyTop').isVisible(), true);
  await send({ type: 'host-ui', enabled: true });
  await frame.waitForFunction(() => document.body.classList.contains('studio-hosted'));

  // Real user activation inside the opaque game frame; no autoplay bypass flag.
  await frame.locator('#game').click({ position: { x: 30, y: 30 } });
  await frame.waitForFunction(() => battleAudio.context.state === 'running');
  await command('restart', null);
  await frame.evaluate(() => recordingPrepare());
  const prepared = await frame.evaluate(() => ({ prepared: recordingPrepared, running,
    time: storyPlayer.film.time, scene: storyPlayer.film.sceneIndex, shot: storyPlayer.frame.shotIndex }));
  assert.deepEqual(prepared, { prepared: true, running: false, time: 0, scene: 0, shot: 0 });
  await page.waitForTimeout(180);
  assert.deepEqual(await frame.evaluate(() => ({ prepared: recordingPrepared, running,
    time: storyPlayer.film.time, scene: storyPlayer.film.sceneIndex, shot: storyPlayer.frame.shotIndex })), prepared);
  await waitHostShot(1);

  const waitState = async (runId, state) => {
    await page.waitForFunction(({ runId, state }) => bridgeMessages.some(message => message.runId === runId &&
      (message.type === 'error' || message.type === 'state' && message.state === state)), { runId, state });
    const problems = await page.evaluate(runId => bridgeMessages.filter(message => message.runId === runId &&
      message.type === 'error').map(message => message.message), runId);
    assert.deepEqual(problems, [], `Recorder ${runId} must reach ${state} without errors`);
  };
  const record = async (runId, mode, resolution = 0) => {
    await send({ type: 'start', runId, mode, resume: true, audio: true, fps: 24, limit: 5, videoBitsPerSecond: 2000000, resolution });
    await waitState(runId, 'recording');
  };
  const finish = async runId => {
    await page.waitForTimeout(300);
    await send({ type: 'stop', runId });
    await waitState(runId, 'idle');
    const result = await page.evaluate(runId => {
      const messages = bridgeMessages.filter(message => message.runId === runId);
      const clip = messages.find(message => message.type === 'clip');
      return { bytes: clip?.blob?.size || 0, mime: clip?.blob?.type || '', errors: messages.filter(message => message.type === 'error').map(message => message.message) };
    }, runId);
    assert.deepEqual(result.errors, []);
    assert.ok(result.bytes > 0, 'Native recorder should return a nonempty video');
    assert.match(result.mime, /^video\/(webm|mp4)/);
  };
  // Cancelling a prepared restart then recording the current scene launches once.
  await record('prepared-current', 'current');
  await frame.waitForFunction(() => storyPlayer.film.time > .05);
  assert.equal(await frame.evaluate(() => recordingPrepared), false);
  await finish('prepared-current');
  await command('pause', true);
  await command('speed', '1');
  await command('storyTime', 22.5);
  const beforeResume = await frame.evaluate(() => ({ time: storyPlayer.film.time,
    count: storyPlayer.frame.actors.length, scene: storyPlayer.film.sceneIndex }));
  await record('resume-current', 'current');
  const resumed = await frame.evaluate(() => ({ time: storyPlayer.film.time,
    count: storyPlayer.frame.actors.length, scene: storyPlayer.film.sceneIndex }));
  assert.equal(resumed.count, beforeResume.count);
  assert.ok(resumed.time >= beforeResume.time, 'Current-scene recording must not return to the opening');
  assert.ok(resumed.scene===beforeResume.scene||resumed.scene===beforeResume.scene+1);
  // The encoder crosses the market-to-family cut while the inspector stays live
  // in the host controls, outside the captured game canvas.
  await waitHostShot(4);
  assert.match((await hostValues()).shotCast, /มะลิ/);
  await finish('resume-current');
  await record('restart-scene', 'restart');
  assert.ok(await frame.evaluate(() => storyPlayer.film.time < 5), 'Restart recording begins in the opening shot');
  assert.equal(await frame.evaluate(() => storyPlayer.film.sceneIndex), 0);
  assert.equal(await frame.evaluate(() => recordingPrepared), false);
  await waitHostShot(1);
  await finish('restart-scene');
  assert.equal(await frame.evaluate(() => battleAudio.capture.stream.id), initial.stream);
  await command('pause', true);
  const paused = await frame.evaluate(() => ({ time: storyPlayer.film.time,
    camera: JSON.stringify(storyPlayer.frame.camera), actors: JSON.stringify(storyPlayer.frame.actors) }));
  await command('resolution', '1080x1920');
  assert.deepEqual(await frame.evaluate(() => ({ time: storyPlayer.film.time,
    camera: JSON.stringify(storyPlayer.frame.camera), actors: JSON.stringify(storyPlayer.frame.actors) })), paused);
  await frame.locator('#game').hover();
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(100);
  assert.equal(await frame.evaluate(() => JSON.stringify(storyPlayer.frame.camera)), paused.camera,
    'Wheel input does not disturb the authored recording camera');
  if (captureModule) {
    // Sample the escort in a lit scene, away from a scene transition.
    await command('storyTime', 242);
    const sourceSize = await frame.evaluate(() => [canvas.width, canvas.height]);
    await record('scaled-portrait', 'current', 480);
    await finish('scaled-portrait');
    assert.deepEqual(await frame.evaluate(() => [canvas.width, canvas.height]), sourceSize,
      'Choosing an output resolution must preserve the actual game canvas');
    const encoded = await page.evaluate(async () => {
      const clip = bridgeMessages.find(message => message.runId === 'scaled-portrait' && message.type === 'clip');
      const video = document.createElement('video'), url = URL.createObjectURL(clip.blob);
      video.muted = true; video.playsInline = true;
      video.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;pointer-events:none';
      document.body.append(video);
      try {
        // loadeddata can precede a frame that drawImage can read. Wait for
        // presentation, as the actual clip preview does when playing video.
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(Error('Scaled clip did not decode')), 10000);
          video.requestVideoFrameCallback(() => { clearTimeout(timer); resolve(); });
          video.onerror = () => { clearTimeout(timer); reject(Error('Scaled clip is invalid')); };
          video.src = url;
          video.play().catch(error => { clearTimeout(timer); reject(error); });
        });
        video.pause();
        const sample = document.createElement('canvas');
        sample.width = 32; sample.height = 32;
        const context = sample.getContext('2d');
        context.drawImage(video, 0, 0, 32, 32);
        const pixels = context.getImageData(0, 0, 32, 32).data;
        let visiblePixels = 0;
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 60) visiblePixels++;
        return { width: video.videoWidth, height: video.videoHeight, visiblePixels };
      } finally {
        video.pause(); video.removeAttribute('src'); video.load(); video.remove(); URL.revokeObjectURL(url);
      }
    });
    assert.deepEqual([encoded.width, encoded.height], [480, 854], 'Scaled portrait capture has the selected encoded dimensions');
    assert.ok(encoded.visiblePixels > 512, `The scaled file must contain the rendered film, not an empty frame (${encoded.visiblePixels}/1024 visible samples)`);
    await command('pause', true);
  }
  assert.equal(await frame.evaluate(() => captureClean), false);
  await send({ type: 'host-ui', enabled: false });
  await frame.waitForFunction(() => !document.body.classList.contains('studio-hosted'));
  assert.equal(await frame.evaluate(() => captureClean), false);
  assert.equal(await frame.evaluate(() => running), false);
  assert.equal(await frame.locator('#storyControls').isVisible(), true);
  assert.equal(await frame.locator('#storyShotMonitor').isVisible(), true, 'Returning controls needs no extra clean-view escape after recording');
  await command('workspace','gate-of-dawn-12');
  await command('chapter',4);
  assert.equal(await frame.evaluate(()=>storyPlayer.frame.board.location),'ปลายแผงเครื่องปั้น');
  assert.equal((await hostValues()).chapter,4);
  await command('storyReference',true);
  const download=page.waitForEvent('download');
  await command('storySnapshot',null);
  assert.match((await download).suggestedFilename(),/^gate-of-dawn-12-ep12-shot04-\d+ms\.png$/);
  await command('restart',null);
  assert.equal(await frame.evaluate(()=>storyPlayer.film.time===storyPlayer.frame.shot.start && storyPlayer.frame.shot.number===4),true);
  await command('storyReference',false);
  await command('restart',null);
  assert.equal(await frame.evaluate(()=>storyPlayer.film.time),0);
  if(version>=10){
    await command('workspace','gate-of-dawn');
    await command('resolution','1280x720');
    await command('chapter',2);await command('shotVideoOnly',null);
    await command('chapter',4);await command('shotVideoToggle',true);
    assert.equal(await frame.evaluate(()=>storyVideo.enabled && storyPlayer.film.shotIndex===3),true);
    await command('shotVideoSelection','2,4');
    assert.deepEqual(await frame.evaluate(()=>storyVideoIndices()),[1,3]);
    await record('selected-shot-auto','restart',captureModule?480:0);
    await page.waitForTimeout(400);
    await frame.evaluate(()=>updateStoryLoop(performance.now(),.1,10000));
    // Deliberately do not send Stop. The real SDK must finish the active encoder.
    await waitState('selected-shot-auto','idle');
    const result=await page.evaluate(()=>{
      const messages=bridgeMessages.filter(m=>m.runId==='selected-shot-auto');
      const clip=messages.find(m=>m.type==='clip');
      const idle=messages.find(m=>m.type==='state'&&m.state==='idle');
      return {bytes:clip?.blob?.size||0,mime:clip?.blob?.type||'',elapsed:idle?.elapsed};
    });
    assert.ok(result.bytes>1000);assert.match(result.mime,/^video\/(webm|mp4)/);
    assert.ok(result.elapsed<4500,'SDK completion must stop before the five-second safety limit');
    assert.deepEqual(await frame.evaluate(()=>({done:storyVideo.done,shot:storyPlayer.film.shotIndex,running,local:!!storyVideo.local})),{done:true,shot:3,running:false,local:false});
    await command('shotVideoClear',null);
  }
  assert.deepEqual(errors, []);
  t.diagnostic('Actual Studio bridge accepted film schemas, opaque iframe commands, trusted activation, native restart/current-scene capture, and scaled portrait video where supported. Device speakers and exported-video listening were not certified.');
});
