/*
 * Procedural battlefield sound. No downloads, microphone, or combat RNG.
 * The context and capture stream exist before SimVerse registration and remain
 * stable across reset, pause, layout changes, and recording preparation.
 */
function createBattleAudio({ canvas } = {}) {
  const MAX_VOICES = 48;
  const MIN_GAIN = 0.0001;
  const sources = new Set();
  const listeners = [];
  const cooldowns = new Map();
  let context = null, capture = null, mix = null, direct = null;
  let effects = null, ambience = null, compressor = null, limiter = null;
  let reverb = null, reverbSend = null, reverbImpulse = null, noise = null, brown = null;
  let livePlaying = false, disposed = false, attempt = 0, generation = 0;
  let rng = 0x51f15e, phase = 'deployment', wasRunning = false;
  let introPlayed = false, chargePlayed = false, resultPlayed = false;
  let lastMarch = -1, lastTime = 0, activity = 0, lastRecovery = -1;
  let wind = null, distant = null, errorMessage = '';
  let volume = 1;
  const audioElement = document.getElementById('live-audio') || document.createElement('audio');
  const unlockButton = document.getElementById('unlock-audio') || document.createElement('button');
  audioElement.id = 'live-audio';
  audioElement.setAttribute('playsinline', '');
  audioElement.preload = 'none';
  audioElement.hidden = true;
  unlockButton.id = 'unlock-audio';
  unlockButton.type = 'button';
  unlockButton.setAttribute('aria-label', 'แตะเพื่อเปิดเสียงประกอบ');
  unlockButton.style.cssText = 'position:fixed;right:max(12px,env(safe-area-inset-right));bottom:max(76px,env(safe-area-inset-bottom));z-index:50;max-width:calc(100% - 24px);padding:10px 14px;border:1px solid #d2bd8659;border-radius:24px;background:#14201eee;color:#ead9b2;font:12px system-ui,sans-serif;box-shadow:0 5px 20px #0005;cursor:pointer';
  // These controls must survive Hosted UI and never become part of Canvas capture.
  document.body.append(audioElement, unlockButton);

  function random() {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 4294967296;
  }
  function listen(target, name, handler, options) {
    target.addEventListener(name, handler, options);
    listeners.push(() => target.removeEventListener(name, handler, options));
  }
  function trackReady() {
    return !!capture?.stream.getAudioTracks().some(track => track.enabled && track.readyState === 'live');
  }
  function status() {
    if (disposed || context?.state === 'closed') return 'ระบบเสียงปิดแล้ว · โหลดเกมใหม่เพื่อคืนเสียง';
    if (!context || !capture) return errorMessage || 'เบราว์เซอร์นี้ไม่รองรับเสียง Web Audio';
    if (!trackReady()) return 'สตรีมเสียงไม่พร้อม · โหลดเกมใหม่เพื่อคืนเสียง';
    if (context.state !== 'running') return 'แตะภาพเพื่อเปิดเสียง';
    return livePlaying ? 'ระบบเสียงทำงาน · สตรีมบันทึกพร้อม' : 'ใช้ช่องเสียงสำรอง · แตะเพื่อเปิดเสียงสด';
  }
  function refreshPrompt() {
    const unavailable = !context || !capture || disposed || context.state === 'closed';
    unlockButton.disabled = unavailable;
    unlockButton.hidden = !unavailable && context.state === 'running' && livePlaying;
    unlockButton.textContent = unavailable ? status() : '♫ แตะเพื่อเปิดเสียงประกอบ';
    unlockButton.title = status();
  }
  function setLivePlaying(value) {
    livePlaying = value === true;
    // Capture always receives the mix. Only the speaker route changes.
    if (direct && context?.state !== 'closed') {
      direct.gain.cancelScheduledValues(context.currentTime);
      direct.gain.setValueAtTime(livePlaying ? 0 : 1, context.currentTime);
    }
    refreshPrompt();
  }
  function setVolume(value) {
    if(!Number.isFinite(Number(value)))return;
    volume=Math.max(0,Math.min(1,Number(value)));
    if(mix&&context?.state!=='closed'){
      mix.gain.cancelScheduledValues(context.currentTime);
      mix.gain.setTargetAtTime(.72*volume,context.currentTime,.025);
    }
  }
  function unlock() {
    if (disposed || !context || !capture || context.state === 'closed') {
      refreshPrompt();
      return;
    }
    if (context.state === 'running' && livePlaying) return;
    const ticket = ++attempt;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* optional iOS hint */ }
    // Both requests are initiated synchronously in the same trusted gesture.
    // Neither this method nor any SDK callback waits for permission.
    try {
      const resumed = context.resume();
      resumed?.then(() => { if (ticket === attempt) refreshPrompt(); }, () => {
        if (ticket === attempt) refreshPrompt();
      });
    } catch { refreshPrompt(); }
    try {
      if (audioElement.srcObject !== capture.stream) audioElement.srcObject = capture.stream;
      const played = audioElement.play();
      played?.catch(() => { if (ticket === attempt) setLivePlaying(false); });
    } catch { if (ticket === attempt) setLivePlaying(false); }
  }

  function buildNoise() {
    const length = Math.ceil(context.sampleRate * 2);
    noise = context.createBuffer(1, length, context.sampleRate);
    brown = context.createBuffer(1, length, context.sampleRate);
    const whiteSamples = noise.getChannelData(0), brownSamples = brown.getChannelData(0);
    let previous = 0;
    for (let i = 0; i < length; i++) {
      const sample = random() * 2 - 1;
      whiteSamples[i] = sample;
      previous = (previous + sample * .025) / 1.025;
      brownSamples[i] = previous * 4.5;
    }
  }
  try {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (Context) {
      context = new Context({ latencyHint: 'interactive' });
      capture = context.createMediaStreamDestination();
      mix = context.createGain();
      effects = context.createGain();
      ambience = context.createGain();
      direct = context.createGain();
      compressor = context.createDynamicsCompressor();
      limiter = context.createDynamicsCompressor();
      mix.gain.value = .72;
      effects.gain.value = .82;
      ambience.gain.value = .8;
      compressor.threshold.value = -20;
      compressor.knee.value = 16;
      compressor.ratio.value = 4;
      compressor.attack.value = .004;
      compressor.release.value = .22;
      limiter.threshold.value = -3;
      limiter.knee.value = 1;
      limiter.ratio.value = 20;
      limiter.attack.value = .001;
      limiter.release.value = .08;
      effects.connect(mix);
      ambience.connect(mix);
      mix.connect(compressor);
      compressor.connect(limiter);
      limiter.connect(direct);
      direct.connect(context.destination);
      limiter.connect(capture);
      buildNoise();
      // A short, quiet, synthesized field reflection gives impacts some space.
      reverb = context.createConvolver();
      reverbSend = context.createGain();
      const impulse = context.createBuffer(2, Math.ceil(context.sampleRate * .48), context.sampleRate);
      reverbImpulse = impulse;
      for (let channel = 0; channel < 2; channel++) {
        const data = impulse.getChannelData(channel);
        for (let i = 0; i < data.length; i++) data[i] = (random() * 2 - 1) * Math.pow(1 - i / data.length, 3) * .35;
      }
      reverb.buffer = impulse;
      reverbSend.gain.value = .1;
      effects.connect(reverbSend);
      reverbSend.connect(reverb);
      reverb.connect(mix);
    }
  } catch (error) {
    errorMessage = 'สร้างระบบเสียงไม่ได้ · ลองโหลดเกมใหม่';
    try { capture?.stream.getTracks().forEach(track => track.stop()); } catch { /* failed initialization */ }
    try { context?.close()?.catch(() => {}); } catch { /* already closed */ }
    context = null;
    capture = null;
  }

  function cleanVoice(voice) {
    if (!sources.delete(voice)) return;
    voice.source.onended = null;
    for (const node of voice.nodes) { try { node.disconnect(); } catch { /* already disconnected */ } }
  }
  function stopVoice(voice) {
    if (!sources.has(voice)) return;
    // Includes sources scheduled in the future; there are no wall-clock timers.
    if (!voice.stopped) {
      voice.stopped = true;
      try { voice.source.stop(); } catch { /* already ended */ }
    }
    cleanVoice(voice);
  }
  function stopAll() {
    for (const voice of [...sources]) stopVoice(voice);
    wind = null;
    distant = null;
    // Clear the field reflection's tail too: old-round sound must not leak into
    // the initial recording frame. Only this internal effect node is replaced.
    if (!disposed && reverb && reverbSend && context?.state !== 'closed') {
      try {
        reverbSend.disconnect(reverb);
        reverb.disconnect();
        reverb = context.createConvolver();
        reverb.buffer = reverbImpulse;
        reverbSend.connect(reverb);
        reverb.connect(mix);
      } catch { /* the dry path and permanent capture route remain available */ }
    }
  }
  function canPlay() { return !!context && context.state === 'running' && !disposed && !document.hidden; }

  // layer: waveform, start/end Hz, seconds, peak gain, optional delay.
  function layer(wave, from, to, duration, gain, delay = 0, pan = 0, group = 'effect') {
    if (!canPlay() || sources.size >= MAX_VOICES) return null;
    const now = context.currentTime, start = now + delay, end = start + duration;
    const noisy = wave === 'noise' || wave === 'brown';
    const source = noisy ? context.createBufferSource() : context.createOscillator();
    const envelope = context.createGain();
    const filter = noisy ? context.createBiquadFilter() : null;
    const panner = context.createStereoPanner ? context.createStereoPanner() : null;
    const nodes = [source, envelope];
    const voice = { source, envelope, nodes, group, stopped: false, generation };
    if (noisy) {
      source.buffer = wave === 'brown' ? brown : noise;
      source.loop = duration > 1.8;
      filter.type = wave === 'brown' ? 'lowpass' : 'bandpass';
      filter.Q.value = .7;
      source.connect(filter);
      filter.connect(envelope);
      nodes.push(filter);
    } else {
      source.type = wave;
      source.connect(envelope);
    }
    const frequency = (filter || source).frequency;
    frequency.setValueAtTime(Math.max(24, from), start);
    frequency.exponentialRampToValueAtTime(Math.max(24, to), end);
    envelope.gain.setValueAtTime(MIN_GAIN, start);
    envelope.gain.exponentialRampToValueAtTime(Math.max(MIN_GAIN, gain), start + Math.min(.012, duration * .1));
    envelope.gain.exponentialRampToValueAtTime(MIN_GAIN, end);
    if (panner) {
      panner.pan.value = Math.max(-.9, Math.min(.9, pan));
      envelope.connect(panner);
      panner.connect(effects);
      nodes.push(panner);
    } else envelope.connect(effects);
    sources.add(voice);
    source.onended = () => cleanVoice(voice);
    try {
      if (noisy) source.start(start, random() * .8);
      else source.start(start);
      source.stop(end + .015);
      return voice;
    } catch { stopVoice(voice); return null; }
  }
  function atmosphereVoice(buffer, frequency, gain, pan) {
    if (!canPlay() || sources.size >= MAX_VOICES) return null;
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), envelope = context.createGain();
    const panner = context.createStereoPanner ? context.createStereoPanner() : null;
    source.buffer = buffer;
    source.loop = true;
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    envelope.gain.value = MIN_GAIN;
    source.connect(filter);
    filter.connect(envelope);
    const nodes = [source, filter, envelope];
    if (panner) {
      panner.pan.value = pan;
      envelope.connect(panner);
      panner.connect(ambience);
      nodes.push(panner);
    } else envelope.connect(ambience);
    const voice = { source, envelope, nodes, group: 'ambience', stopped: false, generation };
    sources.add(voice);
    source.onended = () => cleanVoice(voice);
    source.start(context.currentTime, random());
    envelope.gain.setTargetAtTime(gain, context.currentTime, .16);
    return voice;
  }
  function play(kind, type, level, pan) {
    const pitch = .9 + random() * .2;
    const add = (wave, from, to, duration, gain, delay = 0) => layer(wave, from * pitch, to * pitch, duration, gain * level, delay, pan);
    if (kind === 'arrow') {
      add('noise', 2400, 850, .13, .065);
      add('triangle', 640, 290, .055, .018);
    } else if (kind === 'cast') {
      add('noise', 420, 2100, .22, .07);
      add('triangle', 180, 440, .18, .04);
    } else if (kind === 'stomp') {
      add('sine', 78, 27, .38, .2);
      add('brown', 1050, 180, .42, .3);
      add('noise', 1100, 320, .09, .12);
    } else if (kind === 'impact' && type === 5) {
      add('brown', 1600, 160, .62, .3);
      add('sine', 108, 32, .45, .2);
      add('noise', 2300, 600, .15, .12);
    } else if (kind === 'impact') {
      add('brown', 1200, 380, .09, .13);
      add('sine', 160, 75, .10, .05);
    } else if (type === 1) {
      add('sine', 1430, 1270, .17, .07);
      add('sine', 2270, 1990, .105, .026);
      add('noise', 2300, 850, .048, .07);
    } else if (type === 2) {
      add('noise', 2000, 500, .085, .065);
      add('triangle', 330, 170, .075, .045);
      add('sine', 1810, 1570, .07, .026);
    } else {
      add('brown', 1050, 260, .075, .11);
      add('triangle', 165, 70, .075, .035);
    }
  }
  function horn(short = false) {
    layer('sawtooth', 130.81, 130.81, short ? .36 : .75, .045, 0, -.15, 'cue');
    layer('triangle', 196, 196, short ? .42 : .85, .05, .035, .15, 'cue');
    layer('sine', 65.4, 65.4, short ? .35 : .7, .06, 0, 0, 'cue');
    layer('brown', 500, 80, .2, .15, short ? 0 : .2, 0, 'cue');
  }
  function result(winner) {
    const notes = winner === 2 ? [196, 174.61, 146.83] : [196, 246.94, 293.66, 392];
    notes.forEach((note, index) => {
      layer('triangle', note, note, .28 + index * .07, .08, index * .16, (index - 1.5) * .09, 'cue');
      layer('sine', note * .5, note * .5, .3 + index * .06, .04, index * .16, 0, 'cue');
    });
  }

  function step(events, view = {}) {
    if (!canPlay() || !wasRunning || phase !== 'playing' || !Array.isArray(events) || !events.length) return;
    const groups = new Map();
    // Combine dense simultaneous actions instead of creating a voice per soldier.
    for (const event of events) {
      if (!event || !['melee', 'arrow', 'cast', 'impact', 'stomp'].includes(event.kind)) continue;
      const key = event.kind + ':' + event.type;
      let group = groups.get(key);
      if (!group) { group = { kind: event.kind, type: event.type, x: 0, y: 0, weight: 0 }; groups.set(key, group); }
      const weight = Math.max(.1, Math.min(20, Number(event.weight) || 1));
      group.x += (Number(event.x) || 0) * weight;
      group.y += (Number(event.y) || 0) * weight;
      group.weight += weight;
    }
    const now = context.currentTime;
    const priority = group => group.kind === 'stomp' || group.kind === 'impact' && group.type === 5 ? 3 : group.kind === 'cast' ? 2 : 1;
    const ordered = [...groups.entries()].sort((a, b) => priority(b[1]) - priority(a[1]));
    let emitted = 0;
    for (const [key, group] of ordered) {
      const spacing = priority(group) === 3 ? .15 : group.kind === 'melee' ? .065 : .09;
      if (now - (cooldowns.get(key) ?? -Infinity) < spacing || emitted >= 4 || sources.size > MAX_VOICES - 4) continue;
      const dx = group.x / group.weight - (Number(view.x) || 0), dy = group.y / group.weight - (Number(view.y) || 0);
      const width = Math.max(100, Number(view.width) || 2000), height = Math.max(100, Number(view.height) || 1200);
      const pan = view.portrait ? -dy / (height * .55) : dx / (width * .55);
      const distance = Math.hypot(dx / width, dy / height);
      const level = (.65 + Math.min(.6, Math.log1p(group.weight) * .14)) / (1 + distance * .75);
      play(group.kind, group.type, level, pan);
      cooldowns.set(key, now);
      emitted++;
      activity = Math.min(1, activity + .055 * Math.sqrt(group.weight));
    }
  }

  function update(state = {}) {
    const nextPhase = ['deployment', 'prepared', 'intro', 'playing', 'finished'].includes(state.phase) ? state.phase : 'deployment';
    const running = state.running === true && (nextPhase === 'playing' || nextPhase === 'intro');
    const time = Number.isFinite(state.time) ? state.time : 0;
    const elapsed = Math.max(0, Math.min(.2, time - lastTime));
    lastTime = time;
    activity *= Math.exp(-elapsed * 2.2);
    if (wasRunning && !running || phase !== nextPhase && ['prepared', 'deployment', 'finished'].includes(nextPhase)) stopAll();
    phase = nextPhase;
    wasRunning = running;
    if (phase === 'finished') {
      if (!resultPlayed) { resultPlayed = true; if (canPlay()&&!state.story) result(state.winner); }
      return;
    }
    if (!running) return;
    if (phase === 'intro' && !introPlayed) {
      introPlayed = true;
      if (canPlay() && (Number(state.introTime) || 0) < .3) horn(false);
    }
    if (phase === 'playing' && !chargePlayed) {
      chargePlayed = true;
      if (canPlay() && time < .3 && !state.story) horn(true);
    }
    if (!canPlay()) return;
    if (!wind) wind = atmosphereVoice(brown, 380, .055, -.28);
    if (!distant) distant = atmosphereVoice(noise, 280, .002, .28);
    const population = Math.max(0, Number(state.population) || 0);
    if (distant) distant.envelope.gain.setTargetAtTime(.002 + activity * .026 * Math.min(1, Math.sqrt(population / 1200)), context.currentTime, .15);
    if(wind&&state.story){
      const ambienceLevel=state.ambience==='room'?.007:state.ambience==='river'?.032:state.ambience==='street'?.022:.04;
      wind.envelope.gain.setTargetAtTime(state.hush?Math.min(.008,ambienceLevel):ambienceLevel,context.currentTime,.22);
      if(distant)distant.envelope.gain.setTargetAtTime(state.ambience==='room'?.0005:.0015,context.currentTime,.22);
    }
    // A conversation with one walking person must not acquire a whole army's
    // marching loop. Story footsteps are emitted from actual foot contacts.
    if(state.hush||state.story)return;
    // March cadence follows simulation progress and actual moving troops.
    const moving = Math.max(0, Number(state.movingCount) || 0);
    if (phase === 'playing' && moving > 0 && (lastMarch < 0 || time - lastMarch >= .22) && sources.size < MAX_VOICES - 2) {
      lastMarch = time;
      const level = Math.min(.13, .02 + Math.sqrt(moving) * .002);
      const pan = random() * 1.3 - .65;
      layer('brown', 600, 100, .075, level, 0, pan, 'march');
      layer('noise', 1300, 500, .045, level * .22, .012, pan, 'march');
    }
  }
  function footstep(level=.025,pan=0,hard=false) {
    if(!canPlay()||!wasRunning||phase!=='playing')return;
    const gain=Math.max(0,Math.min(.07,Number(level)||0));
    layer('brown',hard?900:540,hard?220:120,.07,gain,0,pan,'footstep');
    if(hard)layer('noise',1900,700,.025,gain*.22,.008,pan,'footstep');
  }
  function reset(seed = 42) {
    generation++;
    stopAll();
    cooldowns.clear();
    rng = ((Number(seed) >>> 0) ^ 0x51f15e) >>> 0;
    phase = 'deployment';
    wasRunning = introPlayed = chargePlayed = resultPlayed = false;
    lastMarch = -1;
    lastTime = activity = 0;
  }
  function recover() {
    if (disposed || document.hidden || !context) return;
    const now = performance.now();
    if (now - lastRecovery < 700) return;
    lastRecovery = now;
    // Best effort only; failure leaves the real in-frame gesture prompt visible.
    unlock();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    attempt++;
    stopAll();
    for (const remove of listeners.splice(0)) remove();
    try { audioElement.pause(); audioElement.srcObject = null; } catch { /* teardown */ }
    try { capture?.stream.getTracks().forEach(track => track.stop()); } catch { /* teardown */ }
    for (const node of [effects, ambience, reverbSend, reverb, mix, compressor, limiter, direct]) {
      try { node?.disconnect(); } catch { /* teardown */ }
    }
    try { context?.close()?.catch(() => {}); } catch { /* teardown */ }
    refreshPrompt();
  }

  listen(audioElement, 'playing', () => setLivePlaying(true));
  for (const event of ['pause', 'ended', 'waiting', 'stalled', 'error', 'emptied']) listen(audioElement, event, () => setLivePlaying(false));
  listen(unlockButton, 'click', event => { if (event.isTrusted) unlock(); });
  const gesture = event => { if (event.isTrusted && !event.repeat) unlock(); };
  // Pointer/touch releases satisfy mobile playback policy; key presses cover desktop.
  listen(document, 'pointerup', gesture, { capture: true, passive: true });
  listen(document, 'touchend', gesture, { capture: true, passive: true });
  listen(document, 'keydown', gesture, { capture: true, passive: true });
  if (context) listen(context, 'statechange', refreshPrompt);
  listen(document, 'visibilitychange', () => {
    if (document.hidden) stopAll();
    else recover();
  });
  listen(window, 'pageshow', recover);
  listen(window, 'pagehide', event => {
    if (event.persisted) stopAll();
    else dispose();
  });
  refreshPrompt();
  return {
    context, capture, mix, direct, unlock, status, step, update, reset, dispose, setVolume, footstep,
    get volume() { return volume; },
    get supported() { return !!context && !!capture && !disposed; },
    getDiagnostics() {
      return { phase, activeSources: sources.size, ambienceSources: [...sources].filter(source => source.group === 'ambience').length,
        maxVoices: MAX_VOICES, generation, livePlaying, speakerRoute: livePlaying ? 'media' : 'direct',
        contextState: context?.state || 'unavailable', captureReady: trackReady() };
    }
  };
}
