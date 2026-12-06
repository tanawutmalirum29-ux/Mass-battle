'use strict';

// This describes a prepared scene, not whether Studio's encoder is recording.
// SDK v9 has no recording-stop/cancel callback; never use it as an input lock.
let recordingPrepared = false;
let registeredWithSDK = false;
let studioControls = null;
let legacyStudio = false;

function recordingPrepare() {
  if (menuPage) throw Error('เลือกสนามรบหรือภาพยนตร์ก่อนบันทึก');
  // Creator controls live outside the capture canvas. Recording must preserve
  // the user's view choice, including across the normal reset helpers.
  const cleanView = captureClean;
  if (typeof filmMode !== 'undefined' && filmMode) {
    if(typeof storyVideoBeginTake==='function')storyVideoBeginTake();
    resetStoryFilm();
    setCaptureClean(cleanView);
    recordingPrepared = true;
    running = false; acc = 0; last = 0;
    updateButtons(); render(1);
    return;
  }
  flushArmyEdit();
  resetWorld();
  setCaptureClean(cleanView);
  if (!sim.count[0] || !sim.count[1]) {
    throw new Error('วางทหารอย่างน้อยหนึ่งตัวให้ครบทั้งสองฝ่ายก่อนบันทึก');
  }
  if (introEnabled) prepareIntro(false);
  running = false;
  acc = 0;
  last = 0;
  recordingPrepared = true;
  updateButtons();
  render(1);
}

function recordingLaunch() {
  if (menuPage) throw Error('เลือกสนามรบหรือภาพยนตร์ก่อนบันทึก');
  // Current-scene resume keeps the simulation, camera and intro progress.
  // A prepared restart (including a cancelled preparation) starts only once.
  if(filmMode&&typeof storyVideo!=='undefined'&&storyVideo.enabled&&(!recordingPrepared||!storyVideo.active)){
    const cleanView=captureClean;storyVideoBeginTake();resetStoryFilm();setCaptureClean(cleanView);
  }
  recordingPrepared = false;
  setPaused(false);
  last = 0;
  render(1);
}

function audioRegistration() {
  if (typeof battleAudio === 'undefined' || !battleAudio?.context) return {};
  return {
    audioContext: battleAudio.context,
    ...(battleAudio.capture?.stream ? { audioStream: battleAudio.capture.stream } : {})
  };
}

function audioStatus() {
  if (typeof battleAudio === 'undefined' || !battleAudio) return 'เบราว์เซอร์นี้ไม่รองรับเสียง';
  return String(battleAudio.status()).slice(0, 240);
}

function battleStatus() {
  if (typeof filmMode !== 'undefined' && filmMode) return storyFilmStatus();
  if (sim.winner !== null) return sim.winner === 2 ? 'เสมอ' : sim.winner === 0 ? 'ทัพน้ำเงินชนะ' : 'ทัพแดงชนะ';
  if (recordingPrepared) return 'เตรียมฉากแล้ว · รอเริ่มบันทึก';
  if (intro) return running ? 'ฉากเปิด' : 'พักฉากเปิด';
  return running ? 'กำลังรบ' : started ? 'หยุดชั่วคราว' : 'จัดกองทัพ';
}

