import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const integration = readFileSync(new URL('../game/js/integration.js', import.meta.url), 'utf8');

function fixture(version = '9') {
  const elements = new Map();
  const selectOptions = {
    speed: ['0.5', '1', '2', '4'], resolution: ['1920x1080', '1080x1920', '1080x1080'],
    formation0: ['balanced', 'wall'], formation1: ['balanced', 'wall'],
    order0: ['auto', 'hold'], order1: ['auto', 'hold'], cameraStyle: ['cinematic', 'wide', 'close'],
    amount: ['1', '10', '100'], shape: ['block', 'line'], quality: ['auto', 'high', 'low'],
    theme: ['grass', 'sand', 'snow'], introLength: ['3', '5', '8']
  };
  for (const [id, values] of Object.entries(selectOptions)) elements.set(id, {
    value: values[0], options: values.map(value => ({ value, textContent: value })), onchange() {}, click() {}
  });
  const element = id => {
    if (!elements.has(id)) elements.set(id, { value: '0', textContent: '', disabled: false, click() {}, querySelectorAll: () => [] });
    return elements.get(id);
  };
  const registrations = [], classes = new Set();
  const audioContext = { state: 'suspended' }, stream = { getAudioTracks: () => [{ enabled: true, readyState: 'live' }] };
  const s = {
    window: { SimVerse: { version, register: value => registrations.push(value) } },
    document: { body: { classList: { toggle(name, value) { value ? classes.add(name) : classes.delete(name); } } } },
    $: element, canvas: {}, menuPage:null, filmMode:false, filmLibrary:[], selectWorkspace(){},
    TYPES: Array.from({ length: 6 }, (_, i) => ({ name: 'Unit ' + i, role: 'Role ' + i })), MAX: 10000,
    sim: { count: [10, 10], initial: [10, 10], winner: null, time: 17.5, damageNumbers: false, shots: { n: 0 } },
    running: false, started: false, introEnabled: true, introDuration: 5, intro: null, acc: 0, last: 0,
    captureClean: false, speed: 1, seed: 42, selectedTeam: 0, selectedType: 1, cameraStyle: 'cinematic',
    auto: false, panMode: false, hud: true, damageNumbers: false, quality: 'auto', theme: 'grass', outroEnabled: true,
    battleAudio: { context: audioContext, capture: { stream }, status: () => 'แตะสนามเพื่อเปิดเสียง' },
    fmt: value => String(value), renderCount: 0, resets: 0, preparedIntros: 0,
    updateButtons() {}, updateArmyTotal() {}, generateArmies() {}, previewIntro() {}, flushArmyEdit() {},
    placementAmount:1,armyCounts:()=>[Array(6).fill(0),Array(6).fill(0)],
    deploymentLocked:()=>s.started||s.running||s.sim.winner!==null,
    armyEditLocked:()=>s.deploymentLocked(),editArmyCount(){},setPlacementAmount(){},armPlacement(){return true;},
    setCaptureClean(value) { s.captureClean = value; },
    setCameraStyle(value) { s.cameraStyle = value; },
    setIntro(value) { s.introEnabled = value; },
    setResolution(value) { element('resolution').value = value; },
    render() { s.renderCount++; },
    resetWorld() {
      s.resets++; s.running = s.started = false; s.intro = null; s.sim.time = 0;
      s.sim.winner = null; s.captureClean = false;
      vm.runInContext('recordingPrepared = false', ctx);
    },
    prepareIntro() { s.preparedIntros++; s.intro = { t: 0, duration: s.introDuration }; },
    canContinueBattle() {
      return s.sim.winner === null && ((s.sim.count[0] > 0 && s.sim.count[1] > 0) || (s.started && s.sim.shots.n > 0));
    },
    setPaused(value) {
      const canRun = !value && s.canContinueBattle();
      if (canRun && !s.started && !s.intro && s.introEnabled) s.prepareIntro();
      s.running = Boolean(canRun);
      if (canRun) { s.started = true; vm.runInContext('recordingPrepared = false', ctx); }
    },
    start() { s.setPaused(s.running); }
  };
  const ctx = vm.createContext(s);
  vm.runInContext(integration, ctx);
  return { s, ctx, registrations, classes, audioContext, stream, eval: code => vm.runInContext(code, ctx) };
}

