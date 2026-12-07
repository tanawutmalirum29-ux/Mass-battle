import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../game/js/audio.js', import.meta.url), 'utf8');

function environment({ supported = true, pendingResume = false } = {}) {
  const calls = [], contexts = [], elements = new Map();
  class Events {
    constructor() { this.listeners = new Map(); }
    addEventListener(name, handler) {
      const handlers = this.listeners.get(name) || new Set();
      handlers.add(handler); this.listeners.set(name, handlers);
    }
    removeEventListener(name, handler) { this.listeners.get(name)?.delete(handler); }
    emit(name, detail = {}) { for (const handler of this.listeners.get(name) || []) handler({ type: name, ...detail }); }
  }
  class Param {
    constructor(value = 0) { this.value = value; }
    setValueAtTime(value) { this.value = value; }
    exponentialRampToValueAtTime(value) { this.value = value; }
    setTargetAtTime(value) { this.value = value; }
    cancelScheduledValues() {}
  }
  class Node {
    constructor(context, kind) {
      this.context = context; this.kind = kind; this.connections = new Set();
      for (const property of ['gain', 'frequency', 'Q', 'pan', 'threshold', 'knee', 'ratio', 'attack', 'release']) this[property] = new Param();
      context.nodes.push(this);
    }
    connect(other) { this.connections.add(other); return other; }
    disconnect(other) { if (other) this.connections.delete(other); else this.connections.clear(); }
    start(when = 0) { this.started = when; calls.push('source-start'); }
    stop(when = 0) {
      this.stopped = when;
      if (when <= this.context.currentTime) this.onended?.();
    }
  }
  class Context extends Events {
    constructor() {
      super(); this.nodes = []; this.state = 'suspended'; this.currentTime = 0;
      this.sampleRate = 8000; this.destination = new Node(this, 'destination');
      this.captureCount = 0; this.closeCount = 0; contexts.push(this);
    }
    createGain() { return new Node(this, 'gain'); }
    createDynamicsCompressor() { return new Node(this, 'compressor'); }
    createBiquadFilter() { return new Node(this, 'filter'); }
    createConvolver() { return new Node(this, 'convolver'); }
    createStereoPanner() { return new Node(this, 'panner'); }
    createBufferSource() { return new Node(this, 'buffer-source'); }
    createOscillator() { return new Node(this, 'oscillator'); }
    createBuffer(channels, length) {
      const data = Array.from({ length: channels }, () => new Float32Array(length));
      return { getChannelData: index => data[index] };
    }
    createMediaStreamDestination() {
      this.captureCount++;
      const node = new Node(this, 'capture');
      const track = { enabled: true, readyState: 'live', stop() { this.readyState = 'ended'; } };
      node.stream = { getAudioTracks: () => [track], getTracks: () => [track] };
      return node;
    }
    resume() {
      calls.push('resume');
      if (pendingResume) return new Promise(() => {});
      this.state = 'running'; this.emit('statechange'); return Promise.resolve();
    }
    close() { this.closeCount++; this.state = 'closed'; return Promise.resolve(); }
    advance(seconds) {
      this.currentTime += seconds;
      for (const node of [...this.nodes]) if (node.stopped !== undefined && node.stopped <= this.currentTime) node.onended?.();
    }
  }
  class Element extends Events {
    constructor(tag) { super(); this.tagName = tag.toUpperCase(); this.style = {}; this.playAttempts = []; }
    setAttribute() {}
    append(...children) { for (const child of children) elements.set(child.id, child); }
    play() {
      calls.push('play');
      return new Promise((resolve, reject) => this.playAttempts.push({ resolve, reject }));
    }
    pause() { this.emit('pause'); }
  }
  const document = new Events(), window = new Events();
  document.hidden = false;
  document.createElement = tag => new Element(tag);
  document.getElementById = id => elements.get(id) || null;
  document.body = new Element('body');
  window.AudioContext = supported ? Context : undefined;
  const sandbox = { document, window, navigator: {}, performance: { now: () => 2000 }, console, Math };
  vm.createContext(sandbox);
  vm.runInContext(source, sandbox);
  const audio = sandbox.createBattleAudio({ canvas: new Element('canvas') });
  return { audio, document, window, context: contexts[0], contexts, calls,
    player: elements.get('live-audio'), button: elements.get('unlock-audio') };
}

const playing = { phase: 'playing', running: true, time: 1, population: 2000, movingCount: 1000 };
const events = Array.from({ length: 64 }, (_, index) => ({
  kind: ['melee', 'arrow', 'cast', 'impact', 'stomp'][index % 5],
  type: [1, 3, 5, 5, 4][index % 5], x: 100 + index, y: 200, team: index % 2, weight: 1
}));

test('capture exists at construction and survives pause/reset with one speaker route', () => {
  const { audio, context, player, contexts } = environment();
  const originalStream = audio.capture.stream;
  assert.equal(context.captureCount, 1);
  assert.equal(audio.direct.connections.has(context.destination), true);
  audio.unlock();
  player.emit('playing');
  assert.equal(audio.direct.gain.value, 0);
  player.emit('waiting');
  assert.equal(audio.direct.gain.value, 1);
  assert.equal(originalStream.getAudioTracks()[0].readyState, 'live');
  audio.update(playing);
  audio.step(events, { x: 100, y: 100, width: 1000, height: 500 });
  assert.ok(audio.getDiagnostics().activeSources > 0);
  audio.update({ ...playing, running: false });
  assert.equal(audio.getDiagnostics().activeSources, 0);
  for (let i = 0; i < 10; i++) audio.reset(i);
  assert.equal(audio.context, context);
  assert.equal(audio.capture.stream, originalStream);
  assert.equal(context.captureCount, 1);
  assert.equal(contexts.length, 1);
  assert.equal(context.closeCount, 0);
});