// One read-only summary feeds both the standalone monitor and Studio's status
// controls. Reading it never advances the simulation or draws creator text.
function battleMonitorInfo() {
  const time = seconds => {
    const whole = Math.max(0, Math.floor(seconds || 0));
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  };
  const story = sim.story;
  const phase = battleStatus();
  const forces = `น้ำเงิน ${fmt(sim.count[0])}/${fmt(sim.initial[0])} · แดง ${fmt(sim.count[1])}/${fmt(sim.initial[1])}`;
  const camera = typeof displayMode === 'undefined' || displayMode === '2d'
    ? '2D · มุมบน' : battle3D?.status || '3D · กำลังเตรียม';
  const elapsed = intro ? `ฉากเปิด ${time(intro.t)} / ${time(intro.duration)}`
    : `เวลารบ ${time(sim.time)}${story ? ` · เหลือ ${time(story.config.timeLimit - sim.time)}` : ''} · ความเร็ว ${speed}×`;
  const objective = story ? `คุ้มกันจอมเวท · ปิดประตู ${story.rings}/3 วง · คลื่นซอมบี้ ${fmt(story.spawned)}/${fmt(story.config.total)}`
    : 'ให้กำลังอีกฝ่ายหมดสนาม · หากทั้งสองฝ่ายหมดพร้อมกันจะเสมอ';
  const orders = {auto:'อัตโนมัติ',advance:'เดินหน้า',charge:'พุ่งโจมตี',hold:'ตั้งรับ',flank:'โอบปีก',skirmish:'รักษาระยะ'};
  const order = team => orders[$(`order${team}`).value] || $('order' + team).value;
  let activity = `คำสั่งน้ำเงิน: ${order(0)} · แดง: ${order(1)}`;
  let result = 'ยังไม่จบ';
  if (sim.winner !== null) {
    const reasons = {MageFallen:'จอมเวทล้มลง',GateSealed:'ปิดประตูสำเร็จ',SealTimeout:'หมดเวลาก่อนปิดประตู',Stalemate:'ไม่มีความคืบหน้าในการรบ'};
    result = `${phase}${reasons[sim.reason] ? ' · ' + reasons[sim.reason] : ''} · ${forces} · ${time(sim.time)}`;
    activity = result;
  } else if (recordingPrepared) activity = 'เตรียมเฟรมแรกแล้ว · เวลาในสนามหยุดรอเริ่มบันทึก';
  else if (intro) activity = 'กำลังแนะนำกองทัพก่อนเริ่มรบ';
  else if (!started) activity = `พร้อม ${fmt(sim.count[0] + sim.count[1])} หน่วย · รอเริ่มรบ`;
  else if (story?.channeling) activity = `จอมเวทกำลังผนึกวงที่ ${Math.min(3, story.rings + 1)} · ${Math.round(story.progress * 100)}%`;
  else if (story && sim.time < story.interruptedUntil) activity = 'การผนึกถูกขัดจังหวะ · ทหารกำลังคุ้มกันจอมเวท';
  else if (sim.lastHit > 0 && sim.time - sim.lastHit < 2.8) activity = `กำลังปะทะ · กระสุนกลางอากาศ ${fmt(sim.shots.n)}`;
  else if (sim.shots.n > 0) activity = `โจมตีระยะไกล · กระสุนกลางอากาศ ${fmt(sim.shots.n)}`;
  if (started && !running && sim.winner === null && !recordingPrepared) activity = `หยุดพัก · ${activity}`;
  return {phase, elapsed, forces, activity, objective, camera, result};
}

