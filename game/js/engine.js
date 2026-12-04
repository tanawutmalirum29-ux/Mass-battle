'use strict';

const MAX = 10000,
  W = 4000,
  H = 2600,
  CELL = 36,
  GW = Math.ceil(W / CELL),
  GH = Math.ceil(H / CELL),
  GC = GW * GH,
  DT = 1 / 30,
  TAU = Math.PI * 2;
const TYPES = [{
  name: 'ซอมบี้',
  role: 'รุมโจมตี',
  hp: 32,
  dmg: 8,
  speed: 80,
  range: 3,
  cd: .66,
  r: 5,
  armor: 0,
  kind: 0
}, {
  name: 'อัศวิน',
  role: 'เกราะและโล่',
  hp: 125,
  dmg: 24,
  speed: 48,
  range: 5,
  cd: .84,
  r: 7,
  armor: .30,
  kind: 0
}, {
  name: 'พลหอก',
  role: 'โจมตีระยะประชิดไกล',
  hp: 80,
  dmg: 22,
  speed: 55,
  range: 19,
  cd: .92,
  r: 6,
  armor: .1,
  kind: 0
}, {
  name: 'พลธนู',
  role: 'ยิงระยะไกล',
  hp: 45,
  dmg: 20,
  speed: 56,
  range: 260,
  cd: 1.35,
  r: 5.5,
  armor: 0,
  kind: 1
}, {
  name: 'ยักษ์',
  role: 'กระแทกเป็นวงกว้าง',
  hp: 2600,
  dmg: 85,
  speed: 34,
  range: 14,
  cd: 1.55,
  r: 19,
  armor: .18,
  kind: 0
}, {
  name: 'จอมเวท',
  role: 'ลูกไฟระเบิด',
  hp: 65,
  dmg: 60,
  speed: 43,
  range: 230,
  cd: 2.1,
  r: 6.5,
  armor: 0,
  kind: 2
}];
const PRESETS = [['ยักษ์ 10 · ซอมบี้ 2,000', 4, 10, 0, 2000], ['พลธนู 500 · ซอมบี้ 3,000', 3, 500, 0, 3000], ['อัศวิน 100 · อัศวิน 100', 1, 100, 1, 100], ['จอมเวท 50 · ซอมบี้ 5,000', 5, 50, 0, 5000], ['มหาสงคราม · 10,000 นาย', 1, 5000, 2, 5000], ['ผสมเหล่าทัพ · 2,400 นาย', -1, 1200, -1, 1200]];
const FORMATIONS = [['balanced', 'Balanced ranks', 'Steady advance'], ['wide', 'Wide front', 'Broad advance'], ['deep', 'Deep column', 'Concentrated charge'], ['wedge', 'Arrow wedge', 'Spearhead charge'], ['wall', 'Shield wall', 'Hold position'], ['square', 'Defensive square', 'Hold perimeter'], ['crescent', 'Crescent', 'Advance around edges'], ['pincer', 'Double wing', 'Flanking approach'], ['echelon', 'Echelon', 'Staggered advance'], ['loose', 'Loose ranks', 'Dispersed advance']];
const ORDERS = [['auto', 'Auto order'], ['advance', 'Advance'], ['charge', 'Charge'], ['hold', 'Hold ground'], ['flank', 'Flank'], ['skirmish', 'Skirmish']];
const teamOrders = ['auto', 'auto'];
function orderCode(shape, order) {
  if (order !== 'auto') return {
    advance: 3,
    charge: 5,
    hold: 1,
    flank: 2,
    skirmish: 4
  }[order] ?? 3;
  return ['wall', 'square'].includes(shape) ? 1 : ['wedge', 'deep'].includes(shape) ? 5 : ['pincer', 'crescent'].includes(shape) ? 2 : shape === 'loose' ? 4 : shape === 'block' || shape === 'line' || shape === 'circle' ? 0 : 3;
}
function formationSlots(n, mode) {
  n = Number.isFinite(n) ? Math.min(MAX, Math.max(0, Math.floor(n))) : 0;
  if (!n) return [];
  let a = [],
    cols = Math.max(1, Math.ceil(Math.sqrt(n * ({
      wide: 3.6,
      wall: 4,
      deep: .32,
      pincer: 2.3,
      crescent: 2,
      echelon: 1.5,
      loose: 1.4,
      line: 6
    }[mode] || 1.35))));
  if (mode === 'wedge') {
    let left = n,
      row = 0;
    while (left) {
      let count = Math.min(left, 2 * row + 1);
      for (let j = 0; j < count; j++) a.push([-row, j - (count - 1) / 2]);
      left -= count;
      row++;
    }
  } else if (mode === 'square') {
    let side = Math.max(1, Math.ceil(Math.sqrt(n * 1.5))),
      rings = [];
    for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
      let ring = Math.min(x, y, side - 1 - x, side - 1 - y);
      rings.push([x - (side - 1) / 2, y - (side - 1) / 2, ring]);
    }
    rings.sort((a, b) => a[2] - b[2] || b[0] - a[0] || a[1] - b[1]);
    a = rings.slice(0, n).map(v => v.slice(0, 2));
  } else if (mode === 'circle') {
    for (let i = 0; i < n; i++) {
      let angle = i * 2.399963,
        r = Math.sqrt(i) * .64;
      a.push([Math.cos(angle) * r, Math.sin(angle) * r]);
    }
    a.sort((a, b) => b[0] - a[0]);
  } else {
    let rows = Math.ceil(n / cols);
    for (let r = 0; r < rows; r++) {
      let count = Math.min(cols, n - r * cols);
      for (let j = 0; j < count; j++) {
        let y = j - (count - 1) / 2,
          x = -r,
          edge = Math.abs(y) / Math.max(1, cols / 2);
        if (mode === 'crescent') x += edge * edge * Math.max(2, cols * .28);
        if (mode === 'pincer') {
          x += edge * Math.max(2, cols * .28);
          y += (y < 0 ? -1 : 1) * Math.max(1, cols * .14);
        }
        if (mode === 'echelon') x += y * .42;
        if (mode === 'loose') x += j % 2 * .5;
        a.push([x, y]);
      }
    }
  }
  return a;
}
function fitSlots(slots, gap, maxW, maxH) {
  if (!slots.length) return {scale: gap, points: [], width: 0, height: 0};
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const [x, y] of slots) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  let scale = Math.min(gap, maxW / Math.max(1, maxX - minX), maxH / Math.max(1, maxY - minY)),
    cx = (minX + maxX) / 2,
    cy = (minY + maxY) / 2;
  return {
    scale,
    points: slots.map(([x, y]) => [(x - cx) * scale, (y - cy) * scale]),
    width: (maxX - minX) * scale,
    height: (maxY - minY) * scale
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  F = () => new Float32Array(MAX),
  I = () => new Int32Array(MAX),
  B = () => new Uint8Array(MAX);
class Pool {
  constructor(cap, fields) {
    this.cap = cap;
    this.n = 0;
    this.a = {};
    for (const f of fields.split(' ')) this.a[f] = new Float32Array(cap);
  }
  add() {
    return this.n < this.cap ? this.n++ : -1;
  }
  remove(i) {
    if (!Number.isInteger(i) || i < 0 || i >= this.n) return;
    const j = --this.n;
    for (const k in this.a) this.a[k][i] = this.a[k][j];
  }
  clear() {
    this.n = 0;
  }
}
class Battle {
  constructor() {
    this.x = F();
    this.y = F();
    this.px = F();
    this.py = F();
    // Completed-tick velocities keep projectile leading independent of update order.
    this.velocityX = F();
    this.velocityY = F();
    this.hp = F();
    this.cool = F();
    this.kx = F();
    this.ky = F();
    this.sepX = F();
    this.sepY = F();
    this.flash = F();
    this.angle = F();
    this.previousAngle = F();
    this.attack = F();
    // Presentation samples these records across fixed ticks, including during pause.
    this.travel = F();
    this.previousTravel = F();
    this.struckAt = F();
    this.fellAt = F();
    this.homeX = F();
    this.homeY = F();
    this.tactic = B();
    this.defaultTactic = B();
    this.route = B();
    this.charged = B();
    this.team = B();
    this.type = B();
    this.alive = B();
    this.target = I();
    this.next = I();
    this.head = [new Int32Array(GC), new Int32Array(GC)];
    this.occupied = [new Int32Array(GC), new Int32Array(GC)];
    this.occN = [0, 0];
    this.nearest = [new Int32Array(GC), new Int32Array(GC)];
    this.fieldEpoch = [-1, -1];
    this.queue = new Int32Array(GC);
    this.epoch = 0;
    this.count = [0, 0];
    this.initial = [0, 0];
    this.cx = [0, 0];
    this.cy = [0, 0];
    this.spawnCX = [W / 2, W / 2];
    this.spawnCY = [H / 2, H / 2];
    this.spawnHalfY = [0, 0];
    this.shots = new Pool(12000, 'x y sx sy tx ty age dur team kind dmg');
    this.fx = new Pool(2400, 'x y vx vy life max kind team size');
    this.nums = new Pool(320, 'x y life dmg');
    this.soundEvents = [];
    this.soundPool = Array.from({length: 64}, () => ({kind: '', type: 0, x: 0, y: 0, team: 0, weight: 1}));
    this.seed = 42;
    this.reset();
  }
  reset() {
    this.story = null;
    this.n = 0;
    this.alive.fill(0);
    this.count.fill(0);
    this.initial.fill(0);
    this.time = 0;
    this.lastHit = 0;
    this.lastProgress = 0;
    this.closestArmyGap = Infinity;
    this.movingCount = 0;
    this.reason = "";
    this.tick = 0;
    this.rng = this.seed >>> 0;
    this.visualRng = (this.rng ^ 0x9e3779b9) >>> 0;
    this.shots.clear();
    this.fx.clear();
    this.nums.clear();
    this.winner = null;
    this.events = [0, 0, 0];
    this.soundEvents.length = 0;
    this.shake = 0;
    this.hotX = W / 2;
    this.hotY = H / 2;
    this.hotN = 0;
    this.decal = null;
    this.damageNumbers = false;
    this.rebuild();
  }
  rnd() {
    this.rng = Math.imul(this.rng, 1664525) + 1013904223 >>> 0;
    return this.rng / 4294967296;
  }
  visualRnd() {
    // Decorative effects must never change damage, cooldowns, or future deployments.
    this.visualRng = Math.imul(this.visualRng, 1664525) + 1013904223 >>> 0;
    return this.visualRng / 4294967296;
  }
  soundEvent(kind, type, x, y, team, weight = 1) {
    const event = this.soundPool[this.soundEvents.length];
    if (!event) return;
    event.kind = kind;
    event.type = type;
    event.x = x;
    event.y = y;
    event.team = team;
    event.weight = weight;
    this.soundEvents.push(event);
  }
  add(t, k, x, y) {
    if (this.n >= MAX || (t !== 0 && t !== 1) || !Number.isInteger(k) || !TYPES[k] || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    let i = this.n++,
      s = TYPES[k];
    this.x[i] = this.px[i] = clamp(x, s.r, W - s.r);
    this.y[i] = this.py[i] = clamp(y, s.r, H - s.r);
    this.type[i] = k;
    this.team[i] = t;
    this.alive[i] = 1;
    this.hp[i] = s.hp;
    this.cool[i] = this.rnd() * s.cd;
    this.kx[i] = this.ky[i] = this.sepX[i] = this.sepY[i] = this.flash[i] = this.attack[i] = 0;
    this.previousTravel[i] = this.travel[i] = 0;
    this.struckAt[i] = -Infinity;
    this.fellAt[i] = -Infinity;
    this.velocityX[i] = this.velocityY[i] = 0;
    this.previousAngle[i] = this.angle[i] = t ? Math.PI : 0;
    this.target[i] = -1;
    this.homeX[i] = this.x[i];
    this.homeY[i] = this.y[i];
    this.tactic[i] = this.defaultTactic[i] = 3;
    this.route[i] = this.charged[i] = 0;
    this.count[t]++;
    this.initial[t]++;
    return true;
  }
  formation(t, k, n, x, y, shape = 'block', layout = null) {
    if ((t !== 0 && t !== 1) || !Number.isInteger(k) || !TYPES[k] || !Number.isFinite(n) || !Number.isFinite(x) || !Number.isFinite(y)) return 0;
    n = Math.min(Math.floor(n), MAX - this.n);
    if (n <= 0) return 0;
    const r = TYPES[k].r,
      gap = r * 2.5 + 2,
      mode = layout?.mode || shape,
      custom = layout?.points;
    let points,
      spreadX = 0,
      spreadY = 0;
    if (custom) {
      // Validate custom slots before touching the deployment: no partial invalid army.
      if (!Array.isArray(custom)) return 0;
      points = custom.slice(0, n);
      if (points.some(p => !Array.isArray(p) || p.length < 2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1]))) return 0;
      n = points.length;
    } else {
      const slots = formationSlots(n, shape);
      const fitted = fitSlots(slots, gap, W - 2 * r - 4, H - 2 * r - 4);
      points = fitted.points.map(([dx, dy]) => [dx * (t ? -1 : 1), dy]);
      spreadX = fitted.width / 2;
      spreadY = fitted.height / 2;
      x = clamp(x, spreadX + r, W - spreadX - r);
      y = clamp(y, spreadY + r, H - spreadY - r);
    }
    const order = orderCode(mode, teamOrders[t]);
    for (let j = 0; j < n; j++) {
      const [dx, dy] = points[j];
      const i = this.n;
      this.add(t, k, x + dx, y + dy);
      this.tactic[i] = order;
      this.defaultTactic[i] = orderCode(mode, "auto");
    }
    return n;
  }
  rebuild(dt = 0) {
    if (dt) this.movingCount = 0;
    this.epoch++;
    this.occN.fill(0);
    this.cx.fill(0);
    this.cy.fill(0);
    this.head[0].fill(-1);
    this.head[1].fill(-1);
    for (let i = 0; i < this.n; i++) {
      if (!this.alive[i]) continue;
      if (dt) {
        const dx = this.x[i] - this.px[i], dy = this.y[i] - this.py[i];
        this.velocityX[i] = dx / dt;
        this.velocityY[i] = dy / dt;
        const stepSquared = dx*dx + dy*dy;
        this.previousTravel[i] = this.travel[i];
        const forward = dx*Math.cos(this.angle[i]) + dy*Math.sin(this.angle[i]);
        this.travel[i] += Math.sqrt(stepSquared) * (forward < 0 ? -1 : 1);
        if (stepSquared > .0025) this.movingCount++;
      }
      const t = this.team[i],
        c = (this.x[i] / CELL | 0) + (this.y[i] / CELL | 0) * GW,
        h = this.head[t];
      if (h[c] === -1) this.occupied[t][this.occN[t]++] = c;
      this.next[i] = h[c];
      h[c] = i;
      this.cx[t] += this.x[i];
      this.cy[t] += this.y[i];
    }
    for (let t = 0; t < 2; t++) {
      this.cx[t] /= this.count[t] || 1;
      this.cy[t] /= this.count[t] || 1;
    }
  }
  captureDeployment() {
    this.spawnCX = this.cx.slice();
    this.spawnCY = this.cy.slice();
    this.spawnHalfY = [0, 0];
    this.closestArmyGap = Math.hypot(this.cx[0] - this.cx[1], this.cy[0] - this.cy[1]);
    for (let i = 0; i < this.n; i++) {
      const t = this.team[i];
      this.spawnHalfY[t] = Math.max(this.spawnHalfY[t], Math.abs(this.homeY[i] - this.spawnCY[t]));
    }
  }
  // Multi-source flood fill: bounded O(grid cells), rather than comparing all armies.
  buildField(t) {
    let f = this.nearest[t],
      q = this.queue,
      n = 0,
      at = 0;
    f.fill(-1);
    for (let i = 0; i < this.occN[t]; i++) {
      let c = this.occupied[t][i];
      f[c] = c;
      q[n++] = c;
    }
    while (at < n) {
      let c = q[at++],
        v = f[c],
        x = c % GW;
      let j = c - 1;
      if (x > 0 && f[j] < 0) {
        f[j] = v;
        q[n++] = j;
      }
      j = c + 1;
      if (x < GW - 1 && f[j] < 0) {
        f[j] = v;
        q[n++] = j;
      }
      j = c - GW;
      if (j >= 0 && f[j] < 0) {
        f[j] = v;
        q[n++] = j;
      }
      j = c + GW;
      if (j < GC && f[j] < 0) {
        f[j] = v;
        q[n++] = j;
      }
    }
    this.fieldEpoch[t] = this.epoch;
  }
  // Local targeting uses exact squared distance for a bounded number of candidates.
  find(i) {
    let t = 1 - this.team[i],
      x = this.x[i],
      y = this.y[i],
      gx = x / CELL | 0,
      gy = y / CELL | 0,
      c = gx + gy * GW,
      best = -1,
      bd = Infinity;
    const head = this.head[t];
    let reach = TYPES[this.type[i]].kind ? Math.ceil(TYPES[this.type[i]].range / CELL) : 2;
    for (let yy = Math.max(0, gy - reach); yy <= Math.min(GH - 1, gy + reach); yy++) {
      for (let xx = Math.max(0, gx - reach); xx <= Math.min(GW - 1, gx + reach); xx++) {
        let dx = Math.max(0, xx * CELL - x, x - (xx + 1) * CELL),
          dy = Math.max(0, yy * CELL - y, y - (yy + 1) * CELL);
        if (dx * dx + dy * dy > bd) continue;
        let j = head[xx + yy * GW],
          lim = 0;
        while (j >= 0 && lim++ < 20) {
          if (this.alive[j]) {
            let a = this.x[j] - x,
              b = this.y[j] - y,
              d = a * a + b * b;
            if (d < bd) {
              bd = d;
              best = j;
            }
          }
          j = this.next[j];
        }
      }
    }
    if (best >= 0) return best;
    if (this.fieldEpoch[t] !== this.epoch) this.buildField(t);
    let bc = this.nearest[t][c];
    if (bc < 0) return -1;
    let j = head[bc];
    while (j >= 0 && !this.alive[j]) j = this.next[j];
    return j;
  }
  particle(x, y, kind, t, size = 1) {
    let i = this.fx.add();
    if (i < 0) return;
    let a = this.fx.a,
      ang = this.visualRnd() * TAU,
      vel = 20 + this.visualRnd() * 65;
    a.x[i] = x;
    a.y[i] = y;
    a.vx[i] = Math.cos(ang) * vel;
    a.vy[i] = Math.sin(ang) * vel;
    a.life[i] = a.max[i] = kind === 2 ? .5 : .25 + this.visualRnd() * .35;
    a.kind[i] = kind;
    a.team[i] = t;
    a.size[i] = size;
  }
  hit(i, d, dx, dy, push, source) {
    if (!this.alive[i]) return;
    this.lastHit = this.time;
    const s = TYPES[this.type[i]],
      brace = this.tactic[i] === 1 && this.type[i] === 2 ? .82 : 1,
      dmg = d * (1 - s.armor) * brace;
    this.hp[i] -= dmg;
    this.story?.onHit(this, i);
    this.flash[i] = .12;
    const resist = this.type[i] === 2 ? .35 : this.type[i] === 4 ? .16 : 1;
    const bracePush = this.tactic[i] === 1 ? .55 : 1;
    this.kx[i] += dx * push * resist * bracePush;
    this.ky[i] += dy * push * resist * bracePush;
    this.hotX += (this.x[i] - this.hotX) * .025;
    this.hotY += (this.y[i] - this.hotY) * .025;
    this.hotN++;
    if ((i + this.tick) % 5 === 0) this.particle(this.x[i], this.y[i], 0, source);
    if (this.damageNumbers && (i + this.tick) % 7 === 0) {
      let j = this.nums.add();
      if (j >= 0) {
        let a = this.nums.a;
        a.x[j] = this.x[i];
        a.y[j] = this.y[i];
        a.life[j] = .7;
        a.dmg[j] = dmg;
      }
    }
    if (this.hp[i] <= 0) {
      this.alive[i] = 0;
      this.fellAt[i] = this.time;
      this.count[this.team[i]]--;
      if (this.decal) this.decal(this.x[i], this.y[i], 0, s.r);
      this.particle(this.x[i], this.y[i], 1, this.team[i], s.r);
    }
  }
  blast(x, y, t, r, dmg, push, kind) {
    let a = Math.max(0, Math.floor((x - r) / CELL)),
      b = Math.min(GW - 1, Math.floor((x + r) / CELL)),
      c = Math.max(0, Math.floor((y - r) / CELL)),
      d = Math.min(GH - 1, Math.floor((y + r) / CELL));
    for (let yy = c; yy <= d; yy++) for (let xx = a; xx <= b; xx++) {
      let j = this.head[1 - t][xx + yy * GW];
      while (j >= 0) {
        let dx = this.x[j] - x,
          dy = this.y[j] - y,
          l2 = dx * dx + dy * dy;
        if (l2 < r * r && this.alive[j]) {
          let l = Math.sqrt(l2) || 1;
          this.hit(j, dmg * (1 - .45 * l / r), dx / l, dy / l, push * (1 - .5 * l / r), t);
        }
        j = this.next[j];
      }
    }
    this.particle(x, y, 2, t, r);
    for (let j = 0; j < 7; j++) this.particle(x, y, kind ? 3 : 0, t, 3);
    this.shake = Math.min(10, this.shake + (kind ? 2.6 : 1.8));
    this.events[2]++;
    this.soundEvent(kind ? 'impact' : 'stomp', kind ? 5 : 4, x, y, t, kind ? 1.2 : 1.5);
    if (this.decal) this.decal(x, y, 1, r * .6);
  }
  shoot(i, j) {
    let s = TYPES[this.type[i]],
      a = this.shots.a,
      q = this.shots.add();
    if (q < 0) return false;
    let x = this.x[i],
      y = this.y[i],
      tx = this.x[j],
      ty = this.y[j];
    let flight = Math.hypot(tx - x, ty - y) / (s.kind === 1 ? 340 : 245),
      lead = Math.min(.85, flight) * .72;
    tx = clamp(tx + clamp(this.velocityX[j], -100, 100) * lead, 0, W - .001);
    ty = clamp(ty + clamp(this.velocityY[j], -100, 100) * lead, 0, H - .001);
    a.x[q] = a.sx[q] = x;
    a.y[q] = a.sy[q] = y;
    a.tx[q] = tx;
    a.ty[q] = ty;
    a.age[q] = 0;
    a.dur[q] = Math.max(.18, Math.hypot(tx - x, ty - y) / (s.kind === 1 ? 340 : 245));
    a.team[q] = this.team[i];
    a.kind[q] = s.kind;
    a.dmg[q] = s.dmg;
    this.events[1]++;
    this.soundEvent(s.kind === 1 ? 'arrow' : 'cast', this.type[i], x, y, this.team[i]);
    return true;
  }
  step(dt = DT) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    this.events.fill(0);
    this.soundEvents.length = 0;
    if (this.winner !== null) {
      this.movingCount = 0;
      this.updateEffects(dt);
      return;
    }
    this.tick++;
    this.time += dt;
    this.story?.beforeTick(this, dt);
    this.rebuild();
    this.story?.prepare(this);
    this.hotN = 0;
    for (let order = 0; order < this.n; order++) {
      let i = this.tick % 2 ? order : this.n - 1 - order;
      if (!this.alive[i]) continue;
      let x = this.x[i],
        y = this.y[i],
        t = this.team[i],
        s = TYPES[this.type[i]],
        j = this.target[i];
      this.px[i] = x;
      this.py[i] = y;
      this.previousAngle[i] = this.angle[i];
      this.flash[i] = Math.max(0, this.flash[i] - dt);
      this.cool[i] -= dt;
      this.attack[i] = Math.max(0, this.attack[i] - dt);
      if (!this.count[1 - t]) {
        j = -1;
        this.target[i] = -1;
      } else if (j < 0 || !this.alive[j] || (i + this.tick) % 8 === 0) {
        j = this.find(i);
        this.target[i] = j;
      }
      const intent = this.story?.intent(this, i, j);
      if (intent && intent.target !== undefined) j = intent.target;
      let vx = 0,
        vy = 0;
      if (j >= 0 && this.alive[j]) {
        let dx = this.x[j] - x,
          dy = this.y[j] - y,
          dist = Math.hypot(dx, dy) || .001,
          ux = dx / dist,
          uy = dy / dist,
          reach = s.range + (s.kind ? 0 : s.r + TYPES[this.type[j]].r);
        this.angle[i] = Math.atan2(dy, dx);
        const tactic = this.tactic[i];
        if (s.kind && dist < s.range * (tactic === 4 ? .62 : .38)) {
          vx = -ux * s.speed * .84;
          vy = -uy * s.speed * .84;
        } else if (dist > reach * .96) {
          vx = ux * s.speed;
          vy = uy * s.speed;
        }
        if (dist <= reach && this.cool[i] <= 0 && (!s.kind || dist > s.range * .20)) {
          let ok = true;
          if (s.kind) ok = this.shoot(i, j);else if (this.type[i] === 4) {
            this.blast(x + ux * 19, y + uy * 19, t, 59, s.dmg, 205, 0);
            this.story?.onSlam(this, i);
          } else {
            const charge = tactic === 5 && !this.charged[i] && Math.abs(x - this.homeX[i]) > 65;
            this.hit(j, s.dmg * (charge ? 1.25 : 1), ux, uy, charge ? 76 : 34, t);
            this.charged[i] = 1;
            this.events[0]++;
            this.soundEvent('melee', this.type[i], this.x[j], this.y[j], t, charge ? 1.25 : 1);
          }
          if (ok) {
            this.cool[i] = s.cd * (.85 + this.rnd() * .3);
            this.attack[i] = .19;
            this.struckAt[i] = this.time;
          }
        }
        // Orders influence movement, while melee attacks still require actual contact.
        if (!this.story && tactic === 1) {
          const hx = this.homeX[i] - x,
            hy = this.homeY[i] - y,
            leash = s.kind ? 75 : 42;
          const nextDist = Math.hypot(hx - vx * dt, hy - vy * dt);
          if (dist > reach || nextDist > leash) {
            let d = Math.hypot(hx, hy);
            if (d > 6) {
              vx = hx / d * Math.min(s.speed * .7, d * 3);
              vy = hy / d * Math.min(s.speed * .7, d * 3);
            } else {
              vx = vy = 0;
            }
          }
        } else if (!this.story && tactic === 2 && !s.kind && this.route[i] < 2) {
          const dir = t ? -1 : 1,
            wing = this.homeY[i] < this.spawnCY[t] ? -1 : 1,
            edge = clamp(this.spawnCY[1 - t] + wing * (this.spawnHalfY[1 - t] + 130), 50, H - 50);
          let wx = this.route[i] === 0 ? this.spawnCX[t] + dir * 75 : this.cx[1 - t],
            wy = edge;
          let d = Math.hypot(wx - x, wy - y);
          if (d < 45) this.route[i]++;
          if (dist < reach + 28 || this.time > 24) this.route[i] = 2;
          if (this.route[i] < 2 && d > 1) {
            vx = (wx - x) / d * s.speed;
            vy = (wy - y) / d * s.speed;
          }
        } else if (!this.story && (tactic === 3 || tactic === 5) && !s.kind && dist > reach + 100 && this.time < 12) {
          const dir = t ? -1 : 1,
            weight = tactic === 5 ? .62 : .36;
          vx = vx * (1 - weight) + dir * s.speed * weight;
          vy = vy * (1 - weight) + clamp((this.homeY[i] - y) * 1.4, -s.speed, s.speed) * weight;
          if (tactic === 5 && !this.charged[i]) {
            vx *= 1.13;
            vy *= 1.13;
          }
        }
      }
      if (intent) {
        if (intent.goal) {
          const dx = intent.goal.x - x, dy = intent.goal.y - y, d = Math.hypot(dx,dy);
          const v = Math.min(s.speed * (intent.speed || 1), d * 4);
          vx = d > .01 ? dx / d * v : 0;
          vy = d > .01 ? dy / d * v : 0;
          if (d > 3 && (j < 0 || !this.alive[j])) this.angle[i] = Math.atan2(dy,dx);
        } else if (intent.speed) { vx *= intent.speed; vy *= intent.speed; }
      }
      // Soft separation for both factions; capped neighbor traversal keeps dense cells bounded.
      let sx = this.sepX[i],
        sy = this.sepY[i];
      if ((i + this.tick) % 2 === 0) {
        sx = sy = 0;
        let reachSep = s.r + 20.2;
        for (let yy = Math.max(0, Math.floor((y - reachSep) / CELL)); yy <= Math.min(GH - 1, Math.floor((y + reachSep) / CELL)); yy++) for (let xx = Math.max(0, Math.floor((x - reachSep) / CELL)); xx <= Math.min(GW - 1, Math.floor((x + reachSep) / CELL)); xx++) {
          let cc = xx + yy * GW;
          for (let tt = 0; tt < 2; tt++) {
            let z = this.head[tt][cc],
              lim = 0;
            while (z >= 0 && lim++ < 12) {
              if (z !== i && this.alive[z]) {
                let dx = x - this.x[z],
                  dy = y - this.y[z],
                  r = s.r + TYPES[this.type[z]].r + 1.2,
                  l2 = dx * dx + dy * dy;
                if (l2 < r * r) {
                  if (l2 < .001) {
                    // Equal-and-opposite pair directions prevent coincident units
                    // from sharing the old leftward drift.
                    const sign = i > z ? 1 : -1;
                    dx = ((i ^ z) & 1 ? 1 : -1) * sign;
                    dy = sign;
                    l2 = 2;
                  }
                  let l = Math.sqrt(l2),
                    f = (r - l) / r * 100 / l;
                  sx += dx * f;
                  sy += dy * f;
                }
              }
              z = this.next[z];
            }
          }
        }
        let sep = Math.hypot(sx, sy);
        if (sep > 100) {
          sx *= 100 / sep;
          sy *= 100 / sep;
        }
        this.sepX[i] = sx;
        this.sepY[i] = sy;
      }
      this.x[i] = clamp(x + (vx + sx + this.kx[i]) * dt, s.r, W - s.r);
      this.y[i] = clamp(y + (vy + sy + this.ky[i]) * dt, s.r, H - s.r);
      this.story?.resolveObstacles(this, i, s.r);
      this.kx[i] *= .80;
      this.ky[i] *= .80;
    }
    // Refresh after movement so projectile impacts use current unit positions.
    this.rebuild(dt);
    if (this.tick % 15 === 0 && this.count[0] && this.count[1]) {
      const gap = Math.hypot(this.cx[0] - this.cx[1], this.cy[0] - this.cy[1]);
      if (gap < this.closestArmyGap - 4) {
        this.closestArmyGap = gap;
        this.lastProgress = this.time;
      }
    }
    let a = this.shots.a;
    for (let q = this.shots.n - 1; q >= 0; q--) {
      a.age[q] += dt;
      let f = Math.min(1, a.age[q] / a.dur[q]);
      a.x[q] = a.sx[q] + (a.tx[q] - a.sx[q]) * f;
      a.y[q] = a.sy[q] + (a.ty[q] - a.sy[q]) * f;
      if (f >= 1) {
        let x = a.x[q],
          y = a.y[q],
          t = a.team[q];
        if (a.kind[q] === 2) this.blast(x, y, t, 54, a.dmg[q], 145, 1);else {
          let best = -1,
            bd = Infinity,
            gx = x / CELL | 0,
            gy = y / CELL | 0;
          for (let yy = Math.max(0, gy - 1); yy <= Math.min(GH - 1, gy + 1); yy++) for (let xx = Math.max(0, gx - 1); xx <= Math.min(GW - 1, gx + 1); xx++) {
            let j = this.head[1 - t][xx + yy * GW];
            while (j >= 0) {
              let dx = this.x[j] - x,
                dy = this.y[j] - y,
                d = dx * dx + dy * dy;
              const hitRadius = TYPES[this.type[j]].r + 6;
              if (this.alive[j] && d <= hitRadius * hitRadius && d < bd) {
                bd = d;
                best = j;
              }
              j = this.next[j];
            }
          }
          if (best >= 0) {
            let dx = a.tx[q] - a.sx[q],
              dy = a.ty[q] - a.sy[q],
              l = Math.hypot(dx, dy) || 1;
            this.hit(best, a.dmg[q], dx / l, dy / l, 20, t);
            this.soundEvent('impact', 3, x, y, t, .65);
          }
          if (this.decal) this.decal(x, y, 2, 4, Math.atan2(a.ty[q] - a.sy[q], a.tx[q] - a.sx[q]));
        }
        this.shots.remove(q);
      }
    }
    this.updateEffects(dt);
    if (this.story) {
      this.story.afterTick(this, dt);
      if (this.winner !== null) this.movingCount = 0;
    } else if (this.n > 0 && (!this.count[0] || !this.count[1]) && !this.shots.n) {
      this.winner = this.count[0] ? 0 : this.count[1] ? 1 : 2;
      this.movingCount = 0;
    } else if (this.initial[0] && this.initial[1] && this.time - Math.max(this.lastHit, this.lastProgress) > 60 && !this.shots.n) {
      this.winner = 2;
      this.reason = 'Stalemate';
      this.movingCount = 0;
    }
  }
  // Can be called during the result outro without advancing combat or its clock.
  updateEffects(dt = DT) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    if (this.winner !== null) {
      // Combat ticks normally advance these timers. Let the last surviving
      // units leave their hit/attack poses after combat stops as well.
      for (let i = 0; i < this.n; i++) {
        if (!this.alive[i]) continue;
        this.flash[i] = Math.max(0, this.flash[i] - dt);
        this.attack[i] = Math.max(0, this.attack[i] - dt);
      }
    }
    this.shake *= Math.pow(.78, dt / DT);
    const drag = Math.pow(.9, dt / DT);
    let a = this.fx.a;
    for (let i = this.fx.n - 1; i >= 0; i--) {
      a.life[i] -= dt;
      if (a.life[i] <= 0) {
        this.fx.remove(i);
        continue;
      }
      if (a.kind[i] !== 2) {
        a.x[i] += a.vx[i] * dt;
        a.y[i] += a.vy[i] * dt;
        a.vx[i] *= drag;
        a.vy[i] *= drag;
      }
    }
    a = this.nums.a;
    for (let i = this.nums.n - 1; i >= 0; i--) {
      a.life[i] -= dt;
      a.y[i] -= dt * 24;
      if (a.life[i] <= 0) this.nums.remove(i);
    }
  }
}
