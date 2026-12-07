'use strict';

// Only Canvas/recorded-video copy is English. Unit names in TYPES and all
// standalone/Hosted Studio controls intentionally remain in Thai.
const VIDEO_UNIT_NAMES_EN = [
  ['Zombie','Zombies'],['Knight','Knights'],['Spearman','Spearmen'],
  ['Archer','Archers'],['Giant','Giants'],['Mage','Mages']
];
const VIDEO_ARMY_LABELS_EN = ['BLUE ARMY','RED ARMY'];
const VIDEO_VICTORY_LABELS_EN = ['BLUE VICTORY','RED VICTORY','DRAW'];
function videoUnitName(kind, count=1) {
  const pair=VIDEO_UNIT_NAMES_EN[kind];
  return pair ? pair[count===1?0:1] : 'Unit';
}
function videoVictoryLabel(winner) {
  return VIDEO_VICTORY_LABELS_EN[winner] || 'BATTLE OVER';
}

function drawPortraitIntro(w, h) {
  const q = intro,
    f = q.t / q.duration,
    enter = smooth(f / .16),
    out = smooth((f - .68) / .30),
    alpha = 1 - out,
    sc = Math.min(w / 1080, h / 1920),
    cx = w / 2;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#091b30ed');
  g.addColorStop(.5, '#0a1315bd');
  g.addColorStop(1, '#321715ed');
  ctx.globalAlpha = alpha * .92;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = alpha * enter;
  ctx.fillStyle = '#e6d4a0';
  ctx.font = `700 ${28 * sc}px system-ui`;
  ctx.fillText('M A S S   B A T T L E', cx, h * .082);
  ctx.fillRect(w * .13, h * .11, w * .74, 2 * sc);
  for (let t = 0; t < 2; t++) {
    const dir = t ? 1 : -1,
      counts = q.counts[t],
      total = counts.reduce((a, b) => a + b, 0),
      list = counts.map((n, k) => ({
        n,
        k
      })).filter(v => v.n > 0),
      y = h * (t ? .697 : .284) + dir * (1 - enter + out) * h * .27;
    ctx.globalAlpha = alpha * enter;
    ctx.fillStyle = t ? '#ff968a' : '#8ac8ff';
    ctx.font = `800 ${32 * sc}px system-ui`;
    ctx.fillText(VIDEO_ARMY_LABELS_EN[t] + (t ? '  ↑' : '  ↓'), cx, y - 88 * sc);
    ctx.fillStyle = '#f9f5e9';
    ctx.shadowColor = t ? '#ff503b88' : '#3f9dff88';
    ctx.shadowBlur = 20 * sc;
    ctx.font = `900 ${118 * sc}px system-ui`;
    ctx.fillText(fmt(total), cx, y, w * .82);
    ctx.shadowBlur = 0;
    ctx.fillStyle = t ? '#ffb5ac' : '#b1ddff';
    ctx.font = `800 ${34 * sc}px system-ui`;
    ctx.fillText(list.length === 1 ? videoUnitName(list[0].k, total).toUpperCase() : 'MIXED FORCES', cx, y + 85 * sc);
    if (list.length > 1) {
      ctx.font = `600 ${23 * sc}px system-ui`;
      for (let i = 0; i < list.length; i++) {
        const v = list[i];
        ctx.fillText(`${fmt(v.n)} ${videoUnitName(v.k,v.n)}`, cx + (i % 2 - .5) * 300 * sc, y + (123 + 31 * Math.floor(i / 2)) * sc, 280 * sc);
      }
    }
    ctx.font = `700 ${20 * sc}px system-ui`;
    ctx.fillStyle = '#e7d5a1';
    ctx.fillText(q.orders[t], cx, y + (list.length > 1 ? 225 : 130) * sc);
  }
  ctx.globalAlpha = alpha * enter;
  ctx.font = `italic 900 ${76 * sc}px system-ui`;
  ctx.fillStyle = '#e8c881';
  ctx.fillText('VS', cx, h * .508);
  ctx.fillRect(w * .13, h * .92, w * .74 * Math.min(1, f / .68), 3 * sc);
  ctx.restore();
}
function drawIntro(w, h) {
  const q = intro;
  if (!q) return;
  if (h > w) {
    drawPortraitIntro(w, h);
    return;
  }
  const f = q.t / q.duration,
    enter = smooth(f / .14),
    out = smooth((f - .68) / .29),
    alpha = 1 - out,
    portrait = h > w,
    sc = Math.min(w / 1080, h / 760),
    cx = w / 2,
    cy = h * .49;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const grd = ctx.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, '#07111bea');
  grd.addColorStop(.5, '#081521c9');
  grd.addColorStop(1, '#07111bea');
  ctx.globalAlpha = alpha * .86;
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = alpha;
  const bar = Math.min(w * .86, 960 * sc);
  ctx.fillStyle = '#d8c48a';
  ctx.fillRect(cx - bar / 2, h * .15, bar, Math.max(1, 2 * sc));
  ctx.font = `700 ${22 * sc}px system-ui`;
  ctx.fillStyle = '#e8d6a3';
  ctx.fillText('M A S S   B A T T L E', cx, h * .12);
  ctx.font = `600 ${16 * sc}px system-ui`;
  ctx.fillStyle = '#d1d9d1';
  ctx.fillText('BATTLE  •  ' + fmt(q.counts[0].reduce((a, b) => a + b, 0) + q.counts[1].reduce((a, b) => a + b, 0)) + ' UNITS', cx, h * .18);
  for (let t = 0; t < 2; t++) {
    const dir = t ? 1 : -1,
      counts = q.counts[t],
      total = counts.reduce((a, b) => a + b, 0),
      list = counts.map((n, k) => ({
        n,
        k
      })).filter(v => v.n > 0),
      x = portrait ? cx + dir * (1 - enter + out) * w * .48 : cx + dir * (w * .235 + (1 - enter + out) * w * .28),
      y = portrait ? cy + dir * h * .185 : cy - h * .035;
    ctx.globalAlpha = alpha * Math.max(.18, enter);
    ctx.fillStyle = t ? '#ff8b83' : '#8ac8ff';
    ctx.font = `800 ${24 * sc}px system-ui`;
    ctx.fillText(VIDEO_ARMY_LABELS_EN[t], x, y - 66 * sc);
    ctx.shadowColor = t ? '#ff503b88' : '#3f9dff88';
    ctx.shadowBlur = 18 * sc;
    ctx.font = `900 ${Math.min(100 * sc, w * .095)}px system-ui`;
    ctx.fillStyle = '#f7f5e8';
    ctx.fillText(fmt(total), x, y);
    ctx.shadowBlur = 0;
    ctx.font = `700 ${26 * sc}px system-ui`;
    ctx.fillStyle = t ? '#ffada4' : '#aed7ff';
    if (list.length === 1) {
      ctx.fillText(videoUnitName(list[0].k, total).toUpperCase(), x, y + 66 * sc);
    } else {
      ctx.fillText('MIXED FORCES', x, y + 57 * sc);
      ctx.font = `500 ${17 * sc}px system-ui`;
      for (let i = 0; i < list.length; i++) {
        const v = list[i],
          col = i % 2,
          row = Math.floor(i / 2);
        ctx.fillText(`${fmt(v.n)} ${videoUnitName(v.k,v.n)}`, x + (col - .5) * 150 * sc, y + (91 + 23 * row) * sc, 146 * sc);
      }
    }
  }
  ctx.globalAlpha = alpha * enter;
  ctx.font = `italic 900 ${portrait ? 49 * sc : 54 * sc}px system-ui`;
  ctx.fillStyle = '#e8c881';
  ctx.fillText('VS', cx, portrait ? cy : cy - 18 * sc);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#e9d5a2';
  ctx.fillRect(cx - bar / 2, h * .86, bar * Math.min(1, f / .68), Math.max(1, 2 * sc));
  ctx.font = `600 ${17 * sc}px system-ui`;
  ctx.fillText(q.orders[0] + '  ·  ' + q.orders[1], cx, h * .9);
  ctx.restore();
}
const fireGlow = document.createElement('canvas');
fireGlow.width = fireGlow.height = 64;
{
  const g = fireGlow.getContext('2d');
  const glow = g.createRadialGradient(32,32,0,32,32,32);
  glow.addColorStop(0,'#fffbece8'); glow.addColorStop(.16,'#ffdf8ebd');
  glow.addColorStop(.40,'#ff9e3b66'); glow.addColorStop(1,'#ed571400');
  g.fillStyle = glow; g.fillRect(0,0,64,64);
}
const screenShade = document.createElement('canvas');
screenShade.width = screenShade.height = 256;
{
  const g = screenShade.getContext('2d');
  const shade = g.createRadialGradient(128,115,50,128,128,180);
  shade.addColorStop(0,'#152a2800'); shade.addColorStop(1,'#081c242d');
  g.fillStyle = shade; g.fillRect(0,0,256,256);
}
const shadows = [];
for (let k = 0; k < 6; k++) {
  let r = TYPES[k].r,
    c = document.createElement('canvas');
  c.width = Math.ceil(r * 2.7 + 4);
  c.height = Math.ceil(r * 1.5 + 4);
  let g = c.getContext('2d');
  g.fillStyle = '#16241950';
  g.beginPath();
  g.ellipse(c.width / 2, c.height / 2, r * 1.2, r * .6, 0, 0, TAU);
  g.fill();
  shadows.push(c);
}
const raster = document.createElement('canvas'),
  rctx = raster.getContext('2d');