function validDescriptor(control) {
  assert.match(control.id, /^[a-zA-Z][a-zA-Z0-9_-]{0,39}$/);
  assert.ok(control.label.length > 0 && control.label.length <= 80);
  assert.ok(control.group.length > 0 && control.group.length <= 40);
  if (control.kind === 'status') {
    assert.equal(typeof control.read(), 'string'); assert.ok(control.read().length <= 240);
    assert.equal(control.apply, undefined);
  } else {
    assert.equal(typeof control.apply, 'function');
    assert.notEqual(control.apply.constructor.name, 'AsyncFunction');
  }
  if (control.kind === 'select') {
    assert.ok(control.options.length > 0 && control.options.length <= 20);
    assert.equal(new Set(control.options.map(option => option.value)).size, control.options.length);
    assert.ok(control.options.every(option => option.label.length > 0 && option.label.length <= 80 && option.value.length > 0 && option.value.length <= 80));
    assert.ok(control.options.some(option => option.value === control.read()));
  }
  if (control.kind === 'number') {
    assert.ok(Number.isFinite(control.read()) && control.read() >= control.min && control.read() <= control.max);
    assert.ok(control.max > control.min && control.step > 0 && control.step <= control.max - control.min);
  }
  if (control.kind === 'boolean') assert.equal(typeof control.read(), 'boolean');
}

test('SDK v9 registers stable canvas, actual context and stream once, with valid complete controls', () => {
  const f = fixture();
  f.eval('register(); register()');
  assert.equal(f.registrations.length, 1);
  const r = f.registrations[0];
  assert.equal(r.canvas, f.s.canvas); assert.equal(r.audioContext, f.audioContext); assert.equal(r.audioStream, f.stream);
  assert.ok(r.scene.controls.length <= 96 && r.scene.controls.length > 50);
  assert.equal(new Set(r.scene.controls.map(c => c.id)).size, r.scene.controls.length);
  r.scene.controls.forEach(validDescriptor);
  assert.ok(!r.scene.controls.some(c => c.id === 'sound'));
  assert.ok(r.scene.controls.some(c => c.id === 'audioStatus' && c.kind === 'status'));
  const seed = r.scene.controls.find(c => c.id === 'seed');
  assert.throws(() => seed.apply(NaN));
  assert.throws(() => r.scene.controls.find(c => c.id === 'resolution').apply('bad'));
  seed.apply(123.9); assert.equal(f.s.seed, 123); assert.equal(f.registrations.length, 1);
});

test('hosted UI negotiation changes visibility only and restores standalone controls', () => {
  const f = fixture(); f.eval('register()');
  const hosted = f.registrations[0].scene.setHostedUI;
  f.s.running = true; f.s.started = true; f.s.intro = { t: 2.3, duration: 5 };
  const intro = f.s.intro, sim = f.s.sim;
  hosted(true); hosted(true);
  assert.ok(f.classes.has('studio-hosted'));
  assert.equal(f.s.running, true); assert.equal(f.s.intro, intro); assert.equal(f.s.sim, sim);
  assert.equal(f.s.resets, 0); assert.equal(f.s.captureClean, false);
  hosted(false); assert.ok(!f.classes.has('studio-hosted'));
  assert.equal(f.registrations.length, 1);
});

test('restart prepares a frozen initial frame; cancel then resume consumes prepared intro once', () => {
  const f = fixture(); f.eval('register()');
  const lifecycle = f.registrations[0].recording;
  assert.equal(lifecycle.prepareRestart(), undefined);
  assert.equal(f.s.running, false); assert.equal(f.s.sim.time, 0); assert.equal(f.s.intro.t, 0);
  assert.equal(f.eval('recordingPrepared'), true); assert.equal(f.s.renderCount, 1);
  assert.equal(f.s.preparedIntros, 1);
  assert.equal(lifecycle.launch(), undefined);
  assert.equal(f.s.running, true); assert.equal(f.eval('recordingPrepared'), false);
  f.s.intro.t = 2.4; f.s.running = false;
  lifecycle.launch(); assert.equal(f.s.intro.t, 2.4); assert.equal(f.s.preparedIntros, 1);
  assert.equal(f.s.resets, 1);
});

test('recording preparation and launch preserve the explicit clean-view choice', () => {
  for (const clean of [false, true]) {
    const f = fixture(); f.eval('register()');
    const lifecycle = f.registrations[0].recording;
    f.s.captureClean = clean;
    lifecycle.prepareRestart();
    assert.equal(f.s.captureClean, clean, 'Preparing a restart must not choose a different UI layout');
    lifecycle.launch();
    assert.equal(f.s.captureClean, clean, 'Starting the encoder must not hide or reopen creator controls');
    f.s.setPaused(true);
    lifecycle.launch();
    assert.equal(f.s.captureClean, clean, 'Current-scene recording preserves the same view choice');
  }
});