function buildBattleSceneControls() {
  const groups = {
    monitor: '01 · เหตุการณ์ในสนาม', camera: '02 · กล้อง 2D/3D', battle: '03 · การรบ',
    blue: '04 · จัดทัพน้ำเงิน', red: '05 · จัดทัพแดง',
    placement: '06 · วางทัพเอง', scenarios: '07 · ฉากสำเร็จรูป',
    visuals: '08 · ภาพและแนวจอ',
    cinematic: '09 · ฉากเปิด–จบและเสียง', diagnostics: '10 · สถานะ'
  };
  const action = (id, group, label, apply, disabled) => ({
    id, group: groups[group], label, kind: 'action', apply,
    ...(disabled ? { disabled } : {})
  });
  const toggle = (id, group, label, read, apply) => ({
    id, group: groups[group], label, kind: 'boolean', read, apply
  });
  const number = (id, group, label, min, max, step, read, apply, disabled) => ({
    id, group: groups[group], label, kind: 'number', min, max, step, read,
    ...(disabled?{disabled,lockDuringRecording:true,input:'keypad'}:{}),
    apply(value) {
      if (!Number.isFinite(value) || value < min || value > max) throw new Error('ค่าอยู่นอกช่วงที่กำหนด');
      apply(value);
    }
  });
  const select = (id, group, label, options, read, apply, disabled) => ({
    id, group: groups[group], label, kind: 'select', options, read,
    ...(disabled?{disabled,lockDuringRecording:true}:{}),
    apply(value) {
      if (!options.some(option => option.value === value)) throw new Error('ตัวเลือกไม่ถูกต้อง');
      apply(value);
    }
  });
  const status = (id, group, label, read) => ({
    id, group: groups[group], label, kind: 'status', read: () => String(read()).slice(0, 240)
  });
  const options = id => [...$(id).options].map(option => ({ value: option.value, label: option.textContent }));
  const pick = (id, value) => {
    const element = $(id);
    element.value = value;
    element.onchange?.({ target: element });
  };
  const refresh = apply => value => { apply(value); updateButtons(); };
  const placementLocked = () => armyEditLocked();
  const liveDeploymentAction=(id,group,label,apply,disabled)=>({...action(id,group,label,apply,disabled),lockDuringRecording:true});
  const controls = [
    status('battleStatus', 'monitor', 'สถานะการรบ', battleStatus),
    status('battleTiming', 'monitor', 'เวลาของเหตุการณ์', () => battleMonitorInfo().elapsed),
    status('liveCounts', 'monitor', 'กำลังที่รอด / ลงสนาม', () => battleMonitorInfo().forces),
    status('battleActivity', 'monitor', 'กำลังเกิดอะไรขึ้น', () => battleMonitorInfo().activity),
    status('battleObjective', 'monitor', 'เป้าหมาย', () => battleMonitorInfo().objective),
    action('start', 'battle', 'เริ่ม / หยุด / เล่นต่อ', start, () => sim.winner === null && !canContinueBattle()),
    toggle('pause', 'battle', 'หยุดชั่วคราว', () => !running, setPaused),
    action('restart', 'battle', 'เริ่มใหม่จากทัพเดิม', () => $('reset').click()),
    action('clear', 'battle', 'ล้างสนาม', () => $('clear').click()),
    select('speed', 'battle', 'ความเร็ว', options('speed'), () => String(speed), value => pick('speed', value)),
    status('draftTotals', 'battle', 'จำนวนทหารก่อนเริ่มรบ', () => $('armyTotal').textContent),
    liveDeploymentAction('generate', 'battle', 'จัดทัพอัตโนมัติใหม่', ()=>generateArmies(), () => deploymentLocked()||$('generate').disabled)
  ];
  for (let team = 0; team < 2; team++) {
    const group = team ? 'red' : 'blue';
    for (let kind = 0; kind < TYPES.length; kind++) {
      const id = `army${team}_${kind}`;
      controls.push(number(id, group, TYPES[kind].name, 0, MAX, 1,
        () => armyCounts()[team][kind],value=>editArmyCount(team,kind,value),armyEditLocked));
    }
    controls.push(
      select(`formation${team}`, group, 'รูปขบวน', options(`formation${team}`), () => $(`formation${team}`).value, value => {
        if(armyEditLocked())throw Error('เริ่มใหม่ก่อนเปลี่ยนรูปขบวน');
        if($(`formation${team}`).value!==value)pick(`formation${team}`,value);
      },armyEditLocked),
      select(`order${team}`, group, 'คำสั่งการรบ', options(`order${team}`), () => $(`order${team}`).value, value => pick(`order${team}`, value))
    );
  }
  controls.push(
    select('team', 'placement', '1 · ทีม', [{ value: '0', label: 'น้ำเงิน' }, { value: '1', label: 'แดง' }], () => String(selectedTeam), value => {
      $(value === '0' ? 'blue' : 'red').click();
    },placementLocked),
    select('unit', 'placement', '2 · ตัวละคร', TYPES.map((type, index) => ({ value: String(index), label: type.name })), () => String(selectedType), value => $('unit' + value).click(),placementLocked),
    number('amount', 'placement', '3 · จำนวน', 1, MAX, 1, () => placementAmount, setPlacementAmount,placementLocked),
    status('placementHint', 'placement', '4 · แตะสนามเพื่อวาง', () => placementLocked()?'เริ่มใหม่หรือเลือกฉากปกติก่อนวาง':`${selectedTeam?'แดง':'น้ำเงิน'} · ${TYPES[selectedType].name} × ${fmt(placementAmount)} · ${panMode?'เปิดโหมดวาง':'พร้อมวาง · ลากเพื่อเลื่อนกล้อง'}`),
    liveDeploymentAction('deploy', 'placement', 'เปิดโหมดวาง', () => armPlacement(), placementLocked),
    liveDeploymentAction('undo', 'placement', 'ย้อนการวางล่าสุด', () => $('undo').click(), () => $('undo').disabled || placementLocked()),
    select('shape', 'placement', 'รูปขบวน (เพิ่มเติม)', options('shape'), () => $('shape').value, value => pick('shape', value),placementLocked),
    ...[...$('presets').querySelectorAll('button')].map((button, index) => action('preset' + index, 'scenarios', button.textContent, () => button.click())),
    select('displayMode','camera','มิติภาพ',[{value:'2d',label:'2D · มุมบน'},{value:'3d',label:'3D · สนามรบสามมิติ'}],()=>typeof displayMode==='undefined'?'2d':displayMode,value=>setDisplayMode(value)),
    select('view3D','camera','เลือกมุมกล้อง',[
      {value:'director',label:'ผู้กำกับ · อัตโนมัติ'},
      {value:'orbit',label:'มุมอิสระ'},
      {value:'overhead',label:'มุมสูงทั้งทัพ'},
      {value:'side',label:'มุมข้างแนวรบ'},
      {value:'ground',label:'มุมต่ำระดับทหาร'},
      {value:'follow',label:'ติดตามทหาร'},
      {value:'walk',label:'เดินสำรวจ (WASD)'},
      {value:'fly',label:'บินสำรวจ (WASD + Q/E)'}
    ],()=>typeof battle3D==='undefined'?'director':battle3D?.view||'director',value=>setView3D(value)),
    action('shotDirector','camera','🎬 กล้องผู้กำกับ',()=>setView3D('director')),
    action('shotOverview','camera','มุมสูง',()=>setView3D('overhead')),
    action('shotSide','camera','มุมข้าง',()=>setView3D('side')),
    action('shotGround','camera','ระดับทหาร',()=>setView3D('ground')),
    action('freeWalk','camera','เดินสำรวจสนาม',()=>setView3D('walk')),
    action('freeFly','camera','บินสำรวจสนาม',()=>setView3D('fly')),
    action('walkForward','camera','เดินหน้า',()=>moveCameraStep(1,0,0)),
    action('walkBack','camera','ถอยหลัง',()=>moveCameraStep(-1,0,0)),
    action('walkLeft','camera','เลื่อนไปซ้าย',()=>moveCameraStep(0,-1,0)),
    action('walkRight','camera','เลื่อนไปขวา',()=>moveCameraStep(0,1,0)),
    action('turnCameraLeft','camera','หันซ้าย',()=>moveCameraStep(0,0,0,-65)),
    action('turnCameraRight','camera','หันขวา',()=>moveCameraStep(0,0,0,65)),
    action('flyUp','camera','บินขึ้น',()=>{if(!battle3D?.roaming)setView3D('fly');moveCameraStep(0,0,1);}),
    action('flyDown','camera','บินลง',()=>{if(!battle3D?.roaming)setView3D('fly');moveCameraStep(0,0,-1);}),
    status('filmStatus','monitor','ฉากที่กล้องกำลังถ่าย',()=>battleMonitorInfo().camera),
    status('cameraPosition','camera','พิกัดกล้อง',()=>typeof battle3D!=='undefined'&&battle3D?.roaming?'X '+Math.round(battle3D.freeEye[0])+' · Y '+Math.round(battle3D.freeEye[1])+' · ระดับ '+Math.round(battle3D.freeEye[2]):'เลือกเดินสำรวจหรือบินสำรวจเพื่อเคลื่อนที่เอง'),
    action('followNext','camera','ติดตามทหารคนถัดไป',()=>nextFollow()),
    action('followBlue','camera','ติดตามทหารน้ำเงิน',()=>nextFollow(0)),
    action('followRed','camera','ติดตามทหารแดง',()=>nextFollow(1)),
    select('cameraStyle', 'camera', 'รูปแบบมุมกล้อง', options('cameraStyle'), () => cameraStyle, setCameraStyle),
    toggle('auto', 'camera', 'ติดตามฉากอัตโนมัติตลอด (กลับเข้าเฟรมหลังลาก)', () => auto, value => setAutoCamera(value)),
    toggle('pan', 'camera', 'เลื่อนกล้องแทนวางทัพ', () => panMode, refresh(value => { panMode = value; })),
    action('fit', 'camera', 'มองเห็นทั้งกองทัพ', () => $('fit').click()),
    action('zoomIn', 'camera', 'ซูมเข้า', () => $('plus').click()),
    action('zoomOut', 'camera', 'ซูมออก', () => $('minus').click()),
    select('resolution', 'visuals', 'แนวจอ / ความละเอียด', options('resolution'), () => $('resolution').value, setResolution),
    number('seed', 'visuals', 'Seed การรบ', 0, 4294967295, 1, () => seed, value => { seed = Math.floor(value) >>> 0; resetWorld(); }),
    select('quality', 'visuals', 'คุณภาพภาพ', options('quality'), () => quality, value => pick('quality', value)),
    select('theme', 'visuals', 'พื้นสนาม', options('theme'), () => theme, value => pick('theme', value)),
    toggle('hud', 'visuals', 'แถบข้อมูลในภาพ', () => hud, refresh(value => { hud = value; })),
    toggle('numbers', 'visuals', 'ตัวเลขความเสียหาย', () => damageNumbers, refresh(value => { damageNumbers = value; sim.damageNumbers = value; })),
    toggle('cleanView', 'visuals', 'ซ่อนเมนูในเกม', () => captureClean, setCaptureClean),
    toggle('intro', 'cinematic', 'ฉากเปิดคลิป', () => introEnabled, setIntro),
    toggle('outro', 'cinematic', 'ฉากสรุปผลท้ายคลิป', () => outroEnabled, refresh(value => { outroEnabled = value; })),
    select('introLength', 'cinematic', 'ระยะเวลาฉากเปิด', options('introLength'), () => String(introDuration), value => pick('introLength', value)),
    action('introPreview', 'cinematic', 'ดูตัวอย่างฉากเปิด', previewIntro, () => started || sim.winner !== null || !sim.count[0] || !sim.count[1]),
    status('audioStatus', 'cinematic', 'สถานะเสียง · แตะสนามเพื่อเปิดเสียง', audioStatus),
    status('gameNotice', 'diagnostics', 'ข้อความ', () => $('notice').textContent || 'พร้อม'),
    status('perf', 'diagnostics', 'FPS / ประสิทธิภาพ', () => $('stats').textContent || 'กำลังวัด…'),
    status('result', 'monitor', 'ผลการแข่งขัน', () => battleMonitorInfo().result)
  );
  // Group order comes from descriptor insertion order in older Studio builds.
  // Keep the live monitor and camera ahead of army configuration.
  const priority = group => group === groups.monitor ? 0 : group === groups.camera ? 1 : 2;
  controls.sort((a,b)=>priority(a.group)-priority(b.group));
  if (controls.length > 96) throw new Error('Scene controls exceed the SimVerse SDK limit');
  return controls;
}

