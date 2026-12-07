'use strict';

const $ = id => document.getElementById(id),
  canvas = $('game'),
  ctx = canvas.getContext('2d', {
    alpha: false
  });
const sim = new Battle();
const battleAudio = createBattleAudio({canvas});
const portrait = () => canvas.height > canvas.width,
  viewW = () => portrait() ? canvas.height : canvas.width,
  viewH = () => portrait() ? canvas.width : canvas.height;
function worldTransform(z, ox, oy) {
  if (portrait()) ctx.setTransform(0, z, -z, 0, canvas.width - oy, ox);else ctx.setTransform(z, 0, 0, z, ox, oy);
}
function viewTransform() {
  if (portrait()) ctx.setTransform(0, 1, -1, 0, canvas.width, 0);else ctx.setTransform(1, 0, 0, 1, 0, 0);
}
function setResolution(value) {
  if (![...$('resolution').options].some(option => option.value === value)) return;
  const [width, height] = value.split('x').map(Number);
  if (canvas.width === width && canvas.height === height) return;
  const previousView = {width: viewW(), height: viewH()};
  canvas.width = width;
  canvas.height = height;
  $('resolution').value = value;
  // Keep the same world, camera subject, phase and seed when reframing.
  const ratio = Math.min(viewW() / previousView.width, viewH() / previousView.height);
  if (!filmMode) cam.z = clamp(cam.z * ratio, .05, 6);
  if (intro) {
    intro.from.z *= ratio;
    intro.end.z *= ratio;
  }
  cameraCache = null;
  brush = gesture = null;
  pointers.clear();
  for (let team = 0; team < 2; team++) $('formation' + team)?.refreshPreview?.();
  updateButtons();
  render(1);
  notify('เปลี่ยนแนวภาพแล้ว · กองทัพและการรบยังอยู่ต่อเนื่อง');
}

const fmt = n => n.toLocaleString('en-US'),
  colors = ['#60b5ff', '#ff756b'],
  dark = ['#245f9f', '#9f3937'];
const terrain = document.createElement('canvas'),
  stains = document.createElement('canvas');
terrain.width = stains.width = W / 2;
terrain.height = stains.height = H / 2;
const ground = terrain.getContext('2d'),
  ink = stains.getContext('2d');
let auto2DHoldUntil = 0, auto2DReturnPending = false;
let displayMode = '2d',
  cameraStyle = "cinematic",
  cameraCache = null,
  cameraClock = 0;
let introEnabled = true,
  introDuration = 5,
  intro = null,
  captureClean = false,
  resultElapsed = 0,
  outroEnabled = true;
let storySelected = false;
// The authored film has its own clock. The battle simulator stays isolated so
// random combat can never change a character's blocking or the film's ending.
let filmMode = false;
let menuPage = 'home';
let running = false,
  started = false,
  speed = 1,
  auto = true,
  hud = false,
  hidden = false,
  damageNumbers = false,
  quality = 'auto',
  low = false,
  theme = 'grass',
  selectedTeam = 0,
  selectedType = 1,
  plan = [],
  seed = 42,
  panMode = false,
  cam = {
    x: W / 2,
    y: H / 2,
    z: .35
  },
  last = 0,
  acc = 0,
  fps = 60,
  frames = 0,
  frameSum = 0,
  clock = 0,
  slowWindows = 0,
  fastWindows = 0,
  noticeUntil = 0,
  arrowHead = 0,
  arrowN = 0;
const arrows = new Float32Array(1800 * 4),
  keys = new Set(),
  pointers = new Map();
let brush = null,
  gesture = null;
