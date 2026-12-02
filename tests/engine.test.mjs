import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../game/js/engine.js', import.meta.url), 'utf8');
const runtime = vm.createContext({ Math, Number, Array, Float32Array, Int32Array, Uint8Array });
vm.runInContext(`${source}\nglobalThis.engine = { Battle, Pool, TYPES, MAX, W, H, DT, formationSlots, fitSlots };`, runtime);
const { Battle, Pool, TYPES, MAX, W, H, DT, formationSlots, fitSlots } = runtime.engine;

function duel(seed = 42) {
  const battle = new Battle();
  battle.seed = seed;
  battle.reset();
  battle.formation(0, 1, 25, 1800, 1300);
  battle.formation(1, 1, 25, 2200, 1300);
  battle.rebuild();
  battle.captureDeployment();
  return battle;
}

function combatState(battle) {
  const data = { rng: battle.rng, tick: battle.tick, time: battle.time, winner: battle.winner };
  for (const key of ['x', 'y', 'hp', 'cool', 'target', 'alive', 'velocityX', 'velocityY']) {
    data[key] = Array.from(battle[key].slice(0, battle.n));
  }
  data.count = Array.from(battle.count);
  return data;
}

test('decorative effects and saturated particle pools never change battle results', () => {
  const normal = duel();
  const decorated = duel();
  decorated.damageNumbers = true;
  for (let tick = 0; tick < 1800; tick++) {
    for (let n = 0; n < 20; n++) decorated.particle(100, 100, n % 4, n % 2);
    normal.step();
    decorated.step();
  }
  assert.notEqual(normal.winner, null, 'the comparison should include the final winner');
  assert.deepEqual(combatState(decorated), combatState(normal));
  assert.notEqual(decorated.visualRng, normal.visualRng);
});

test('the same seed and deployment reproduce positions, damage, cooldowns and targeting', () => {
  const first = duel(317);
  const restarted = duel(317);
  for (let tick = 0; tick < 400; tick++) {
    first.step();
    restarted.step();
  }
  assert.deepEqual(combatState(restarted), combatState(first));
  restarted.seed = 317;
  restarted.reset();
  restarted.formation(0, 1, 25, 1800, 1300);
  restarted.formation(1, 1, 25, 2200, 1300);
  restarted.rebuild();
  restarted.captureDeployment();
  for (let tick = 0; tick < 400; tick++) restarted.step();
  assert.deepEqual(combatState(restarted), combatState(first));
});

test('projectile lead uses the preceding completed tick instead of render interpolation state', () => {
  const battle = new Battle();
  battle.add(0, 3, 500, 500);
  battle.add(1, 1, 700, 500);
  battle.velocityX[1] = 30;
  battle.velocityY[1] = -10;
  battle.px[1] = battle.x[1];
  battle.py[1] = battle.y[1];
  assert.equal(battle.shoot(0, 1), true);
  const target = [battle.shots.a.tx[0], battle.shots.a.ty[0]];
  assert.ok(target[0] > 700);
  assert.ok(target[1] < 500);
  battle.px[1] -= 50;
  battle.py[1] += 50;
  assert.equal(battle.shoot(0, 1), true);
  assert.deepEqual([battle.shots.a.tx[1], battle.shots.a.ty[1]], target);
});

test('last airborne projectiles resolve before a winner is declared', () => {
  const battle = new Battle();
  battle.add(0, 3, 500, 500);
  battle.add(1, 3, 700, 500);
  battle.shoot(1, 0);
  battle.shots.a.dmg[0] = 100;
  battle.hit(1, 1000, 0, 0, 0, 0);
  battle.step();
  assert.equal(battle.winner, null);
  for (let tick = 0; tick < 60 && battle.winner === null; tick++) battle.step();
  assert.equal(battle.winner, 2);
  assert.deepEqual(Array.from(battle.count), [0, 0]);
  assert.equal(battle.shots.n, 0);
});

test('an invalid or one-sided deployment cannot leave an endless running battle', () => {
  const battle = new Battle();
  assert.equal(battle.add(2, 1, 100, 100), false);
  assert.equal(battle.add(0, 99, 100, 100), false);
  assert.equal(battle.add(0, 1, NaN, 100), false);
  assert.equal(battle.formation(0, 1, Infinity, 100, 100), 0);
  assert.equal(battle.formation(0, 1, 2, 100, 100, 'block', {points: [[0, 0], [NaN, 1]]}), 0);
  assert.equal(battle.n, 0);
  assert.equal(battle.formation(0, 1, 5, 100, 100, 'block', {points: [[0, 0]]}), 1);
  assert.equal(battle.n, 1);
  battle.step();
  assert.equal(battle.winner, 0);
});