let rasterImage = null,
  rasterPixels = null;
const palette32 = [0xffd5ad68, 0xff7e8ee8];
function drawCrowd(alpha,z,ox,oy,L,T,R,B) {
  const rw=canvas.width,rh=canvas.height,vertical=portrait(),time=figureTime(sim,alpha,resultElapsed);
  if(raster.width!==rw || raster.height!==rh || !rasterImage) {
    raster.width=rw;raster.height=rh;
    rasterImage=rctx.createImageData(rw,rh);
    rasterPixels=new Uint32Array(rasterImage.data.buffer);
  }
  rasterPixels.fill(0);
  orderFigures(alpha,time,vertical,L,T,R,B);
  const left=vertical?rw-oy:ox, top=vertical?ox:oy;
  for(const i of figureOrder) {
    const k=sim.type[i],team=sim.team[i],radius=Math.max(1,Math.round(TYPES[k].r*z));
    const x=Math.round(figureSide[i]*z+left),y=Math.round(figureDepth[i]*z+top);
    const atlas=crowdSheet(k,team,radius);
    if(!atlas) {
      if(x>=0 && x<rw && y>=0 && y<rh)rasterPixels[y*rw+x]=palette32[team];
      continue;
    }
    const frame=sampleFigure(sim,i,time,alpha);
    if(frame<0)continue;
    const angle=figureHeading(sim,i,sim.alive[i]?alpha:1)+(vertical?Math.PI*.5:0);
    const heading=(Math.round(angle*8/TAU)+8)%8;
    const tile=atlas.tiles[crowdFrameFor[Math.round(frame)]*8+heading], tx=x+tile.dx,ty=y+tile.dy;
    const minX=Math.max(0,-tx), maxX=Math.min(tile.w,rw-tx);
    const maxY=Math.min(tile.h,rh-ty);
    const hit=sim.alive[i]&&sim.flash[i]>.065;
    for(let row=Math.max(0,-ty);row<maxY;row++) {
      let dst=(ty+row)*rw+tx+minX, src=(tile.y+row)*atlas.width+tile.x+minX;
      for(let col=minX;col<maxX;col++,dst++,src++) {
        const rgba=atlas.pixels[src];
        if((rgba>>>24)>80)rasterPixels[dst]=hit?0xffcce5ee:rgba;
      }
    }
  }
  rctx.putImageData(rasterImage,0,0);
  ctx.setTransform(1,0,0,1,0,0);
  ctx.drawImage(raster,0,0);
  worldTransform(z,ox,oy);
}
function visible(x, y, r, L, T, R, B) {
  return x + r >= L && x - r <= R && y + r >= T && y - r <= B;
}
function render(alpha = 1) {
  if (filmMode) { renderStoryFilm(); return; }
  if(displayMode==='3d' && battle3D && drawBattle3D(alpha)){globalThis.massPerf?.count('battleWebGL');return;}
  globalThis.massPerf?.count('battleCanvas');
  let cw = viewW(),
    ch = viewH(),
    z = cam.z,
    shake = low ? 0 : sim.shake * Math.min(1, z);
  let ox = cw / 2 - cam.x * z + (running ? Math.sin(sim.tick * 2.4) * shake : 0),
    oy = ch / 2 - cam.y * z + (running ? Math.cos(sim.tick * 1.6) * shake : 0);
  let L = -ox / z,
    T = -oy / z,
    R = (cw - ox) / z,
    B = (ch - oy) / z;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = theme === 'snow' ? '#7e979c' : theme === 'sand' ? '#82735c' : '#35483a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  worldTransform(z, ox, oy);
  ctx.drawImage(terrain, 0, 0, W, H);
  ctx.drawImage(stains, 0, 0, W, H);
  if(sim.story)drawStoryGround((x,y,z)=>({x,y}),false);
  ctx.strokeStyle = '#d4ddaa60';
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, W, H);
  if (!started) {
    ctx.fillStyle = '#d0eaff0b';
    ctx.fillRect(0, 0, W / 2, H);
    ctx.fillStyle = '#ffaaa00b';
    ctx.fillRect(W / 2, 0, W / 2, H);
  }
  if (!low && z > .25) {
    ctx.strokeStyle = '#403b2d88';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < arrowN; i++) {
      let q = i * 4,
        x = arrows[q],
        y = arrows[q + 1];
      if (arrows[q + 3] < sim.time || !visible(x, y, 10, L, T, R, B)) continue;
      let a = arrows[q + 2];
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8);
    }
    ctx.stroke();
  }
  // The wide shot keeps the bounded raster path for field-sized formations.
  if (z < .22 || low && z < .75 || quality === 'auto' && sim.count[0] + sim.count[1] > 3500 && z < .55) {
    drawCrowd(alpha,z,ox,oy,L,T,R,B);
  } else {
    drawFigures(alpha,z,ox,oy,L,T,R,B);
  }
  let a = sim.shots.a;
  for (let i = 0; i < sim.shots.n; i++) {
    const duration = Math.max(.001, a.dur[i]);
    const age = running ? Math.max(0, a.age[i] - DT * (1 - alpha)) : a.age[i];
    const f = clamp(age / duration, 0, 1);
    const dx = a.tx[i] - a.sx[i], dy = a.ty[i] - a.sy[i];
    const length = Math.hypot(dx,dy) || 1;
    const x = a.sx[i] + dx * f, y = a.sy[i] + dy * f;
    const lift = Math.sin(f * Math.PI) * (a.kind[i] === 1 ? 28 : 20);
    const release=FIGURE_RELEASE[a.kind[i]], carry=(1-f)/length;
    const handX=(dx*release[0]-dy*release[1])*carry, handY=(dy*release[0]+dx*release[1])*carry;
    const elevation=lift+release[2]*(1-f)*.613;
    const px=x+(portrait()?handX*.79-elevation:handX), py=y+(portrait()?handY:handY*.79-elevation);
    if (!visible(x,y,44,L,T,R,B)) continue;
    const ux = dx / length, uy = dy / length;
    if (!low && z > .3) {
      ctx.globalAlpha = .16; ctx.fillStyle = '#182721';
      ctx.beginPath(); ctx.ellipse(x + 3,y + 4,a.kind[i] === 1 ? 3 : 6,2,0,0,TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (a.kind[i] === 1) {
      ctx.strokeStyle = '#655638'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(px - ux * 12,py - uy * 12); ctx.lineTo(px,py); ctx.stroke();
      ctx.strokeStyle = '#ede2bc'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(px - ux * 11,py - uy * 11); ctx.lineTo(px,py); ctx.stroke();
      if (z > .45) {
        ctx.fillStyle = '#f2eed9'; ctx.beginPath();
        ctx.moveTo(px + ux * 3,py + uy * 3);
        ctx.lineTo(px - ux * 2 - uy * 2,py - uy * 2 + ux * 2);
        ctx.lineTo(px - ux * 2 + uy * 2,py - uy * 2 - ux * 2); ctx.fill();
      }
    } else {
      if (!low) {
        ctx.globalAlpha = .34;
        ctx.drawImage(fireGlow,px - ux * 13 - 15,py - uy * 13 - 15,30,30);
        ctx.globalAlpha = .8;
        ctx.drawImage(fireGlow,px - 22,py - 22,44,44);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = '#ffb86bbd'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(px - ux * 10,py - uy * 10); ctx.lineTo(px,py); ctx.stroke();
      ctx.fillStyle = '#fff1c8'; ctx.beginPath(); ctx.arc(px,py,3.4,0,TAU); ctx.fill();
    }
  }
  a = sim.fx.a;
  for (let i = 0; i < sim.fx.n; i++) {
    if (low && i % 3 !== 0) continue;
    let x = a.x[i],
      y = a.y[i],
      f = a.life[i] / a.max[i],
      k = a.kind[i];
    if (!visible(x, y, a.size[i] + 16, L, T, R, B)) continue;
    ctx.globalAlpha = f * .8;
    if (k === 2) {
      ctx.strokeStyle = '#ffe2a3';
      ctx.lineWidth = 3 * f + 1;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(3, a.size[i] * (1 - f * .85)), 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#ffb76b20';
      ctx.fill();
    } else {
      const radius = Math.max(1, a.size[i] * .35 + 1);
      ctx.fillStyle = k === 0 ? (theme === 'snow' ? '#cfdbd4' : '#b49b70') : k === 1 ? colors[a.team[i]] : '#ffd293';
      if (k === 3 && !low) {
        ctx.globalAlpha = f * .45;
        ctx.drawImage(fireGlow,x - radius * 3,y - radius * 3,radius * 6,radius * 6);
        ctx.globalAlpha = f * .9;
      }
      ctx.beginPath(); ctx.ellipse(x,y,radius,radius * .67,0,0,TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  if (damageNumbers && !low) {
    a = sim.nums.a;
    ctx.font = 'bold 12px system-ui';
    ctx.fillStyle = '#fff1ca';
    for (let i = 0; i < sim.nums.n; i++) {
      ctx.globalAlpha = Math.min(1, a.life[i] * 3);
      if (portrait()) {
        ctx.save();
        ctx.translate(a.x[i], a.y[i]);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText(Math.round(a.dmg[i]), 0, 0);
        ctx.restore();
      } else ctx.fillText(Math.round(a.dmg[i]), a.x[i], a.y[i]);
    }
    ctx.globalAlpha = 1;
  }
  if (brush && !panMode && !hidden && !captureClean && brush.mode === 'paint') {
    ctx.strokeStyle = colors[selectedTeam];
    ctx.lineWidth = 2 / z;
    ctx.beginPath();
    ctx.arc(brush.x, brush.y, 14 / z, 0, TAU);
    ctx.stroke();
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (!low) ctx.drawImage(screenShade,0,0,canvas.width,canvas.height);
  if(sim.story)drawStoryOverlay(canvas.width,canvas.height);
  else if (intro) drawIntro(canvas.width, canvas.height);else if (sim.winner !== null && outroEnabled) drawResult(canvas.width, canvas.height);else if (hud) drawHud(canvas.width, canvas.height);
}
function drawHud(w, h) {
  const scale = h >= w ? w / 1080 : Math.min(w / 1600, h / 900),
    pad = 22 * scale,
    bw = Math.min(w * .65, 900 * scale),
    bx = (w - bw) / 2,
    by = 23 * scale;
  let total = sim.count[0] + sim.count[1],
    ratio = total ? sim.count[0] / total : .5;
  ctx.fillStyle = '#10201de8';
  ctx.fillRect(bx - 12 * scale, by - 9 * scale, bw + 24 * scale, 65 * scale);
  ctx.font = `800 ${24 * scale}px system-ui`;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#b7dcff';
  ctx.textAlign = 'left';
  ctx.fillText('BLUE  ' + fmt(sim.count[0]), bx, by);
  ctx.fillStyle = '#ffc1b8';
  ctx.textAlign = 'right';
  ctx.fillText(fmt(sim.count[1]) + '  RED', bx + bw, by);
  ctx.fillStyle = colors[0];
  ctx.fillRect(bx, by + 31 * scale, bw * ratio, 8 * scale);
  ctx.fillStyle = colors[1];
  ctx.fillRect(bx + bw * ratio, by + 31 * scale, bw * (1 - ratio), 8 * scale);
  ctx.font = `600 ${13 * scale}px system-ui`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e9e5cc';
  let tm = Math.floor(sim.time);
  ctx.fillText(`${String(Math.floor(tm / 60)).padStart(2, '0')}:${String(tm % 60).padStart(2, '0')}   ·   ${running ? speed + '× BATTLE' : started ? 'PAUSED' : 'DEPLOYMENT'}`, w / 2, by + 45 * scale);
  if (sim.winner !== null) {
    ctx.fillStyle = '#10201de8';
    ctx.fillRect(w / 2 - 210 * scale, h * .42, 420 * scale, 110 * scale);
    ctx.font = `900 ${40 * scale}px system-ui`;
    ctx.fillStyle = sim.winner === 2 ? '#e6d1a0' : colors[sim.winner];
    ctx.fillText(videoVictoryLabel(sim.winner), w / 2, h * .42 + 20 * scale);
    ctx.font = `600 ${16 * scale}px system-ui`;
    ctx.fillStyle = '#e6e9de';
    ctx.fillText(`SURVIVORS ${fmt(total)} · ${Math.round(sim.time)}s`, w / 2, h * .42 + 72 * scale);
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}
function resultStats() {
  return [0, 1].map(t => ({
    initial: sim.initial[t],
    alive: sim.count[t],
    lost: sim.initial[t] - sim.count[t],
    rate: sim.initial[t] ? Math.round(sim.count[t] / sim.initial[t] * 100) : 0
  }));
}
function drawResult(w, h) {
  const p = h > w,
    square = w === h,
    u = Math.min(w / (square ? 960 : p ? 720 : 1280), h / (square ? 960 : p ? 1280 : 720)),
    cx = w / 2,
    stats = resultStats(),
    a = smooth((resultElapsed - .65) / .8),
    slide = (1 - a) * 24 * u;
  const victory = videoVictoryLabel(sim.winner),
    accent = sim.winner === 2 ? '#e6cc8c' : colors[sim.winner];
  ctx.save();
  ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#08141de8');
  g.addColorStop(.5, '#101a1deb');
  g.addColorStop(1, '#111719f2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.translate(0, slide);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  function text(str, x, y, size, color, weight = 700, max = w * .88) {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size * u}px system-ui,sans-serif`;
    ctx.fillText(str, x, y, max);
  }
  function line(y) {
    ctx.fillStyle = '#d6c28a66';
    ctx.fillRect(w * .12, y, w * .76, Math.max(1, u));
  }
  text('M A S S   B A T T L E', cx, h * .085, 19, '#dec995');
  line(h * .115);
  text('BATTLE OVER', cx, h * .158, 18, '#b4c6c9');
  text(victory, cx, h * .225, p ? 66 : 68, accent, 900);
  let tm = Math.floor(sim.time),
    duration = `${Math.floor(tm / 60)}:${String(tm % 60).padStart(2, '0')}`;
  text((sim.reason === 'Stalemate' ? 'NO ENGAGEMENT  ·  ' : '') + 'BATTLE TIME  ' + duration, cx, h * .294, 21, '#e4e9df');
  for (let t = 0; t < 2; t++) {
    const st = stats[t],
      x = p ? cx : w * (t ? .745 : .255),
      y = p ? h * (t ? .665 : .39) : h * .43,
      cw = p ? w * .80 : w * .42,
      ch = p ? h * .245 : h * .39;
    ctx.fillStyle = '#ffffff0b';
    ctx.fillRect(x - cw / 2, y, cw, ch);
    ctx.fillStyle = colors[t];
    ctx.fillRect(x - cw / 2, y, cw, 4 * u);
    text(VIDEO_ARMY_LABELS_EN[t], x, y + ch * .14, 23, colors[t], 800, cw * .94);
    text(fmt(st.alive), x, y + ch * .34, square ? 76 : p ? 66 : 55, '#f7f4e8', 900, cw * .94);
    text('SURVIVORS OF  ' + fmt(st.initial), x, y + ch * .50, square ? 22 : 17, '#becbcb', 600, cw * .94);
    if (square) {
      text('LOSSES  ' + fmt(st.lost), x, y + ch * .64, 23, '#e9d6b0', 700, cw * .93);
      text(st.rate + '% SURVIVED', x, y + ch * .75, 22, '#e9d6b0', 600, cw * .93);
    } else text('LOSSES  ' + fmt(st.lost) + '    ·    ' + st.rate + '% SURVIVED', x, y + ch * .68, 18, '#e9d6b0', 700, cw * .93);
    ctx.fillStyle = '#ffffff20';
    ctx.fillRect(x - cw * .40, y + ch * .83, cw * .8, 8 * u);
    ctx.fillStyle = colors[t];
    ctx.fillRect(x - cw * .40, y + ch * .83, cw * .8 * (st.initial ? st.alive / st.initial : 0), 8 * u);
  }
  line(h * .94);
  text('TOTAL LOSSES  ' + fmt(stats[0].lost + stats[1].lost), cx, h * .967, square ? 22 : 16, '#c1cecc');
  ctx.restore();
}


// Mission scene art is projected from the same world coordinates in either renderer.
// This first cinematic pass intentionally uses lightweight projected scenery.
function drawStoryGround(project,is3d){
  const m=sim.story;if(!m)return;
  ctx.save();
  function path(points,fill,stroke,width=1,close=true){
    const p=points.map(v=>project(...v));
    if(p.some(v=>!v))return;
    ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);
    for(let i=1;i<p.length;i++)ctx.lineTo(p[i].x,p[i].y);
    if(close)ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
  }
  function ring(x,y,r,fill,stroke,width=1,z=.4,start=0,end=TAU){
    const n=32,pts=Array.from({length:n+1},(_,i)=>{
      const angle=start+(end-start)*i/n;return [x+Math.cos(angle)*r,y+Math.sin(angle)*r,z];
    });path(pts,fill,stroke,width,end-start>=TAU-.001);
  }
  const width=is3d?Math.max(1,canvas.width/850):2;
  if(!is3d){
    path([[m.gate.x-65,m.gate.y-145,0],[m.altar.x+100,m.gate.y-145,0],[m.altar.x+100,m.gate.y+145,0],[m.gate.x-65,m.gate.y+145,0]],'#716c6155','#c5b29b88',3);
    for(let x=m.gate.x-50;x<m.altar.x+100;x+=35)path([[x,m.gate.y-145,0],[x,m.gate.y+145,0]],null,'#282a293c',1,false);
    ring(m.gate.x,m.gate.y,70,m.closed?'#242f35':'#722e2e88',m.closed?'#abc9d1':'#f17155',4);
  }else{
    const x=m.gate.x,y=m.gate.y;
    path([[x,y-78,0],[x,y-78,95],[x,y-48,138],[x,y,150],[x,y+48,138],[x,y+78,95],[x,y+78,0]],m.closed?'#25313aee':'#721f27b8',m.closed?'#b5d6d9':'#e56c55',width*5);
    path([[x,y-92,0],[x,y-92,100],[x,y-60,145],[x,y,167],[x,y+60,145],[x,y+92,100],[x,y+92,0]],null,'#b5aca0',width*6,false);
  }
  for(const o of m.obstacles){
    ring(o.x,o.y,o.r,'#393d41a0','#b3aba0',width);
    if(is3d)path([[o.x,o.y-o.r,0],[o.x,o.y-o.r,42],[o.x,o.y+o.r,35],[o.x,o.y+o.r,0]],'#706e65e6','#b7b1a0',width);
  }
  const x=m.altar.x,y=m.altar.y;
  ring(x,y,45,'#262b32b0','#c0ad85',width*2);
  for(let n=0;n<3;n++){
    const rad=16+n*11;
    ring(x,y,rad,null,n<m.rings?'#ffdc84':'#96836d99',width*(n<m.rings?2.6:1.1),1);
    if(n===m.rings&&m.progress>0)ring(x,y,rad,null,m.channeling?'#fff1ae':'#e88869',width*3,1,-Math.PI/2,-Math.PI/2+TAU*m.progress);
  }
  if(m.channeling&&is3d){
    const mx=sim.x[m.mage],my=sim.y[m.mage];
    path([[mx,my,23],[x,y,8]],null,'#ffe4aabb',width*2,false);
  }
  ctx.restore();
}
function drawStoryOverlay(w,h){
  const m=sim.story;if(!m)return;
  const u=Math.min(w/720,h/720);
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
  function text(value,y,size,color){
    ctx.font='800 '+Math.max(12,size*u)+'px system-ui,sans-serif';ctx.fillStyle=color;
    ctx.fillText(value,w/2,y,w*.88);
  }
  if(intro){
    const a=Math.min(1,intro.t*2)*Math.min(1,(intro.duration-intro.t)*2);
    ctx.globalAlpha=Math.max(0,a);
    const g=ctx.createLinearGradient(0,0,0,h*.45);g.addColorStop(0,'#071014e6');g.addColorStop(1,'#07101400');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h*.45);
    text('THE DEATH GATE',h*.105,48,'#f3d59b');
    text('CAN THE GIANT HOLD THE LINE?',h*.165,20,'#fff5d9');
    text('1 GIANT  ·  12 KNIGHTS  ·  1 MAGE',h*.215,15,'#c7e1f5');
    text('VS  '+fmt(m.config.total)+' ZOMBIES',h*.25,18,'#ffb6a8');
  }else if(sim.winner!==null&&outroEnabled){
    // Leave the actual final battlefield visible before fading into the epilogue.
    if(resultElapsed<2.2){ctx.restore();return;}
    ctx.globalAlpha=Math.min(1,(resultElapsed-2.2)/.8);
    ctx.fillStyle='#09141be8';ctx.fillRect(0,0,w,h);
    text('THE DEATH GATE',h*.13,25,'#d7bd87');
    text(m.result||'BATTLE OVER',h*.30,52,sim.winner===0?'#f4d18a':'#ff9d88');
    text('SEALS COMPLETED  '+m.rings+' / 3',h*.43,24,'#f8f0dc');
    text('GIANT  '+(sim.alive[m.giant]?'SURVIVED':'FALLEN'),h*.54,21,'#cce1ee');
    text('KNIGHTS  '+m.knights.filter(i=>sim.alive[i]).length+' / 12',h*.60,21,'#cce1ee');
    text('MAGE  '+(sim.alive[m.mage]?'SURVIVED':'FALLEN'),h*.66,21,'#cce1ee');
    text('ZOMBIES DEFEATED  '+fmt(m.spawned-sim.count[1]),h*.76,20,'#e9c7bd');
    text('BATTLE TIME  '+Math.round(sim.time)+'s',h*.84,18,'#b6c5c7');
  }else if(started&&sim.winner===null){
    // The only compulsory HUD: the objective, not technical combat counters.
    const y=h*.085,spacing=29*u;
    for(let i=0;i<3;i++){
      const x=w/2+(i-1)*spacing;
      ctx.beginPath();ctx.arc(x,y,8*u,0,TAU);
      ctx.strokeStyle='#f5d38d';ctx.lineWidth=1.5*u;ctx.stroke();
      if(i<m.rings){ctx.fillStyle='#f5d38d';ctx.fill();}
      else if(i===m.rings&&m.progress>0){ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,8*u,-Math.PI/2,-Math.PI/2+m.progress*TAU);ctx.closePath();ctx.fillStyle=m.channeling?'#f5d38d':'#e78970';ctx.fill();}
    }
    if(hud)text('SEAL '+m.rings+'/3',y+22*u,13,'#e9d6ae');
  }
  ctx.restore();
}