test('battle monitor describes current forces, activity, objective, camera and result without changing state', () => {
  const f = fixture(); f.eval('register()');
  const controls = f.registrations[0].scene.controls;
  const read = id => controls.find(control => control.id === id).read();
  assert.match(read('battleActivity'), /พร้อม 20 หน่วย/);
  assert.equal(read('liveCounts'), 'น้ำเงิน 10/10 · แดง 10/10');
  assert.match(read('battleObjective'), /กำลังอีกฝ่าย/);
  assert.match(read('filmStatus'), /2D/);
  f.s.started = f.s.running = true; f.s.sim.time = 65.9;
  f.s.sim.count = [8, 7]; f.s.sim.shots.n = 3;
  assert.match(read('battleTiming'), /1:05/);
  assert.match(read('battleActivity'), /โจมตีระยะไกล.*3/);
  f.s.sim.lastHit = 65;
  assert.match(read('battleActivity'), /กำลังปะทะ/);
  f.s.running = false;
  assert.match(read('battleActivity'), /^หยุดพัก/);
  f.s.sim.story = {rings:1,channeling:true,progress:.5,spawned:240,config:{timeLimit:120,total:2000}};
  assert.match(read('battleActivity'), /วงที่ 2 · 50%/);
  assert.match(read('battleObjective'), /คุ้มกันจอมเวท.*1\/3.*240\/2000/);
  assert.match(read('battleTiming'), /เหลือ 0:54/);
  f.s.sim.winner = 0; f.s.sim.reason = 'GateSealed';
  assert.match(read('result'), /ปิดประตูสำเร็จ.*8\/10.*7\/10/);
  assert.equal(f.s.sim.time, 65.9); assert.equal(f.s.resets, 0);
  assert.equal(f.s.running, false); assert.equal(f.s.renderCount, 0);
});

test('current-scene launch preserves battle progress and does not restart a finished battle', () => {
  const f = fixture(); f.eval('register()');
  const lifecycle = f.registrations[0].recording;
  f.s.started = true; f.s.sim.time = 31.7; f.s.intro = null;
  lifecycle.launch(); assert.equal(f.s.sim.time, 31.7); assert.equal(f.s.resets, 0); assert.equal(f.s.intro, null);
  f.s.sim.winner = 0; f.s.running = false;
  lifecycle.launch(); assert.equal(f.s.running, false); assert.equal(f.s.sim.winner, 0); assert.equal(f.s.resets, 0);
});

test('restart without intro starts only at launch and rejects a missing army', () => {
  const f = fixture(); f.s.introEnabled = false; f.eval('register()');
  const lifecycle = f.registrations[0].recording;
  lifecycle.prepareRestart(); assert.equal(f.s.running, false); assert.equal(f.s.intro, null);
  lifecycle.launch(); assert.equal(f.s.running, true); assert.equal(f.s.intro, null);
  f.s.sim.count[1] = 0;
  assert.throws(() => lifecycle.prepareRestart(), /ทั้งสองฝ่าย/);
  assert.equal(f.s.running, false); assert.equal(f.eval('recordingPrepared'), false);
});

test('SDK v7 receives hosted controls, older SDK uses bounded fallback and standalone needs no SDK', () => {
  const v7 = fixture('7'); v7.eval('register()'); assert.equal(typeof v7.registrations[0].scene.setHostedUI, 'function');
  const old = fixture('6'); old.eval('register()');
  assert.ok(old.registrations[0].scene.controls.length <= 24);
  assert.ok(old.registrations[0].scene.controls.every(c => c.kind !== 'status'));
  assert.equal(old.registrations[0].scene.setHostedUI, undefined);
  const standalone = fixture(); standalone.s.window.SimVerse = undefined;
  standalone.eval('register()'); assert.equal(standalone.registrations.length, 0);
});


test('hosted resume remains available after an army dies while projectiles are still in flight', () => {
  const f = fixture(); f.eval('register()');
  const registration = f.registrations[0];
  const start = registration.scene.controls.find(control => control.id === 'start');
  f.s.started = true; f.s.sim.count[0] = 0; f.s.sim.shots.n = 2;
  f.s.sim.time = 42.3; f.s.intro = null;
  assert.equal(start.disabled(), false);
  start.apply();
  assert.equal(f.s.running, true);
  assert.equal(f.s.sim.time, 42.3);
  f.s.setPaused(true);
  registration.recording.launch();
  assert.equal(f.s.running, true, 'current-scene recording resumes pending projectiles');
  assert.equal(f.s.resets, 0);
  f.s.sim.shots.n = 0;
  assert.equal(start.disabled(), true, 'an unresolved empty battlefield cannot be started');
  f.s.sim.winner = 1;
  assert.equal(start.disabled(), false, 'a finished battle keeps its restart action');
});