test('arrow impacts account for troop size instead of a universal 24-unit hit area', () => {
  function impact(type) {
    const battle = new Battle();
    battle.add(0, 3, 500, 500);
    battle.add(1, type, 700, 500);
    battle.cool.fill(99);
    battle.tactic[0] = battle.tactic[1] = 1;
    battle.shoot(0, 1);
    battle.shots.a.tx[0] = 720;
    battle.shots.a.dur[0] = DT / 2;
    battle.step();
    return battle.hp[1];
  }
  assert.equal(impact(1), TYPES[1].hp, 'an arrow landing well outside a knight should miss');
  assert.ok(impact(4) < TYPES[4].hp, 'the same landing position still intersects a giant');
});

test('a slowly approaching army is not declared stalemate before it reaches its opponent', () => {
  const battle = new Battle();
  battle.add(0, 4, 120, 1300);
  battle.add(1, 4, 3880, 1300);
  battle.tactic[0] = 3;
  battle.tactic[1] = 1;
  battle.rebuild();
  battle.captureDeployment();
  for (let tick = 0; tick < 1900; tick++) battle.step();
  assert.ok(battle.time > 60);
  assert.equal(battle.lastHit, 0, 'the armies have not reached contact yet');
  assert.equal(battle.winner, null);
  assert.ok(battle.lastProgress > 50);
});

test('two distant stationary armies resolve as a stalemate', () => {
  const battle = new Battle();
  battle.add(0, 1, 200, 1300);
  battle.add(1, 1, 3800, 1300);
  battle.tactic[0] = battle.tactic[1] = 1;
  battle.rebuild();
  battle.captureDeployment();
  for (let tick = 0; tick < 1850 && battle.winner === null; tick++) battle.step();
  assert.equal(battle.winner, 2);
  assert.equal(battle.reason, 'Stalemate');
  assert.equal(battle.movingCount, 0);
});

test('result effects finish without advancing the battle clock or replaying sound events', () => {
  const battle = new Battle();
  battle.add(0, 1, 100, 100);
  battle.particle(100, 100, 2, 0);
  battle.flash[0] = .12;
  battle.attack[0] = .19;
  battle.step();
  assert.ok(Math.abs(battle.flash[0] - (.12 - DT)) < 1e-6, 'active tick must decay the flash timer only once');
  assert.ok(Math.abs(battle.attack[0] - (.19 - DT)) < 1e-6, 'active tick must decay the attack timer only once');
  const time = battle.time;
  battle.soundEvent('stomp', 4, 100, 100, 0);
  for (let tick = 0; tick < 30; tick++) battle.step();
  assert.equal(battle.winner, 0);
  assert.equal(battle.time, time);
  assert.equal(battle.fx.n, 0);
  assert.equal(battle.flash[0], 0, 'terminal hit highlights should settle');
  assert.equal(battle.attack[0], 0, 'terminal attack poses and arcs should settle');
  assert.equal(battle.soundEvents.length, 0);
});

test('sound events are bounded, event driven and do not consume combat randomness', () => {
  const battle = new Battle();
  const random = battle.rng;
  for (let n = 0; n < 10000; n++) battle.soundEvent('melee', 1, n, n, n % 2);
  assert.equal(battle.soundEvents.length, 64);
  assert.equal(battle.rng, random);
  battle.reset();
  assert.equal(battle.soundEvents.length, 0);
  battle.add(0, 1, 500, 500);
  battle.add(1, 1, 518, 500);
  battle.cool[0] = battle.cool[1] = 0;
  battle.step();
  assert.ok(battle.soundEvents.some(event => event.kind === 'melee'));
});

test('10,000-unit armies stay within typed-array capacity and finite battlefield bounds', () => {
  const battle = new Battle();
  battle.formation(0, 1, 5000, 1300, 1300);
  battle.formation(1, 2, 5000, 2700, 1300);
  battle.rebuild();
  battle.captureDeployment();
  assert.equal(battle.add(0, 1, 200, 200), false);
  for (let tick = 0; tick < 12; tick++) battle.step();
  assert.equal(battle.n, MAX);
  for (let i = 0; i < battle.n; i++) {
    assert.ok(Number.isFinite(battle.x[i]) && battle.x[i] >= 0 && battle.x[i] <= W);
    assert.ok(Number.isFinite(battle.y[i]) && battle.y[i] >= 0 && battle.y[i] <= H);
  }
  assert.ok(battle.soundEvents.length <= 64);
  assert.ok(battle.movingCount > 0);
});

test('empty formations and stale pool indices cannot corrupt storage', () => {
  assert.equal(formationSlots(NaN, 'wedge').length, 0);
  assert.equal(formationSlots(-3, 'wedge').length, 0);
  assert.equal(fitSlots([], 10, 100, 100).width, 0);
  const pool = new Pool(2, 'x y');
  pool.remove(0);
  assert.equal(pool.n, 0);
  pool.add();
  pool.a.x[0] = 17;
  pool.remove(3);
  assert.equal(pool.n, 1);
  assert.equal(pool.a.x[0], 17);
});