let armyEditTimer=null,manualPlacements=0,placementAmount=1;
function notify(s) {
  $('notice').textContent = s;
  noticeUntil = performance.now() + 5000;
}
function makeGround() {
  const g = ground, width = terrain.width, height = terrain.height;
  const palette = theme === 'sand'
    ? ['#958262', '#b6a07b', '#776d51', '#e4d5a3']
    : theme === 'snow' ? ['#9eafb0', '#cad4d0', '#829a99', '#f0f1e5']
    : ['#65765a', '#81936a', '#485f49', '#c9c99a'];
  // A separate, fixed visual seed keeps terrain entirely outside combat RNG.
  let randomState = 17342;
  const rand = () => ((randomState = (Math.imul(randomState,1664525) + 1013904223) >>> 0) / 4294967296);
  g.clearRect(0,0,width,height);
  g.fillStyle = palette[0]; g.fillRect(0,0,width,height);
  for (let i = 0; i < 720; i++) {
    const x = rand() * width, y = rand() * height, r = 12 + rand() * 120;
    const patch = g.createRadialGradient(x,y,0,x,y,r);
    patch.addColorStop(0, palette[i % 2 ? 1 : 2] + '36');
    patch.addColorStop(1, palette[i % 2 ? 1 : 2] + '00');
    g.fillStyle = patch; g.fillRect(x-r,y-r,r*2,r*2);
  }
  // Fine blades, pebbles and snow flecks are baked once, never per frame.
  g.lineWidth = .6;
  for (let i = 0; i < 16000; i++) {
    const x = rand() * width, y = rand() * height, r = 1 + rand() * 2;
    g.globalAlpha = .10 + rand() * .16;
    g.strokeStyle = i % 3 ? palette[2] : palette[3];
    g.beginPath(); g.moveTo(x,y);
    g.lineTo(x + (theme === 'grass' ? -r * .5 : r * 1.7), y - r); g.stroke();
  }
  g.globalAlpha = 1;
  const light = g.createLinearGradient(0,0,width,height);
  light.addColorStop(0,'#e5dcae14'); light.addColorStop(.55,'#d2d1b000'); light.addColorStop(1,'#163f391c');
  g.fillStyle = light; g.fillRect(0,0,width,height);
  const border = g.createRadialGradient(width/2,height/2,width*.16,width/2,height/2,width*.62);
  border.addColorStop(0,'#1b332300'); border.addColorStop(1,'#1b332322');
  g.fillStyle = border; g.fillRect(0,0,width,height);
}
function decal(x, y, k, r, angle = 0) {
  if (k === 2) {
    const i = arrowHead * 4;
    arrows[i] = x;
    arrows[i + 1] = y;
    arrows[i + 2] = angle;
    arrows[i + 3] = sim.time + 9;
    arrowHead = (arrowHead + 1) % 1800;
    arrowN = Math.min(1800, arrowN + 1);
    return;
  }
  ink.fillStyle = k === 0 ? '#29332d55' : '#34332236';
  ink.beginPath();
  ink.ellipse(x / 2, y / 2, r * .65, r * .4, (x + y) % TAU, 0, TAU);
  ink.fill();
  if (k === 0) {
    ink.fillStyle = '#48503b60';
    ink.fillRect(x / 2 - 2, y / 2 - 1, 4, 2);
  }
}
function armyFrame() {
  let x0 = W,
    y0 = H,
    x1 = 0,
    y1 = 0,
    n = 0;
  for (let i = 0; i < sim.n; i++) {
    if (!sim.alive[i]) continue;
    const r = TYPES[sim.type[i]].r * 2.8,
      x = sim.x[i],
      y = sim.y[i];
    x0 = Math.min(x0, x - r);
    x1 = Math.max(x1, x + r);
    y0 = Math.min(y0, y - r);
    y1 = Math.max(y1, y + r);
    n++;
  }
  if (!n) return {
    x: W / 2,
    y: H / 2,
    z: Math.min(viewW() / W, viewH() / H) * .96
  };
  const spanX = Math.max(1, x1 - x0),
    spanY = Math.max(1, y1 - y0),
    margin = portrait() ? .82 : .87;
  return {
    x: (x0 + x1) / 2,
    y: (y0 + y1) / 2,
    z: Math.min(viewW() / (spanX + 95), viewH() / (spanY + 95)) * margin
  };
}
function cameraCap() {
  return Math.min(viewW() / 1280, viewH() / 720) * 2.0;
}
function fit() {
  if(auto){auto2DHoldUntil=performance.now()+1800;auto2DReturnPending=true;}
  cam.x = W / 2;
  cam.y = H / 2;
  cam.z = Math.min(viewW() / W, viewH() / H) * .96;
  cameraCache = null;
  updateButtons();
}
function fitArmy() {
  const f = armyFrame();
  cam.x = f.x;
  cam.y = f.y;
  cam.z = Math.min(f.z, cameraCap());
  cameraCache = null;
}
function setAutoCamera(enabled) {
  auto=!!enabled;
  auto2DHoldUntil=0;
  auto2DReturnPending=auto;
  if(battle3D)battle3D.setAuto(auto);
  if(auto&&displayMode==='3d'&&battle3D?.view==='orbit') {
    battle3D.setView('director');
    $('view3D').value='director';
  }
  updateButtons();
}
function setDisplayMode(mode) {
  if (!['2d','3d'].includes(mode)) return;
  if (mode==='3d' && !battle3D) {
    try { battle3D=createBattle3D(); battle3D.setAuto(auto); battle3D.fit(); }
    catch(error) { displayMode='2d'; $('displayMode').value='2d'; notify('เปิด 3D ไม่ได้: '+(error?.message||error)); return; }
  }
  displayMode=mode;
  if(mode==='3d') {
    battle3D.last=0;
    battle3D.setAuto(auto);
    battle3D.fit();
    panMode=true;
  }
  else { panMode=false; }
  cameraCache=null;
  $('displayMode').value=mode;
  updateButtons();render(1);
  notify(mode==='3d'?'3D พร้อมใช้งาน · ลากเพื่อหมุนกล้อง · แตะทหารเพื่อติดตาม':'กลับสู่มุมบน 2D');
}
function setView3D(mode) {
  if(displayMode!=='3d')setDisplayMode('3d');
  if(displayMode!=='3d'||!battle3D)return;
  battle3D.setView(mode);
  auto=battle3D.auto;
  $('view3D').value=mode;
  updateButtons();
}
function nextFollow(team=null) {
  if(displayMode!=='3d')setDisplayMode('3d');
  if(displayMode!=='3d'||!battle3D)return;
  battle3D.selectNext(team);
  battle3D.setView('follow');
  auto=battle3D.auto;
  $('view3D').value='follow';
  updateButtons();
}
// Scene SDK can navigate a free camera even when its local UI is hosted.
function moveCameraStep(forward=0,strafe=0,vertical=0,turn=0) {
  if(displayMode!=='3d')setDisplayMode('3d');
  if(displayMode!=='3d'||!battle3D)return;
  if(!battle3D.roaming)setView3D('walk');
  if(turn)battle3D.orbit(turn,0);
  else battle3D.moveFree(forward,strafe,vertical,.34);
  updateButtons();render(1);
}
function setCameraStyle(v) {
  if (!['cinematic', 'wide', 'close'].includes(v)) return;
  cameraStyle = v;
  cameraCache = null;
  setAutoCamera(true);
}
function updateAutoCamera(dt, now) {
  if (now < auto2DHoldUntil) return;
  if (!cameraCache || now - cameraClock > 140) {
    cameraClock = now;
    const f = armyFrame(),
      both = sim.count[0] && sim.count[1],
      contact = both && sim.time - sim.lastHit < 2.5 && sim.hotN > 0;
    let x = f.x,
      y = f.y,
      z = Math.min(f.z, cameraCap());
    if (cameraStyle === 'close' && contact) {
      const focusX = sim.hotX,
        focusY = sim.hotY;
      x = f.x * .38 + focusX * .62;
      y = f.y * .38 + focusY * .62;
      z = Math.min(cameraCap() * 1.4, z * 1.55);
    } else if (cameraStyle === 'cinematic' && contact) {
      // pan slightly toward action while preserving both army bounds
      const maxX = Math.max(0, viewW() / (2 * z) * (1 - (portrait() ? .82 : .87))),
        maxY = Math.max(0, viewH() / (2 * z) * (1 - (portrait() ? .82 : .87)));
      x += clamp((sim.hotX - x) * .22, -maxX * .6, maxX * .6);
      y += clamp((sim.hotY - y) * .22, -maxY * .6, maxY * .6);
    }
    const cue = sim.story?.cameraCue(sim);
    if (cue && cameraStyle !== 'wide') {
      x=cue.x; y=cue.y; z=Math.min(cameraCap()*1.1,Math.max(z,Math.min(viewW()/520,viewH()/330)));
    }
    cameraCache = { x, y, z };
  }
  const f = cameraCache,
    k = 1 - Math.exp(-dt * 2.2),
    kz = 1 - Math.exp(-dt * (f.z < cam.z ? 3.5 : 1.05));
  cam.x += (f.x - cam.x) * k;
  cam.y += (f.y - cam.y) * k;
  cam.z += (f.z - cam.z) * kz;
  if(auto2DReturnPending&&Math.abs(cam.x-f.x)<.8&&Math.abs(cam.y-f.y)<.8&&Math.abs(cam.z-f.z)<.002)auto2DReturnPending=false;
}
function resetWorld() {
  if (filmMode) { resetStoryFilm(); return; }
  cancelArmyEdit();
  recordingPrepared = false;
  battleAudio.reset(seed);
  setCaptureClean(false);
  resultElapsed = 0;
  cameraCache = null;
  document.body.classList.remove("editor-open");
  intro = null;
  running = false;
  started = false;
  acc = 0;
  sim.seed = seed;
  sim.reset();
  battle3D?.resetShot();
  sim.decal = decal;
  sim.damageNumbers = damageNumbers;
  ink.clearRect(0, 0, stains.width, stains.height);
  arrowN = arrowHead = 0;
  if (storySelected) {
    // Preserve the recording canvas, audio stream and the chosen seed on restart.
    sim.story = new DeathGateMission(sim);
  } else for (const p of plan) sim.formation(...p);
  sim.rebuild();
  sim.captureDeployment();
  if (quality === 'auto') low = sim.n > 3500;
  syncBuilder();
  updateButtons();
  render(1);
}
function deploy(t, k, n, x, y, shape) {
  if (storySelected) { notify('ฉากเนื้อเรื่องใช้กองทัพเฉพาะ · เลือกฉากปกติหรือสร้างกองทัพใหม่'); return; }
  if (running || started) {
    notify("เริ่มรบแล้ว · กดเริ่มใหม่ก่อนจัดทัพ");
    return;
  }
  if (intro && started) {
    notify('รอฉากเปิดจบก่อน');
    return;
  }
  if (sim.winner !== null) {
    notify('กดเริ่มใหม่ก่อนจัดกองทัพ');
    return;
  }
  if (deploymentLocked()) return;
  flushArmyEdit();
  if (!Number.isInteger(n) || n<1 || n>MAX-sim.n) {
    notify('จำนวนไม่ถูกต้องหรือเกิน 10,000 ตัว · ลดจำนวนต่อครั้ง');
    return;
  }
  const placed=sim.formation(t, k, n, x, y, shape);
  if(!placed)return;
  plan.push([t, k, placed, x, y, shape]);
  manualPlacements++;
  sim.rebuild();
  sim.captureDeployment();
  if(battle3D)battle3D.boundsAt=-Infinity;
  cameraCache=null;
  syncBuilder();
  updateButtons();
  notify(`${fmt(n)} ${TYPES[k].name} · ${t ? 'ทัพแดง' : 'ทัพน้ำเงิน'} พร้อมแล้ว`);
}
function preset(i) {
  if (filmMode) selectWorkspace('battle');
  storySelected = false;
  let p = PRESETS[i];
  for (let t = 0; t < 2; t++) {
    teamOrders[t] = "auto";
    if ($("order" + t)) $("order" + t).value = "auto";
    if ($("formation" + t)) {
      $("formation" + t).value = "balanced";
      $("formation" + t).refreshPreview();
    }
  }
  plan = [];
  manualPlacements=0;
  if (p[1] < 0) {
    for (let t = 0; t < 2; t++) {
      let x = t ? 2950 : 1050;
      for (let k = 0; k < 6; k++) {
        let n = [500, 250, 250, 130, 20, 50][k];
        plan.push([t, k, n, x + (t ? -1 : 1) * (k % 2) * 220, 380 + k * 355, 'block']);
      }
    }
  } else {
    let span1 = Math.ceil(Math.sqrt(p[2])) * (TYPES[p[1]].r * 2.5 + 2),
      span2 = Math.ceil(Math.sqrt(p[4])) * (TYPES[p[3]].r * 2.5 + 2),
      gap = Math.max(260, (span1 + span2) * .5 + 160);
    plan.push([0, p[1], p[2], W / 2 - gap / 2, H / 2, 'block'], [1, p[3], p[4], W / 2 + gap / 2, H / 2, 'block']);
  }
  resetWorld();
  fitArmy();
  syncBuilder();
  notify(p[0] + ' · พร้อมรบ');
}
function selectDeathGate() {
  if (filmMode) selectWorkspace('battle');
  storySelected = true;
  manualPlacements=0;
  const c=DEATH_GATE;
  plan=[[0,4,1,c.giantX,c.gateY,'block'],[0,1,12,c.mageX-80,c.gateY,'block'],[0,5,1,c.mageX,c.gateY,'block'],[1,0,c.total,c.gateX,c.gateY,'block']];
  resetWorld();fitArmy();syncBuilder();
  setAutoCamera(true);
  if(battle3D?.ready)setDisplayMode('3d');
  setView3D('director');
  notify('ศึกปิดประตูมรณะ · คุ้มกันจอมเวทจนผนึกครบสามวง');
}
function canContinueBattle() {
  if (filmMode) return !storyPlayer.film.finished;
  if (sim.story) return sim.winner === null && !!sim.alive[sim.story.mage];
  return sim.winner === null && ((sim.count[0] > 0 && sim.count[1] > 0) ||
    (started && sim.shots.n > 0));
}
function start() {
  if (filmMode) {
    if(storyVideo.local)return;
    if(storyVideo.active&&storyVideo.done)storyVideoEndTake();
    if (storyPlayer.film.finished && !storyPlayer.referenceMode) resetStoryFilm();
    setPaused(running);
    return;
  }
  if (sim.winner !== null) resetWorld();
  if (!canContinueBattle()) {
    notify('วางทหารอย่างน้อยหนึ่งตัวให้ครบทั้งสองฝ่าย');
    return;
  }
  setPaused(running);
}
function setPaused(v) {
  if (filmMode) {
    if (!v && storyVideo.active) storyVideoEnsurePosition();
    if (!v && storyPlayer.referenceMode && storyPlaybackEnded()) {
      const film=storyPlayer.film;
      seekStoryFilm(film.shots[film.shotIndex].start);
    }
    running = !v && !storyPlayer.film.finished;
    if (running) { started = true; recordingPrepared = false; }
    acc = 0; last = 0;
    updateStoryAudio(); updateButtons();
    return;
  }
  if(!v&&!started&&!recordingPrepared){
    flushArmyEdit();
    if(!storySelected&&!updateArmyTotal()){notify('แก้จำนวนทหารให้ถูกต้องก่อนเริ่มรบ');return;}
  }
  const canRun = !v && canContinueBattle();
  if (canRun) recordingPrepared = false;
  if (canRun && !started && introEnabled && !intro) prepareIntro(false);
  running = canRun;
  if (running) {
    if (!started && !intro) {
      fitArmy();
    }
    started = true;
  }
  acc = 0;
  updateBattleAudio();
  updateButtons();
}
function armyCounts() {
  const a = [Array(6).fill(0), Array(6).fill(0)];
  for (const p of plan) a[p[0]][p[1]] += p[2];
  return a;
}
function deploymentLocked() {
  return started||running||recordingPrepared||captureClean||sim.winner!==null;
}
function armyEditLocked(){return filmMode||deploymentLocked()||storySelected;}
function readBuilder() {
  return [0, 1].map(t => TYPES.map((_, k) => {
    const raw=$('army'+t+'_'+k).value.trim(),v=Number(raw);
    return raw!==''&&Number.isInteger(v)&&v>=0&&v<=MAX?v:NaN;
  }));
}
function cancelArmyEdit(){
  if(armyEditTimer!==null)clearTimeout(armyEditTimer);
  armyEditTimer=null;
}
function flushArmyEdit(){
  if(armyEditTimer===null)return;
  cancelArmyEdit();
  if(!armyEditLocked())commitArmyEdit();
}
function commitArmyEdit(){
  cancelArmyEdit();
  if(armyEditLocked()||!updateArmyTotal())return false;
  const actual=armyCounts(),next=readBuilder();
  if(next.every((team,t)=>team.every((n,k)=>n===actual[t][k])))return true;
  return generateArmies();
}
function scheduleArmyEdit(){
  cancelArmyEdit();
  if(!armyEditLocked()&&updateArmyTotal())
    armyEditTimer=setTimeout(commitArmyEdit,160);
}
function editArmyCount(team,kind,value){
  if(armyEditLocked())throw Error('เริ่มใหม่หรือเลือกฉากปกติก่อนจัดทัพ');
  if(!Number.isInteger(value)||value<0||value>MAX)throw Error('กรอกจำนวนเต็ม 0–10,000');
  const counts=armyCounts();
  if(counts[team][kind]===value)return;
  counts[team][kind]=value;
  if(counts.flat().reduce((sum,n)=>sum+n,0)>MAX)throw Error('จำนวนทหารรวมต้องไม่เกิน 10,000');
  cancelArmyEdit();
  for(let t=0;t<2;t++)for(let k=0;k<6;k++)$('army'+t+'_'+k).value=String(counts[t][k]);
  generateArmies();
}
function armPlacement(){
  if(armyEditLocked())return false;
  flushArmyEdit();
  if(displayMode==='3d'&&battle3D?.roaming)setView3D('director');
  if(hidden)hideUI(false);
  panMode=false;
  updateButtons();
  return true;
}
function setPlacementAmount(value){
  if(!Number.isInteger(value)||value<1||value>MAX)throw Error('จำนวนต่อครั้งต้องเป็นจำนวนเต็ม 1–10,000');
  if(armyEditLocked())throw Error('เริ่มใหม่หรือเลือกฉากปกติก่อนวางทัพ');
  placementAmount=value;
  $('amount').value=String(value);
  armPlacement();
}
function updateArmyTotal() {
  const a = readBuilder(),
    b = a[0].reduce((x, y) => x + y, 0),
    r = a[1].reduce((x, y) => x + y, 0),
    n = b + r,
    valid = Number.isFinite(n) && n <= MAX;
  $('armyTotal').textContent = !Number.isFinite(n)?'กรอกจำนวนเต็ม 0–10,000':n>MAX?'ทหารรวมเกิน 10,000 · ลดจำนวนก่อน':`น้ำเงิน ${fmt(b)} · แดง ${fmt(r)} · รวม ${fmt(n)} / 10,000`;
  $('armyTotal').classList.toggle('invalid', !valid);
  $('generate').disabled = !valid||deploymentLocked();
  return valid;
}
function syncBuilder() {
  cancelArmyEdit();
  const a = armyCounts();
  for (let t = 0; t < 2; t++) for (let k = 0; k < 6; k++) $('army' + t + '_' + k).value = a[t][k];
  updateArmyTotal();
}
function generateArmies({force=false}={}) {
  cancelArmyEdit();
  if ((!force&&deploymentLocked())||!updateArmyTotal()) return false;
  const a = readBuilder(),
    draft = [];
  let compact = false;
  for (let t = 0; t < 2; t++) {
    const mode = $('formation' + t).value,
      order = mode === 'wall' || mode === 'square' ? [1, 2, 4, 0, 3, 5] : [4, 2, 1, 0, 3, 5],
      total = a[t].reduce((x, y) => x + y, 0),
      maxR = Math.max(...TYPES.map((k, i) => a[t][i] ? k.r : 0)),
      gap = maxR * 2.5 + 2 + (mode === 'loose' ? 8 : 0),
      slots = formationSlots(total, mode),
      fit = fitSlots(slots, gap, 1580 - maxR * 2, 2280 - maxR * 2);
    compact = compact || fit.scale < gap * .95;
    const dir = t ? -1 : 1,
      front = W / 2 - dir * 150,
      center = front - dir * (fit.width / 2 + maxR);
    let j = 0;
    for (const k of order) {
      let n = a[t][k];
      if (!n) continue;
      const points = fit.points.slice(j, j + n).map(([x, y]) => [x * dir, y]);
      draft.push([t, k, n, center, H / 2, 'custom', {
        mode,
        points
      }]);
      j += n;
    }
  }
  storySelected = false;
  manualPlacements=0;
  plan = draft;
  resetWorld();
  fitArmy();
  syncBuilder();
  notify(compact ? 'จัดทัพแล้ว · ลดระยะห่างเพื่อให้กองทัพขนาดใหญ่พอดีสนาม' : 'อัปเดตกองทัพแล้ว');
  return true;
}
function initTactics() {
  const host = $('tacticalGrid');
  for (let t = 0; t < 2; t++) {
    let box = document.createElement('div'),
      label = document.createElement('label'),
      formation = document.createElement('select'),
      orders = document.createElement('select'),
      help = document.createElement('small'),
      preview = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    preview.setAttribute('viewBox', '0 0 100 60');
    preview.setAttribute('class', 'formationPreview');
    preview.setAttribute('aria-hidden', 'true');
    label.textContent = t ? 'ทัพแดง' : 'ทัพน้ำเงิน';
    label.className = t ? 'redText' : 'blueText';
    formation.id = 'formation' + t;
    formation.setAttribute('aria-label', (t ? 'Red' : 'Blue') + ' formation');
    orders.id = 'order' + t;
    orders.setAttribute('aria-label', (t ? 'Red' : 'Blue') + ' orders');
    for (const [v, l] of FORMATIONS) formation.add(new Option(l, v));
    for (const [v, l] of ORDERS) orders.add(new Option(l, v));
    const refresh = () => {
      const hints = {balanced:'เดินหน้าพร้อมกันเป็นแถว',wide:'กระจายแนวหน้าให้กว้าง',deep:'รวมกำลังบุกเป็นแนวลึก',wedge:'พุ่งเจาะแนวหน้าตรงกลาง',wall:'ตั้งรับและรักษาแนวโล่',square:'รักษาแนวรอบกองทัพ',crescent:'บุกจากด้านข้างเข้าหาศูนย์กลาง',pincer:'แยกปีกเพื่อเข้าล้อม',echelon:'เดินหน้าเหลื่อมกันเป็นแนวเฉียง',loose:'กระจายตัวและรักษาระยะ'};
      const ordersText = {advance:'เดินหน้าเข้าหาศัตรู',charge:'พุ่งโจมตีเพื่อเปิดแนว',hold:'ตั้งรับในตำแหน่ง',flank:'เลี่ยงเข้าทางปีก',skirmish:'รักษาระยะยิงเมื่อเป็นทหารระยะไกล'};
      help.textContent = orders.value === 'auto' ? hints[formation.value] : ordersText[orders.value];
      preview.replaceChildren();
      label.textContent = (t ? 'ทัพแดง' : 'ทัพน้ำเงิน') + ' · ' + (portrait() ? t ? 'ล่าง' : 'บน' : t ? 'ขวา' : 'ซ้าย');
      const f = fitSlots(formationSlots(45, formation.value), 7, portrait() ? 48 : 80, portrait() ? 80 : 48);
      for (const [x, y] of f.points) {
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', 50 + (portrait() ? -y : x * (t ? -1 : 1)));
        dot.setAttribute('cy', 30 + (portrait() ? x * (t ? -1 : 1) : y));
        dot.setAttribute('r', 1.8);
        dot.setAttribute('fill', t ? '#ff9a8e' : '#8bc8ff');
        preview.append(dot);
      }
    };
    formation.refreshPreview=refresh;
    formation.onchange=()=>{
      refresh();
      if(armyEditLocked())return;
      if(!updateArmyTotal())syncBuilder();
      generateArmies();
    };
    orders.onchange = () => {
      teamOrders[t] = orders.value;
      refresh();
      for (let i = 0; i < sim.n; i++) if (sim.team[i] === t && sim.alive[i]) {
        sim.tactic[i] = orders.value === 'auto' ? sim.defaultTactic[i] : orderCode('balanced', orders.value);
        sim.homeX[i] = sim.x[i];
        sim.homeY[i] = sim.y[i];
        sim.route[i] = sim.charged[i] = 0;
      }
      sim.rebuild();
      if (!started) sim.captureDeployment();
      notify('เปลี่ยนคำสั่ง' + (t ? 'ทัพแดง' : 'ทัพน้ำเงิน') + 'แล้ว');
    };
    box.append(label, formation, preview, orders, help);
    host.append(box);
    refresh();
  }
}
function smooth(x) {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
}
function prepareIntro(preview = false) {
  if (!sim.count[0] || !sim.count[1]) return false;
  fitArmy();
  const end = {
    x: cam.x,
    y: cam.y,
    z: cam.z
  };
  intro = {
    t: 0,
    duration: introDuration,
    preview,
    counts: armyCounts(),
    orders: [0, 1].map(t => {
      const modes = new Set();
      for (let i = 0; i < sim.n; i++) if (sim.team[i] === t) modes.add(sim.tactic[i]);
      // These orders are only drawn on the recorded intro, not on the Thai controls.
      return modes.size === 1 ? ["ATTACK", "DEFEND", "FLANK", "ADVANCE", "SKIRMISH", "CHARGE"][modes.values().next().value] : "MIXED TACTICS";
    }),
    from: {
      x: clamp(end.x - (portrait() ? 100 : 0), 0, W),
      y: clamp(end.y - (portrait() ? 0 : 90), 0, H),
      z: end.z * .88
    },
    end
  };
  Object.assign(cam, intro.from);
  return true;
}
function updateIntro(dt) {
  if (!intro) return;
  intro.t = Math.min(intro.duration, intro.t + dt);
  const f = smooth(intro.t / intro.duration);
  cam.x = intro.from.x + (intro.end.x - intro.from.x) * f;
  cam.y = intro.from.y + (intro.end.y - intro.from.y) * f;
  cam.z = intro.from.z + (intro.end.z - intro.from.z) * f;
  if (intro.t >= intro.duration) {
    const preview = intro.preview;
    intro = null;
    acc = 0;
    if (preview) {
      running = false;
      started = false;
      fitArmy();
    }
    updateButtons();
  }
}
function previewIntro() {
  if (started || sim.winner !== null) {
    notify('เริ่มใหม่ก่อนดูตัวอย่างฉากเปิด');
    return;
  }
  flushArmyEdit();
  if (!prepareIntro(true)) {
    notify('จัดกองทัพให้ครบสองฝ่ายก่อน');
    return;
  }
  recordingPrepared = false;
  running = true;
  started = true;
  acc = 0;
  updateBattleAudio();
  updateButtons();
}
function setIntro(v) {
  introEnabled = !!v;
  updateButtons();
}
function updateButtons() {
  if (filmMode) { updateStoryControls(); return; }
  document.body.classList.toggle('battle-active', started && sim.winner === null);
  if ($('cameraStyle')) $('cameraStyle').value = cameraStyle;
  if ($('displayMode')) $('displayMode').value = displayMode;
  if ($('view3D') && battle3D) $('view3D').value = battle3D.view;
  refreshDeck();
  if ($("togglePanel")) $("togglePanel").setAttribute("aria-expanded", String(!document.body.classList.contains("collapsed")));
  if ($('outroToggle')) $('outroToggle').textContent = outroEnabled ? 'สรุปผลท้ายคลิป: เปิด' : 'สรุปผลท้ายคลิป: ปิด';
  $('orientation').textContent = canvas.width === canvas.height ? '1:1 □' : portrait() ? canvas.height / canvas.width < 1.5 ? '4:5 ↕' : '9:16 ↕' : '16:9 ↔';
  $('directionNote').textContent = sim.story ? 'คุ้มกันจอมเวท · ปิดประตูให้ครบ 3 วง' : portrait() ? 'น้ำเงินอยู่ด้านบน ↓ · แดงอยู่ด้านล่าง ↑' : 'น้ำเงินอยู่ด้านซ้าย → · แดงอยู่ด้านขวา ←';
  $('introToggle').textContent = introEnabled ? 'ฉากเปิด: เปิด' : 'ฉากเปิด: ปิด';
  $('introToggle').classList.toggle('active', introEnabled);
  $('start').textContent = running ? 'หยุดชั่วคราว' : sim.winner !== null ? 'เล่นใหม่' : started ? 'เล่นต่อ' : 'เริ่มรบ';
  $('auto').textContent = auto ? 'กล้องออโต้ ✓' : 'กล้องออโต้';
  if($('displayMode')){const el=$('displayMode');el.value=displayMode;el.textContent=displayMode==='3d'?'ภาพ 3D · แตะเพื่อเปลี่ยนเป็น 2D':'ภาพ 2D · แตะเพื่อเปลี่ยนเป็น 3D';el.setAttribute('aria-pressed',String(displayMode==='3d'));}
  if($('quickView'))$('quickView').textContent=displayMode==='3d'?'3D ✓':'2D / 3D';
  if($('cameraPad'))$('cameraPad').hidden=!(displayMode==='3d'&&battle3D?.roaming);
  if($('filmStatus'))$('filmStatus').textContent=displayMode==='3d'&&battle3D ? battle3D.status : 'กล้อง 2D';
  $('auto').classList.toggle('active', auto);
  $('pan').textContent = panMode ? 'เลื่อนกล้อง' : 'วางทัพ';
  $('pan').classList.toggle('active', panMode);
  $('hud').textContent = hud ? 'ข้อมูลในภาพ: เปิด' : 'ข้อมูลในภาพ: ปิด';
  $('numbers').textContent = damageNumbers ? 'เลขความเสียหาย: เปิด' : 'เลขความเสียหาย: ปิด';
  const editLocked=armyEditLocked();
  $('undo').disabled = editLocked || !manualPlacements;
  $('deploy').disabled = editLocked;
  $('blue').disabled=$('red').disabled=$('amount').disabled=$('shape').disabled=editLocked;
  for(let t=0;t<2;t++){
    $('formation'+t).disabled=editLocked;
    for(let k=0;k<6;k++)$('army'+t+'_'+k).disabled=editLocked;
  }
  for(let k=0;k<6;k++)$('unit'+k).disabled=editLocked;
  updateArmyTotal();
  if($('placementSummary'))$('placementSummary').textContent=editLocked?'เริ่มใหม่หรือเลือกฉากปกติก่อนวาง':`${selectedTeam?'แดง':'น้ำเงิน'} · ${TYPES[selectedType].name} × ${fmt(placementAmount)} · ${panMode?'เลือกเปิดโหมดวาง':'แตะสนามเพื่อวาง'}`;
  $('start').disabled = sim.winner === null && !canContinueBattle();
  $('coach')?.classList.toggle('dismissed', started || hidden || captureClean);
  $('exitClean').hidden = !captureClean;
  $('speed').value = String(speed);
  $('blue').classList.toggle('active', selectedTeam === 0);
  $('red').classList.toggle('active', selectedTeam === 1);
  if ($('editorPage1')?.hidden === false) drawPickerFigures(selectedTeam);
  for (let i = 0; i < 6; i++) $('unit' + i).classList.toggle('active', i === selectedType);
}
function updateBattleAudio() {
  if (filmMode) { updateStoryAudio(); return; }
  battleAudio.update({
    phase: intro ? 'intro' : sim.winner !== null ? 'finished' : started ? 'playing' : 'deployment',
    running, time: sim.time, introTime: intro?.t || 0,
    population: sim.count[0] + sim.count[1], movingCount: sim.movingCount || 0, winner: sim.winner
  });
}
function loop(now) {
  const monitor=globalThis.massPerf;
  monitor?.begin(now);
  try { gameFrame(now); } finally { monitor?.finish(); }
}
function gameFrame(now) {
  if (menuPage) { requestAnimationFrame(loop); return; }
  let raw = last ? (now - last) / 1000 : 0,
    dt = Math.min(.12, raw);
  last = now;
  if (filmMode) {
    updateStoryLoop(now, dt, raw);
    requestAnimationFrame(loop);
    return;
  }
  if (sim.winner !== null) {
    resultElapsed = Math.min(30, resultElapsed + dt);
    sim.updateEffects?.(dt);
  }
  if (raw > 0) {
    frames++;
    frameSum += raw;
  }
  if (frameSum >= .8) {
    fps = frames / frameSum;
    frames = frameSum = 0;
    if (fps < 48) {
      slowWindows++;
      fastWindows = 0;
    } else if (fps > 55) {
      fastWindows++;
      slowWindows = 0;
    }
    if (quality === 'auto') {
      if (slowWindows >= 2) low = true;
      if (fastWindows >= 5 && sim.count[0] + sim.count[1] < 3500) low = false;
    }
  }
  const perf=globalThis.massPerf, simulationStart=perf?.stamp();
  if (intro) {
    if (running) {
      updateIntro(dt);
      updateBattleAudio();
    }
    acc = 0;
  } else if (running) {
    acc += dt * speed;
    let steps = 0;
    while (acc >= DT && steps < 6) {
      sim.step();
      battleAudio.step(sim.soundEvents || [], {
        x: cam.x, y: cam.y, width: viewW() / cam.z,
        height: viewH() / cam.z, portrait: portrait()
      });
      acc -= DT;
      steps++;
      if (sim.winner !== null) {
        running = false;
        acc = 0;
        resultElapsed = 0;
        if(!sim.story)fitArmy();
        updateButtons();
        break;
      }
    }
    if (steps === 6) acc = Math.min(acc, DT);
  } else acc = 0;
  perf?.mark('simulation',simulationStart);
  const cameraStart=perf?.stamp();
  let dx = Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')),
    dy = Number(keys.has('s') || keys.has('arrowdown')) - Number(keys.has('w') || keys.has('arrowup'));
  if (displayMode==='3d' && !intro && battle3D?.roaming) {
    const forward=Number(keys.has('w'))-Number(keys.has('s'));
    const strafe=Number(keys.has('d'))-Number(keys.has('a'));
    const vertical=Number(keys.has('e'))-Number(keys.has('q'));
    if(forward||strafe||vertical)battle3D.moveFree(forward,strafe,vertical,dt,keys.has('shift'));
    const lookX=Number(keys.has('arrowright'))-Number(keys.has('arrowleft'));
    const lookY=Number(keys.has('arrowdown'))-Number(keys.has('arrowup'));
    if(lookX||lookY)battle3D.orbit(lookX*135*dt,lookY*130*dt);
  } else if (displayMode==='3d' && !intro && (dx || dy) && battle3D) {
    battle3D.panBy(dx*dt*250,dy*dt*250);
  } else if (!intro && (dx || dy)) {
    if(auto){auto2DHoldUntil=now+1850;auto2DReturnPending=true;}
    cam.x += (portrait() ? dy : dx) * dt * 460 / cam.z;
    cam.y += (portrait() ? -dx : dy) * dt * 460 / cam.z;
    updateButtons();
  }
  if (auto && displayMode==='2d' && !intro && (running||!started||auto2DReturnPending)) updateAutoCamera(dt, now);
  cam.x = clamp(cam.x, 0, W);
  cam.y = clamp(cam.y, 0, H);
  perf?.mark('camera',cameraStart);
  const audioStart=perf?.stamp();updateBattleAudio();perf?.mark('audio',audioStart);
  const pictureStart=perf?.stamp();render(running && !intro ? clamp(acc / DT, 0, 1) : 1);perf?.mark('render',pictureStart);
  const uiStart=perf?.stamp();
  if (now - clock > 250) {
    clock = now;
    $('stats').textContent = `${Math.round(fps)} FPS · ภาพ${low ? 'ประหยัด' : 'ละเอียด'} · ทหาร ${fmt(sim.n)} · กระสุน ${fmt(sim.shots.n)}`;
    if (now > noticeUntil) $('notice').textContent = '';
    refreshDeck();
    if($('filmStatus')&&battle3D&&displayMode==='3d')$('filmStatus').textContent=battle3D.status;
  }
  perf?.mark('ui',uiStart);
  requestAnimationFrame(loop);
}
function canvasPoint(e) {
  let r = canvas.getBoundingClientRect(),
    s = Math.min(r.width / canvas.width, r.height / canvas.height);
  const x = (e.clientX - r.left - (r.width - canvas.width * s) / 2) / s,
    y = (e.clientY - r.top - (r.height - canvas.height * s) / 2) / s;
  return portrait() ? {
    x: y,
    y: canvas.width - x
  } : {
    x,
    y
  };
}
function world(p) {
  if(displayMode==='3d'&&battle3D){
    const q=portrait()?{x:canvas.width-p.y,y:p.x}:p;
    return battle3D.groundPoint(q.x,q.y)||{x:-1,y:-1};
  }
  return {
    x: cam.x + (p.x - viewW() / 2) / cam.z,
    y: cam.y + (p.y - viewH() / 2) / cam.z
  };
}
function cameraDragDelta(dx,dy) {
  // 2D portrait coordinates are rotated for battlefield placement; the WebGL
  // camera uses actual screen axes, so convert drags back before orbit/pan.
  return portrait()?{x:-dy,y:dx}:{x:dx,y:dy};
}
function zoom(f, p = {
  x: viewW() / 2,
  y: viewH() / 2
}) {
  if (filmMode || menuPage) return;
  if(displayMode==='3d' && battle3D){battle3D.zoom(f);updateButtons();return;}
  let q = world(p);
  if(auto){auto2DHoldUntil=performance.now()+1850;auto2DReturnPending=true;}
  cam.z = clamp(cam.z * f, .10, 4);
  cam.x = clamp(q.x - (p.x - viewW() / 2) / cam.z, 0, W);
  cam.y = clamp(q.y - (p.y - viewH() / 2) / cam.z, 0, H);
  updateButtons();
}
function stamp(p) {
  let q = world(p);
  if (q.x < 0 || q.x > W || q.y < 0 || q.y > H) return;
  deploy(selectedTeam, selectedType, placementAmount, q.x, q.y, $('shape').value);
}
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  zoom(Math.exp(-e.deltaY * .0015), canvasPoint(e));
}, {
  passive: false
});
canvas.addEventListener('pointerdown', e => {
  if (filmMode || menuPage) return;
  if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
  let p = canvasPoint(e);
  if (p.x < 0 || p.x > viewW() || p.y < 0 || p.y > viewH()) return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, p);
  if (pointers.size === 2) {
    let a = [...pointers.values()];
    gesture = {
      dist: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y),
      x: (a[0].x + a[1].x) / 2,
      y: (a[0].y + a[1].y) / 2
    };
    brush = null;
    return;
  }
  if (pointers.size > 2) return;
  let mode = e.button !== 0 || panMode || hidden || armyEditLocked() ? 'pan' : 'paint';
  if(displayMode==='3d' && started)mode='pan';
  brush = {
    id: e.pointerId,
    mode,
    p,
    x: world(p).x,
    y: world(p).y,
    stamp: p,
    at: performance.now(),
    pending: mode === 'paint',
    moved: false,
    clientX:e.clientX,clientY:e.clientY,
    start: p
  };
});
canvas.addEventListener('pointermove', e => {
  if (filmMode || menuPage) return;
  if (!pointers.has(e.pointerId)) return;
  let p = canvasPoint(e);
  pointers.set(e.pointerId, p);
  if (gesture && pointers.size >= 2) {
    let a = [...pointers.values()],
      d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y),
      x = (a[0].x + a[1].x) / 2,
      y = (a[0].y + a[1].y) / 2;
    if(displayMode==='3d'&&battle3D){const move=cameraDragDelta(x-gesture.x,y-gesture.y);battle3D.panBy(move.x,move.y);}
    else {cam.x -= (x - gesture.x) / cam.z;cam.y -= (y - gesture.y) / cam.z;}
    zoom(d / Math.max(1, gesture.dist), {
      x,
      y
    });
    gesture = {
      dist: d,
      x,
      y
    };
    return;
  }
  if (!brush || brush.id !== e.pointerId) return;
  // A tap places one group. Dragging or pinching never sprays extra units.
  if(brush.mode==='paint'&&Math.hypot(e.clientX-brush.clientX,e.clientY-brush.clientY)>8){
    brush.mode='pan';brush.pending=false;brush.moved=true;
  }
  if (brush.mode === 'pan') {
    if(Math.hypot(p.x-brush.start.x,p.y-brush.start.y)>9)brush.moved=true;
    if(displayMode==='3d'&&battle3D) {
      const move=cameraDragDelta(p.x-brush.p.x,p.y-brush.p.y);
      if(e.shiftKey||pointers.size>=2)battle3D.panBy(move.x,move.y);
      else battle3D.orbit(move.x,move.y);
    }else{
      if(auto){auto2DHoldUntil=performance.now()+1850;auto2DReturnPending=true;}
      cam.x -= (p.x - brush.p.x) / cam.z;
      cam.y -= (p.y - brush.p.y) / cam.z;
      updateButtons();
    }
  }
  brush.p = p;
});
function endPointer(e) {
  if (filmMode || menuPage) return;
  if(displayMode==='3d'&&battle3D&&brush&&brush.id===e.pointerId&&!brush.moved&&brush.mode==='pan'&&e.type==='pointerup'&&started){
    const p=portrait()?{x:canvas.width-brush.p.y,y:brush.p.x}:brush.p;
    if(battle3D.selectAt(p.x,p.y)>=0){$('view3D').value='follow';updateButtons();}
  }
  if (brush && brush.id === e.pointerId && brush.pending && e.type === 'pointerup') stamp(brush.p);
  pointers.delete(e.pointerId);
  if (pointers.size < 2) gesture = null;
  if (brush && brush.id === e.pointerId) brush = null;
}
for (let k of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(k, endPointer);
function hideUI(v = !hidden) {
  if (captureClean && v === false) setCaptureClean(false);
  hidden = v;
  document.body.classList.toggle('hide', hidden);
  refreshHideButton();
}
function setCaptureClean(v) {
  captureClean = !!v;
  document.body.classList.toggle('capture-clean', captureClean);
  $('exitClean').hidden = !captureClean;
  if (v) {
    brush = null;
    gesture = null;
    pointers.clear();
    keys.clear();
    document.activeElement?.blur?.();
  }
}
window.addEventListener('keydown', e => {
  if (menuPage) return;
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  let k = e.key.toLowerCase();
  if (k === ' ' && e.target.tagName === 'BUTTON') return;
  if ([' ', 'h', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'q','e'].includes(k)) e.preventDefault();
  keys.add(k);
  if (e.repeat) return;
  if (k === 'escape') setCaptureClean(false);
  if (k === ' ') start();
  if (k === 'h') hideUI();
  if (k === 'escape') hideUI(false);
  if (k === 'f' && !filmMode) {if(displayMode==='3d'&&battle3D)battle3D.fit();else fitArmy();}
  if (k === 'v' && !filmMode) setDisplayMode(displayMode==='2d'?'3d':'2d');
  if (k === 'c' && !filmMode && displayMode==='3d') nextFollow();
});
$('exitClean').onclick = () => {setCaptureClean(false); hideUI(false);};
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());
document.addEventListener('visibilitychange', () => {
  last = 0;
  acc = 0;
  keys.clear();
});
const armyGrid = $('armyGrid');
for (const label of ['ประเภท', 'น้ำเงิน', 'แดง']) {
  let e = document.createElement('b');
  e.textContent = label;
  if (label === 'น้ำเงิน') e.className = 'blueText';
  if (label === 'แดง') e.className = 'redText';
  armyGrid.append(e);
}
for (let k = 0; k < 6; k++) {
  let label = document.createElement('span');
  label.textContent = TYPES[k].name;
  armyGrid.append(label);
  for (let t = 0; t < 2; t++) {
    let el = document.createElement('input');
    el.type = 'number';
    el.min = 0;
    el.max = MAX;
    el.step = 1;
    el.value = 0;
    el.id = 'army' + t + '_' + k;
    el.setAttribute('aria-label', (t ? 'Red ' : 'Blue ') + TYPES[k].name + ' count');
    el.inputMode = 'numeric';
    el.oninput = scheduleArmyEdit;
    el.onchange = commitArmyEdit;
    armyGrid.append(el);
  }
}
$('generate').onclick = ()=>generateArmies();
$('amount').oninput=()=>{
  const raw=$('amount').value.trim(),n=Number(raw);
  if(raw&&Number.isInteger(n)&&n>=1&&n<=MAX&&!armyEditLocked()){
    placementAmount=n;armPlacement();
  }
};
$('amount').onchange=()=>{$('amount').value=String(placementAmount);};
$('shape').onchange=()=>armPlacement();
$('introToggle').onclick = () => setIntro(!introEnabled);
$('introLength').onchange = e => {
  introDuration = +e.target.value;
};
$('introPreview').onclick = previewIntro;
for (let i = 0; i < 6; i++) {
  let b = document.createElement('button');
  b.id = 'unit' + i;
  b.textContent = TYPES[i].name;
  b.title = TYPES[i].role+' · '+TYPES[i].hp+' HP';
  b.onclick = () => {
    selectedType = i;
    armPlacement();
  };
  $('units').append(b);
}
for (let i = 0; i < PRESETS.length; i++) {
  let b = document.createElement('button');
  b.textContent = PRESETS[i][0];
  b.onclick = () => preset(i);
  $('presets').append(b);
}
for (const [label, modes, counts] of [['หัวลูกศร vs กำแพงโล่', ['wedge', 'wall'], [[0, 300, 100, 0, 5, 0], [0, 250, 200, 100, 0, 0]]], ['โอบสองปีก vs จัตุรัสตั้งรับ', ['pincer', 'square'], [[0, 450, 100, 50, 0, 0], [0, 200, 180, 180, 0, 20]]], ['แนวเฉียง vs กระจายตัว', ['echelon', 'loose'], [[100, 200, 120, 150, 0, 0], [400, 0, 0, 150, 0, 20]]]]) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = () => {
    for (let t = 0; t < 2; t++) {
      for (let k = 0; k < 6; k++) $('army' + t + '_' + k).value = counts[t][k];
      $('formation' + t).value = modes[t];
      $('order' + t).value = 'auto';
      teamOrders[t] = 'auto';
      $('formation' + t).refreshPreview();
    }
    generateArmies({force:true});
  };
  $('presets').append(b);
}
{
  const b=document.createElement('button');
  b.id='deathGatePreset'; b.textContent='🎬 ศึกปิดประตูมรณะ · Story Battle';
  b.onclick=selectDeathGate; $('presets').append(b);
}
$('blue').onclick = () => {
  selectedTeam = 0;
  armPlacement();
};
$('red').onclick = () => {
  selectedTeam = 1;
  armPlacement();
};
$('deploy').onclick = () => {
  if(armPlacement())notify('เลือกตำแหน่งบนสนามเพื่อวางทหาร');
};
$('undo').onclick = () => {
  if (!armyEditLocked() && manualPlacements>0 && plan.length) {
    plan.pop();
    manualPlacements--;
    resetWorld();
    notify('ย้อนการวางครั้งล่าสุดแล้ว');
  }
};
$('start').onclick = start;
$('reset').onclick = () => {
  resetWorld();
  notify('คืนกองทัพเดิมแล้ว');
};
$('clear').onclick = () => {
  storySelected = false;
  plan = [];
  manualPlacements=0;
  resetWorld();
  fit();
  syncBuilder();
  notify('ล้างสนามแล้ว');
};
$('speed').onchange = e => {
  speed = +e.target.value;
};
$('auto').onclick = () => setAutoCamera(!auto);
$('fit').onclick = () => {
  if(displayMode==='3d'&&battle3D){battle3D.fit();auto=battle3D.auto;}
  else fitArmy();
  if(auto){auto2DHoldUntil=performance.now()+1700;auto2DReturnPending=true;}
  updateButtons();
};
$('pan').onclick = () => {
  panMode = !panMode;
  updateButtons();
};
$('minus').onclick = () => zoom(1 / 1.25);
$('plus').onclick = () => zoom(1.25);
$('show').onclick = () => hideUI();
$('hud').onclick = () => {
  hud = !hud;
  updateButtons();
};
$('numbers').onclick = () => {
  damageNumbers = !damageNumbers;
  sim.damageNumbers = damageNumbers;
  updateButtons();
};
$('quality').onchange = e => {
  quality = e.target.value;
  low = quality === 'low';
  slowWindows = fastWindows = 0;
};
$('theme').onchange = e => {
  theme = e.target.value;
  makeGround();
};
$('resolution').onchange = e => setResolution(e.target.value);
$('orientation').onclick = () => setResolution(portrait() ? '1920x1080' : '1080x1920');
$('togglePanel').onclick = () => document.body.classList.toggle('collapsed');
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen();
    } else notify('เบราว์เซอร์นี้ไม่รองรับเต็มจอ · ใช้ซ่อนเมนูได้');
  } catch (e) {
    notify('เปิดเต็มจอไม่ได้ · ใช้ซ่อนเมนูได้');
  }
};
function setupEditor() {
  const panel = $('panel'),
    tools = $('tools'),
    builder = $('builder'),
    children = [...panel.children],
    heading = children.slice(0, 2),
    foot = document.createElement('div');
  foot.className = 'panel-foot';
  const tabs = document.createElement('div');
  tabs.className = 'tabs';
  tabs.setAttribute('role', 'tablist');
  const pages = ['จัดทัพอัตโนมัติ', 'วางทัพเอง', 'ฉากสำเร็จรูป', 'ภาพและคลิป'].map((label, i) => {
    let page = document.createElement('section'),
      b = document.createElement('button');
    page.className = 'editor-page';
    page.id = 'editorPage' + i;
    b.textContent = label;
    b.setAttribute('role', 'tab');
    b.id = 'editorTab' + i;
    page.setAttribute('role', 'tabpanel');
    page.setAttribute('aria-labelledby', b.id);
    b.setAttribute('aria-controls', page.id);
    b.onclick = () => choosePage(i);
    tabs.append(b);
    return page;
  });
  function choosePage(i) {
    for (let j = 0; j < 4; j++) {
      pages[j].hidden = i !== j;
      tabs.children[j].classList.toggle('active', i === j);
      tabs.children[j].setAttribute('aria-selected', String(i === j));
      tabs.children[j].tabIndex = i === j ? 0 : -1;
    }
    if(i===1&&!armyEditLocked())armPlacement();else panMode=true;
    if ($("builderActions")) $("builderActions").hidden = i !== 0;
    updateButtons();
    panel.scrollTop = 0;
    pages[i].scrollTop = 0;
  }
  tabs.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = [...tabs.children].findIndex(button => button.getAttribute('aria-selected') === 'true');
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? 3 : (current + (event.key === 'ArrowRight' ? 1 : 3)) % 4;
    choosePage(next);
    tabs.children[next].focus();
  });
  let page = pages[0];
  for (const el of children.slice(2)) {
    if (el.id === 'builder') {
      pages[0].append(el);
      continue;
    }
    if (el.id === 'notice' || el.id === 'stats') {
      foot.append(el);
      continue;
    }
    if (el.classList.contains('label')) {
      if (el.textContent.includes('01 /')) page = pages[1];
      if (el.textContent.includes('04 /')) page = pages[2];
      if (el.textContent.includes('05 /')) page = pages[3];
    }
    page.append(el);
  }
  const labelText = ['เลือกทีม', 'ประเภททหาร', 'จำนวนและรูปขบวน', 'ฉากสำเร็จรูป', 'ฉากเปิดคลิป', 'ภาพและการแสดงผล'];
  const help = ['เปลี่ยนจำนวนหรือรูปขบวน สนามจะจัดทัพให้ทันที', 'เลือกทีม · เลือกตัว · จำนวน · แตะสนาม', 'เลือกคู่ต่อสู้พร้อมใช้ ระบบจัดสนามให้ทันที', 'ตั้งแนวจอ กล้อง และฉากเปิด–ปิดก่อนเริ่มอัดคลิป'];
  pages.forEach((p, i) => {
    const text = document.createElement('p');
    text.textContent = help[i];
    p.prepend(text);
  });
  builder.open = true;
  builder.querySelector('small').textContent = 'จำนวนทหารทั้งสองฝั่ง (สูงสุดรวม 10,000)';
  builder.querySelector('small:last-child').textContent = 'แก้ได้ก่อนเริ่มรบ · จัดรูปขบวนใหม่ทั้งสองฝ่าย';
  builder.querySelector('#tacticNote').textContent = 'เลือกแผนการรบแยกสองทีม หรือใช้คำสั่งอัตโนมัติ';
  const result = document.createElement('button');
  result.id = 'outroToggle';
  result.className = 'wide';
  result.onclick = () => {
    outroEnabled = !outroEnabled;
    updateButtons();
  };
  pages[3].append(result);
  const note = document.createElement('p');
  note.textContent = 'ฉากเปิดแนะนำคู่ต่อสู้ · ฉากจบแสดงผู้ชนะ จำนวนที่รอด และเวลาการรบ';
  pages[3].append(note);
  panel.replaceChildren(...heading, tabs, ...pages, foot);
  for (const el of panel.querySelectorAll('.label')) {
    const m = el.textContent.match(/^(\d+) \//);
    if (m) el.textContent = labelText[Number(m[1]) - 1] || el.textContent;else if (el.textContent.includes('FORMATION')) el.textContent = 'รูปขบวนและคำสั่งรบ';
  }
  const order = ['start', 'togglePanel', 'reset', 'orientation', 'auto', 'speed', 'clear', 'fit', 'pan', 'minus', 'plus', 'full'];
  for (const id of order) tools.append($(id));
  $('togglePanel').textContent = '⚙ จัดทัพ';
  $('reset').textContent = 'เริ่มใหม่';
  $('clear').textContent = 'ล้างสนาม';
  $('fit').textContent = 'เห็นทั้งทัพ';
  $('deploy').textContent = 'เปิดโหมดวาง';
  $('undo').textContent = 'ย้อนกลับ';
  $('generate').textContent = 'จัดทัพอัตโนมัติใหม่';
  $('introPreview').textContent = '▶ ดูฉากเปิด';
  $('show').textContent = 'ซ่อน UI · H';
  $('togglePanel').onclick = () => {
    if (started) {
      document.body.classList.toggle('editor-open');
      document.body.classList.remove('collapsed');
    } else document.body.classList.toggle('collapsed');
  };
  choosePage(0);
}
function refreshDeck() {
  if (!$('liveBlue')) return;
  $('liveBlue').textContent = 'น้ำเงิน ' + fmt(sim.count[0]);
  $('liveRed').textContent = fmt(sim.count[1]) + ' แดง';
  $('liveState').textContent = sim.story ? 'ผนึก '+sim.story.rings+'/3 · ซอมบี้ '+sim.story.spawned+'/'+sim.story.config.total : sim.winner !== null ? 'จบการแข่งขัน' : intro ? 'ฉากเปิด' : running ? 'กำลังรบ' : started ? 'หยุดพัก' : 'จัดกองทัพ';
  const n = sim.count[0] + sim.count[1];
  $('liveMeter').firstChild.style.width = (n ? 100 * sim.count[0] / n : 50) + '%';
  if ($('battleMonitor')) {
    const info = battleMonitorInfo();
    for (const key of ['phase', 'elapsed', 'forces', 'activity', 'objective', 'camera']) {
      const element = $('battleMonitor_' + key);
      if (element.textContent !== info[key]) element.textContent = info[key];
    }
  }
}
function redesignWorkspace() {
  const ui = $('ui'),
    panel = $('panel'),
    tools = $('tools'),
    settings = $('editorPage3'),
    show = $('show');
  const top = document.createElement('header');
  top.id = 'topDeck';
  top.innerHTML = '<button type="button" id="brand" aria-label="กลับหน้าแรก Mass Battle">‹ Mass Battle<small>SIMVERSE · v3.9.0</small></button><div id="liveDeck"><span id="liveBlue"></span><span id="liveState"></span><span id="liveRed"></span><div id="liveMeter"><i></i></div></div>';
  ui.prepend(top);
  const monitor = document.createElement('section');
  monitor.id = 'battleMonitor';
  monitor.setAttribute('aria-label', 'ข้อมูลเหตุการณ์ในสนาม');
  monitor.innerHTML = '<div class="battleMonitorHeading"><strong id="battleMonitor_phase"></strong><span id="battleMonitor_elapsed"></span></div><dl><div><dt>เหตุการณ์</dt><dd id="battleMonitor_activity"></dd></div><div><dt>กำลังที่รอด / ลงสนาม</dt><dd id="battleMonitor_forces"></dd></div><div><dt>เป้าหมาย</dt><dd id="battleMonitor_objective"></dd></div><div><dt>กล้อง</dt><dd id="battleMonitor_camera"></dd></div></dl>';
  panel.before(monitor);
  $('brand').onclick = () => selectWorkspace('home');
  top.append(show);
  show.textContent = 'ซ่อน UI';
  show.setAttribute('aria-label', 'ซ่อนหรือแสดงเมนู');
  const mode = document.createElement('select');
  mode.id = 'cameraStyle';
  mode.setAttribute('aria-label', 'รูปแบบกล้อง');
  for (const [v, l] of [['cinematic', 'ภาพยนตร์ · เห็นทั้งทัพ'], ['wide', 'มุมกว้าง · ครบทุกยูนิต'], ['close', 'ใกล้จุดปะทะ · อาจตัดขอบ']]) mode.add(new Option(l, v));
  mode.onchange = () => setCameraStyle(mode.value);
  // A two-state choice should always be a single visible toggle, never a select.
  const display=document.createElement('button');
  display.type='button';display.id='displayMode';display.value='2d';
  display.setAttribute('aria-label','สลับภาพ 2D และ 3D');
  display.onclick=()=>setDisplayMode(displayMode==='2d'?'3d':'2d');
  const view=document.createElement('select');view.id='view3D';view.setAttribute('aria-label','มุมกล้องสามมิติ');
  for(const [v,l] of [['director','ผู้กำกับ · คำนวณฉากอัตโนมัติ'],['orbit','มุมอิสระ · หมุนได้'],['overhead','มุมสูง · มองทั้งสนาม'],['side','มุมข้าง · เห็นแนวรบ'],['ground','มุมต่ำ · ระดับทหาร'],['follow','ติดตามตัวละคร'],['walk','เดินสำรวจ · มุมสายตา'],['fly','บินสำรวจ · กล้องอิสระ']])view.add(new Option(l,v));
  view.onchange=()=>setView3D(view.value);
  const next=document.createElement('button');next.id='followNext';next.textContent='ติดตามทหารคนถัดไป';
  next.onclick=()=>nextFollow();
  const blueFollow=document.createElement('button');blueFollow.id='followBlue';blueFollow.textContent='ติดตามทัพน้ำเงิน';blueFollow.onclick=()=>nextFollow(0);
  const redFollow=document.createElement('button');redFollow.id='followRed';redFollow.textContent='ติดตามทัพแดง';redFollow.onclick=()=>nextFollow(1);
  const g = document.createElement('div');
  g.className = 'settings-grid';
  for (const el of [...settings.children]) if (el.tagName !== 'P') g.append(el);
  const label = document.createElement('div');
  label.className = 'label';
  label.textContent = 'มุมกล้องและการควบคุม';
  g.append(label,display,view,next,blueFollow,redFollow,mode, $('auto'), $('fit'), $('pan'), $('minus'), $('plus'), $('full'), $('reset'), $('clear'));
  display.className='wide';view.className='wide';
  const help = document.createElement('small');
  help.id = 'cameraHelp';
  help.textContent = '3D: เดินสำรวจ/บินสำรวจ = WASD เดิน, ลากเพื่อหัน, ลูกศรหันมุม, Q/E เปลี่ยนระดับบิน, Shift วิ่ง · โหมดอื่น Shift+ลากเลื่อนกล้อง · เปิด Auto จะกลับเข้าฉากหลังหยุดควบคุม';
  g.append(help);
  const filmStatus=document.createElement('small');filmStatus.id='filmStatus';filmStatus.setAttribute('role','status');filmStatus.textContent='กล้อง 2D';g.append(filmStatus);
  settings.insertBefore(g, settings.lastElementChild);
  tools.replaceChildren($('start'), $('togglePanel'), $('speed'), $('orientation'));
  const camBtn = document.createElement('button');
  camBtn.id = 'quickCamera';
  camBtn.textContent = 'กล้อง';
  camBtn.onclick = () => {
    document.body.classList.remove('collapsed');
    document.body.classList.add('editor-open');
    panel.querySelectorAll('.tabs button')[3].click();
    mode.focus({
      preventScroll: true
    });
  };
  tools.append(camBtn);
  const viewBtn=document.createElement('button');viewBtn.id='quickView';viewBtn.textContent='2D / 3D';viewBtn.onclick=()=>setDisplayMode(displayMode==='2d'?'3d':'2d');tools.append(viewBtn);
  // Separate DOM navigation pad; it never becomes part of the recorded canvas.
  const pad=document.createElement('nav');
  pad.id='cameraPad';pad.hidden=true;pad.setAttribute('aria-label','ควบคุมกล้องเดินสำรวจ');
  const controls=[
    ['turnLeft','↶','arrowleft'],['forward','▲','w'],['turnRight','↷','arrowright'],
    ['left','◀','a'],['back','▼','s'],['right','▶','d'],
    ['descend','− สูง','q'],['returnDirector','ผู้กำกับ',null],['ascend','+ สูง','e']
  ];
  for(const [id,label,key] of controls) {
    const button=document.createElement('button');
    button.type='button';button.className='pad-'+id;button.textContent=label;
    button.setAttribute('aria-label',label==='▲'?'เดินหน้า':label==='▼'?'ถอยหลัง':label);
    if(key){
      button.addEventListener('pointerdown',event=>{
        event.preventDefault();button.setPointerCapture?.(event.pointerId);keys.add(key);
      });
      for(const name of ['pointerup','pointercancel','lostpointercapture'])
        button.addEventListener(name,()=>keys.delete(key));
      button.addEventListener('click',()=>{
        if(!battle3D?.roaming)return;
        if(key==='arrowleft')battle3D.orbit(-26,0);
        else if(key==='arrowright')battle3D.orbit(26,0);
        else battle3D.moveFree(key==='w'?1:key==='s'?-1:0,key==='d'?1:key==='a'?-1:0,key==='e'?1:key==='q'?-1:0,.22);
      });
    }else button.onclick=()=>setView3D('director');
    pad.append(button);
  }
  document.body.append(pad);
  $('togglePanel').textContent = 'จัดทัพ';
  $('togglePanel').onclick = () => {
    const open = getComputedStyle(panel).display !== 'none';
    document.body.classList.toggle('collapsed', open);
    document.body.classList.toggle('editor-open', !open && started);
    $('togglePanel').setAttribute('aria-expanded', String(!open));
  };
  $('orientation').title = 'สลับแนวภาพ';
  $('reset').onclick = () => {
    resetWorld();
    fitArmy();
    notify('คืนกองทัพเดิมแล้ว');
  };
  const clear = $('clear').onclick;
  $('clear').onclick = () => {
    if (sim.n && !window.SimVerse && !window.confirm('ล้างกองทัพทั้งหมดหรือไม่?')) return;
    clear();
  }; // host clear remains explicit action without modal
  const translations = {
    balanced: 'สมดุล',
    wide: 'แนวหน้ากว้าง',
    deep: 'แนวลึก',
    wedge: 'หัวลูกศร',
    wall: 'กำแพงโล่',
    square: 'จัตุรัสตั้งรับ',
    crescent: 'พระจันทร์เสี้ยว',
    pincer: 'โอบสองปีก',
    echelon: 'แนวเฉียง',
    loose: 'กระจายตัว',
    block: 'สี่เหลี่ยม',
    line: 'แนวเส้น',
    circle: 'วงกลม',
    auto: 'อัตโนมัติ',
    advance: 'เดินหน้า',
    charge: 'พุ่งโจมตี',
    hold: 'ตั้งรับ',
    flank: 'โอบปีก',
    skirmish: 'รักษาระยะ',
    grass: 'ทุ่งหญ้า',
    sand: 'ทะเลทราย',
    snow: 'หิมะ',
    high: 'สูง',
    low: 'ต่ำ'
  };
  for (const id of ['formation0', 'formation1', 'order0', 'order1', 'shape', 'quality', 'theme']) for (const o of $(id).options) if (translations[o.value]) o.textContent = translations[o.value];
  const builder = $('builder'),
    left = document.createElement('div'),
    right = document.createElement('div'),
    columns = document.createElement('div');
  columns.className = 'builderColumns';
  left.className = 'builderColumn';
  right.className = 'builderColumn';
  left.append(builder.querySelector('small'), $('armyGrid'), $('armyTotal'));
  right.append(builder.querySelector('.label'), $('tacticalGrid'), $('tacticNote'));
  const actions = document.createElement('div');
  actions.id = 'builderActions';
  actions.append($('generate'));
  builder.querySelector('small:last-child')?.remove();
  columns.append(left, right);
  builder.append(columns);
  panel.append(actions);
  const gen = $('generate').onclick;
  $('generate').onclick = () => {
    if ($('generate').disabled) return;
    gen();
    updateButtons();
  };
  for (const b of $('presets').querySelectorAll('button')) {
    const click = b.onclick;
    b.onclick = () => {
      click();
      document.body.classList.add('collapsed');
      document.body.classList.remove('editor-open');
      updateButtons();
    };
  }
  const originalShow = show.onclick;
  show.onclick = () => {
    originalShow();
    refreshHideButton();
  };
  refreshDeck();
}
function refreshHideButton() {
  const b = $('show');
  if (!$('topDeck')) return;
  if (hidden) {
    $('ui').append(b);
    b.textContent = 'แสดง UI';
  } else {
    $('topDeck').append(b);
    b.textContent = 'ซ่อน UI';
  }
}