function buildSceneControls() {
  const series = filmMode && !menuPage ? seriesForStory(storyPlayer.story) : filmSeries.find(item=>item.id===menuPage);
  const options = [{value:'home',label:'หน้าแรก'},{value:'battle',label:'จัดทัพและสู้รบ'},{value:'films',label:'เลือกภาพยนตร์'}];
  if (menuPage==='films') options.push(...filmSeries.map(item=>({value:item.id,label:item.title})));
  if (series) options.push({value:series.id,label:series.title},...series.episodes.map(({story})=>({value:story.id,label:episodeLabel(story)})));
  const workspace = { id:'workspace', group:'00 · Mass Battle', label:series?'เลือกตอน':menuPage==='films'?'เลือกเรื่อง':'เลือกโหมดหรือภาพยนตร์', kind:'select', options,
    read:()=>menuPage || (filmMode ? storyPlayer.story.id : 'battle'), apply:selectWorkspace, lockDuringRecording:true };
  const controls=menuPage ? [] : filmMode ? buildStorySceneControls() : buildBattleSceneControls();
  if (controls.length >= 96) throw Error('Scene controls exceed the SimVerse SDK limit');
  return [workspace,...controls];
}

function refreshStudioControls() {
  if (!studioControls) return;
  let controls=buildSceneControls();
  if (legacyStudio) {
    const ids=new Set(['workspace','start','pause','restart','clear','speed','resolution','seed','auto','fit','hud','numbers','intro','outro','introLength','order0','order1','chapter','storyReference','storySnapshot']);
    controls=controls.filter(c=>ids.has(c.id)).map(({group,disabled,...control})=>control);
  }
  // Studio reads this same array after each command, including a mode change.
  studioControls.splice(0,studioControls.length,...controls);
}

function register() {
  const sdk = window.SimVerse;
  if (!sdk || typeof sdk.register !== 'function' || registeredWithSDK) return;
  legacyStudio = !(Number(sdk.version) >= 7);
  studioControls = [];
  refreshStudioControls();
  if (!legacyStudio) {
    sdk.register({
      canvas, ...audioRegistration(),
      voice:{read:()=>storyVoiceStudioRead(),apply:pack=>storyVoiceStudioApply(pack)},
      recording: { prepareRestart: recordingPrepare, launch: recordingLaunch, onCaptureStart(ctx) { if(typeof storyVideoCaptureStart==='function')storyVideoCaptureStart(ctx); } },
      scene: {
        setHostedUI(enabled) {
          // Visibility only. Do not touch the simulation, pointer mode or audio.
          document.body.classList.toggle('studio-hosted', enabled === true);
        },
        controls:studioControls
      }
    });
  } else {
    sdk.register({canvas, ...audioRegistration(),
      recording:{prepareRestart:recordingPrepare,launch:recordingLaunch}, scene:{controls:studioControls}});
  }
  registeredWithSDK = true;
}