test('unlock requests resume and media playback synchronously without awaiting permission', () => {
  const { audio, calls, button } = environment({ pendingResume: true });
  assert.equal(audio.unlock(), undefined);
  assert.deepEqual(calls.slice(0, 2), ['resume', 'play']);
  assert.equal(button.hidden, false);
});

test('an old rejected play request cannot overwrite newer successful playback', async () => {
  const { audio, player } = environment();
  audio.unlock();
  audio.unlock();
  player.emit('playing');
  player.playAttempts[0].reject(new Error('old attempt'));
  await Promise.resolve();
  assert.equal(audio.getDiagnostics().livePlaying, true);
  assert.equal(audio.direct.gain.value, 0);
  player.emit('pause');
  assert.equal(audio.direct.gain.value, 1);
});

test('dense combat stays within the voice budget and reset removes scheduled cues', () => {
  const { audio, context } = environment();
  audio.unlock();
  for (let i = 0; i < 240; i++) {
    audio.update({ ...playing, time: 1 + i / 60 });
    audio.step(events, { x: 100, y: 100, width: 1000, height: 500 });
    assert.ok(audio.getDiagnostics().activeSources <= audio.getDiagnostics().maxVoices);
    context.advance(1 / 60);
  }
  audio.reset(123);
  audio.update({ phase: 'intro', running: true, time: 0, introTime: 0, population: 2000 });
  assert.ok(audio.getDiagnostics().activeSources > 0);
  audio.reset(123);
  assert.equal(audio.getDiagnostics().activeSources, 0);
  assert.equal(audio.getDiagnostics().ambienceSources, 0);
  assert.equal(audio.capture.stream.getAudioTracks()[0].readyState, 'live');
});

test('footsteps require movement and the result cue plays once despite running false', () => {
  const { audio, context } = environment();
  audio.unlock();
  audio.update({ ...playing, movingCount: 0 });
  assert.equal(audio.getDiagnostics().activeSources, 2);
  audio.update(playing);
  assert.equal(audio.getDiagnostics().activeSources, 4);
  audio.update({ phase: 'finished', running: false, time: 12, winner: 0 });
  const count = audio.getDiagnostics().activeSources;
  assert.equal(count, 8);
  audio.update({ phase: 'finished', running: false, time: 12, winner: 0 });
  assert.equal(audio.getDiagnostics().activeSources, count);
  context.advance(2);
  assert.equal(audio.getDiagnostics().activeSources, 0);
});

test('a film ending stays silent instead of playing the battlefield victory fanfare',()=>{
  const {audio}=environment();
  audio.unlock();audio.update({...playing,story:true,ambience:'room'});
  assert.equal(audio.getDiagnostics().activeSources,2,'only room ambience before a foot contact');
  audio.update({phase:'finished',running:false,time:336,story:true});
  assert.equal(audio.getDiagnostics().activeSources,0,'no battle result cue under film credits');
});

test('story foley follows contacts and master volume changes the permanent capture mix',()=>{
  const {audio}=environment();audio.unlock();
  audio.update({...playing,story:true,ambience:'room',movingCount:100});
  assert.equal(audio.getDiagnostics().activeSources,2,'a crowd is not a marching loop');
  audio.footstep(.025,.1,true);
  assert.equal(audio.getDiagnostics().activeSources,4);
  const capture=audio.capture,mix=audio.mix;
  audio.setVolume(.5);assert.equal(audio.volume,.5);assert.equal(mix.gain.value,.36);
  audio.setVolume(0);assert.equal(mix.gain.value,0);
  audio.setVolume(NaN);assert.equal(audio.volume,0);
  audio.setVolume(4);assert.equal(audio.volume,1);
  audio.reset();assert.equal(audio.capture,capture);assert.equal(audio.mix,mix);
  audio.footstep();assert.equal(audio.getDiagnostics().activeSources,0,'no foley while paused');
});

test('hidden pages stop voices; returning to a paused game does not start simulation audio', () => {
  const { audio, document, window } = environment();
  audio.unlock();
  audio.update(playing);
  document.hidden = true;
  document.emit('visibilitychange');
  assert.equal(audio.getDiagnostics().activeSources, 0);
  audio.update(playing);
  assert.equal(audio.getDiagnostics().activeSources, 0);
  audio.update({ ...playing, running: false });
  document.hidden = false;
  window.emit('pageshow');
  assert.equal(audio.getDiagnostics().activeSources, 0);
});

test('unsupported audio is harmless and final disposal stops capture only once', () => {
  const missing = environment({ supported: false });
  missing.audio.unlock();
  missing.audio.update(playing);
  missing.audio.step(events);
  missing.audio.reset(42);
  assert.equal(missing.audio.context, null);
  assert.equal(missing.audio.supported, false);
  assert.equal(missing.button.disabled, true);
  const { audio, context } = environment();
  audio.unlock(); audio.update(playing);
  const stream = audio.capture.stream;
  audio.dispose(); audio.dispose();
  assert.equal(context.closeCount, 1);
  assert.equal(stream.getAudioTracks()[0].readyState, 'ended');
  assert.equal(audio.getDiagnostics().activeSources, 0);
});
