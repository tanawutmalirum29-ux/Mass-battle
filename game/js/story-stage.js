'use strict';

// A self-contained film set. Metres: +X east, +Y north, +Z up. Geometry and
// lighting are presentation only; the screenplay is the sole clock authority.
const storyStageColours = new Map();
function storyStageRGB(value) {
  if (Array.isArray(value)) return value;
  if (!storyStageColours.has(value)) {
    const hex = String(value || '#ffffff').replace('#', '');
    storyStageColours.set(value, [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));
  }
  return storyStageColours.get(value);
}
const storyStageSub = (a, b) => a.map((v, i) => v - b[i]);
const storyStageCross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const storyStageUnit = a => { const n = Math.hypot(...a) || 1; return a.map(v => v / n); };

class StoryMesh {
  constructor() { this.data = []; }
  clear() { this.data.length = 0; return this; }
  tri(a, b, c, colour) {
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const length=Math.hypot(nx,ny,nz);
    if (length < 1e-9) return;
    nx/=length;ny/=length;nz/=length;
    const rgb=storyStageRGB(colour),r=rgb[0],g=rgb[1],bl=rgb[2];
    this.data.push(a[0],a[1],a[2],nx,ny,nz,r,g,bl,
      b[0],b[1],b[2],nx,ny,nz,r,g,bl,c[0],c[1],c[2],nx,ny,nz,r,g,bl);
  }
  quad(a, b, c, d, colour) {
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
    let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const length=Math.hypot(nx,ny,nz);
    if(length<1e-9){this.tri(a,c,d,colour);return;}
    nx/=length;ny/=length;nz/=length;
    const rgb=storyStageRGB(colour),r=rgb[0],g=rgb[1],bl=rgb[2];
    this.data.push(a[0],a[1],a[2],nx,ny,nz,r,g,bl,b[0],b[1],b[2],nx,ny,nz,r,g,bl,
      c[0],c[1],c[2],nx,ny,nz,r,g,bl,a[0],a[1],a[2],nx,ny,nz,r,g,bl,
      c[0],c[1],c[2],nx,ny,nz,r,g,bl,d[0],d[1],d[2],nx,ny,nz,r,g,bl);
  }
  box(x, y, z, width, depth, height, colour, rotation = 0) {
    const c = Math.cos(rotation), s = Math.sin(rotation);
    const point = (a, b, h) => [x + a*c - b*s, y + a*s + b*c, z + h];
    const v = [-1, 1].flatMap(h => [-1, 1].flatMap(b => [-1, 1].map(a => point(a*width/2, b*depth/2, h<0 ? 0 : height))));
    for (const face of [[0,2,3,1], [4,5,7,6], [0,1,5,4], [2,6,7,3], [0,4,6,2], [1,3,7,5]]) {
      this.quad(...face.map(i => v[i]), colour);
    }
  }
  cylinder(a, b, radius, colour, segments = 8, radiusEnd = radius) {
    const axis = storyStageUnit(storyStageSub(b, a));
    const side = storyStageUnit(storyStageCross(axis, Math.abs(axis[2]) < .9 ? [0,0,1] : [0,1,0]));
    const up = storyStageCross(axis, side);
    const ring = (p, r) => Array.from({length: segments}, (_, i) => {
      const angle = i*Math.PI*2/segments;
      return p.map((v, j) => v + r*(side[j]*Math.cos(angle) + up[j]*Math.sin(angle)));
    });
    const lo = ring(a, radius), hi = ring(b, radiusEnd);
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      this.tri(a, lo[j], lo[i], colour);
      this.quad(lo[i], lo[j], hi[j], hi[i], colour);
      this.tri(b, hi[i], hi[j], colour);
    }
  }
  ellipsoid(x, y, z, rx, ry, rz, colour, segments = 8) {
    const latitudes = Math.max(4, Math.ceil(segments*.65));
    const point = (i, j) => {
      const a = i*Math.PI*2/segments, p = j*Math.PI/latitudes;
      return [x+Math.cos(a)*Math.sin(p)*rx, y+Math.sin(a)*Math.sin(p)*ry, z+Math.cos(p)*rz];
    };
    for (let j=0; j<latitudes; j++) for (let i=0; i<segments; i++) {
      this.quad(point(i,j), point(i+1,j), point(i+1,j+1), point(i,j+1), colour);
    }
  }
}

function storyStageFloor(mesh, x, y, width, depth, z, colour) {
  mesh.quad([x-width/2,y-depth/2,z],[x+width/2,y-depth/2,z],
    [x+width/2,y+depth/2,z],[x-width/2,y+depth/2,z],colour);
}
function storyStageRoof(mesh, x, y, z, width, depth, rise, colour, ridgeColour='#734a38') {
  const w=width/2,d=depth/2;
  mesh.quad([x-w,y-d,z],[x+w,y-d,z],[x+w,y,z+rise],[x-w,y,z+rise],colour);
  mesh.quad([x-w,y,z+rise],[x+w,y,z+rise],[x+w,y+d,z],[x-w,y+d,z],ridgeColour);
  mesh.tri([x-w,y-d,z],[x-w,y,z+rise],[x-w,y+d,z],'#d4b998');
  mesh.tri([x+w,y-d,z],[x+w,y+d,z],[x+w,y,z+rise],'#c6a884');
  mesh.cylinder([x-w-.1,y,z+rise],[x+w+.1,y,z+rise],.12,'#654338',5);
  for(let s=-1;s<=1;s+=2) for(let row=1;row<5;row++) {
    const q=row/5, zz=z+rise*(1-q)+.025;
    mesh.cylinder([x-w,y+s*d*q,zz],[x+w,y+s*d*q,zz],.037,'#543f38',4);
  }
}
function storyStageHouse(mesh, x, y, w, d, h, roof='#a86448', plaster='#dec9a3') {
  storyStageFloor(mesh,x+.6,y-.5,w+1.6,d+1.8,.012,'#53644a');
  mesh.box(x,y,0,w+.2,d+.2,.42,'#8d9685');
  mesh.box(x,y,.35,w,d,h,plaster);
  const front=y-d/2-.025;
  // Timber frame, broad eaves, small stone plinth and recessed window panes.
  for(const dx of [-w/2,w/2,0]) mesh.box(x+dx,front,.4,.17,.12,h+.04,'#6c5140');
  for(const z of [.55,h*.58,h+.3]) mesh.box(x,front,z,w+.1,.12,.14,'#76503c');
  mesh.box(x,front-.055,.42,1.22,.12,2.05,'#574536');
  for(const dx of [-.43,0,.43])mesh.box(x+dx,front-.13,.46,.035,.025,1.91,'#9d7751');
  mesh.ellipsoid(x+.37,front-.15,1.36,.055,.035,.055,'#d3ad67',6);
  for(const dx of [-w*.3,w*.3]) {
    mesh.box(x+dx,front-.07,1.45,1.25,.07,1.15,'#4c5d5b');
    mesh.box(x+dx,front-.13,1.98,1.34,.07,.09,'#ccb882');
    mesh.box(x+dx,front-.13,1.45,.08,.07,1.16,'#ccb882');
    mesh.box(x+dx,front-.15,1.4,1.45,.22,.12,'#71523c');
    mesh.box(x+dx,front-.19,1.52,1.35,.17,.12,'#70895a');
  }
  storyStageRoof(mesh,x,y,h+.38,w+1,d+1,h*.52,roof);
  mesh.box(x+w*.3,y+d*.22,h+.7,.68,.74,h*.72,'#9b8d7c');
  mesh.box(x+w*.3,y+d*.22,h+h*.72+1,.83,.86,.18,'#cab99a');
  // Visible side braces do not cover the entrance or the pedestrian lane.
  for(const side of [-1,1]) for(const dy of [-d*.42,d*.42])
    mesh.box(x+side*(w/2+.025),y+dy,.4,.12,.15,h,'#805b43');
  mesh.cylinder([x-w/2,front-.1,.6],[x,front-.1,h*.56],.07,'#805b43',4);
  mesh.cylinder([x,front-.1,h*.56],[x+w/2,front-.1,.6],.07,'#805b43',4);
}

function storyStageTower(mesh, x, y, radius, height, roof=false) {
  mesh.cylinder([x,y,0],[x,y,height],radius,'#acb3a0',12,radius*.9);
  mesh.cylinder([x,y,.1],[x,y,.48],radius+.3,'#7f9187',12);
  for(const z of [height*.43,height-.5])mesh.cylinder([x,y,z],[x,y,z+.26],radius+.1,'#c9cab1',12);
  for(let k=0;k<12;k++) {
    const a=k*Math.PI/6, xx=x+Math.cos(a)*radius*.92, yy=y+Math.sin(a)*radius*.92;
    mesh.box(xx,yy,height,.75,.7,1.12,'#c1c5af',a);
    if(k%3===0) {
      mesh.box(x+Math.cos(a)*(radius+.02),y+Math.sin(a)*(radius+.02),height*.53,.14,.64,1.35,'#334644',a);
    }
  }
  if(roof) {
    mesh.cylinder([x,y,height+.55],[x,y,height+5.2],radius+1,'#3c6670',12,0);
    mesh.cylinder([x,y,height+5.0],[x,y,height+6.2],.085,'#d8b16d',6);
    mesh.ellipsoid(x,y,height+6.35,.22,.22,.3,'#ebca7c',7);
  }
}

function storyStageWall(mesh, x, y, length, vertical=false) {
  const angle=vertical?Math.PI/2:0;
  mesh.box(x,y,0,length,1.9,6,'#a6ae99',angle);
  mesh.box(x,y,5.7,length,2.65,.45,'#c2c5a9',angle);
  mesh.box(x,y,0,length,2.35,.55,'#7e9081',angle);
  const point=(u,v,z)=>[x+(vertical?-v:u),y+(vertical?u:v),z];
  for(let u=-length/2+.6;u<length/2;u+=2.25) {
    const p=point(u,0,6.1);
    mesh.box(p[0],p[1],p[2],1.2,2.45,1.15,'#b9bea5',angle);
  }
  // Offset stone courses make the curtain walls legible in an establishing shot.
  for(let row=1;row<8;row++) {
    const z=row*.71;
    const a=point(-length/2,-.968,z),b=point(length/2,-.968,z);
    mesh.cylinder(a,b,.025,'#7d8b7b',4);
    for(let u=-length/2+(row%2)*1.35;u<length/2;u+=2.7) {
      mesh.cylinder(point(u,-.97,z-.64),point(u,-.97,z),.022,'#7d8b7b',4);
    }
  }
}

// One wind field drives the set, with a slow gust and a small travelling ripple.
// It is sampled from screenplay time, never integrated from the last frame.
function storyStageBreeze(x,y,time) {
  return .70+.17*Math.sin(time*.63-x*.018+y*.011)+.09*Math.sin(time*1.37-x*.041-y*.027);
}
function storyStageTree(mesh, x, y, height, variant=0, canopy=true) {
  storyStageFloor(mesh,x+.3,y+.3,height*.68,height*.68,.016,'#526848');
  mesh.cylinder([x,y,0],[x+.18,y,height*.7],height*.055,'#725b41',6,height*.028);
  if(canopy)drawStoryTreeCrown(mesh,x,y,height,variant,null);
}
function drawStoryTreeCrown(mesh,x,y,height,variant,time) {
  const colours=['#647f4f','#728b50','#54744a'];
  for(let n=0;n<4;n++) {
    const a=n*2.4+variant, spread=height*.18;
    const weight=.52+n*.16;
    const sway=time===null?0:height*.025*weight*(storyStageBreeze(x,y,time)-.48);
    const flutter=time===null?0:Math.sin(time*1.8+n*.9+x*.11)*height*.003*weight;
    const xx=x+Math.cos(a)*spread+sway,yy=y+Math.sin(a)*spread+sway*.48+flutter,z=height*(.61+n*.078);
    mesh.cylinder([x,y,height*.4],[xx,yy,z],.12,'#6c5940',5,.045);
    mesh.ellipsoid(xx,yy,z,height*.3,height*.26,height*.27,colours[(n+variant)%3],7);
  }
}
const STORY_NEAR_TREES=[[-35,31,6],[36,12,6.1],[-37,8,5.6],[30,34,6],[15,-3,4.4],[-29,-22,4.2]];
const STORY_MARKET_STALLS=[[-25,-3,'#ad6753'],[-25,4,'#d6b775'],[-13.5,3.3,'#5c8580'],[-13.8,-6.6,'#8b7393']];

// The ridge and both sides remain tied to their poles. Only the centre of
// the canvas and its hanging valance can billow, so nothing floats off a stall.
function storyStageAwningPoint(x,y,time,u,v) {
  const edge=Math.sin(Math.PI*u),span=Math.sin(Math.PI*v);
  const wind=storyStageBreeze(x,y,time);
  const ripple=Math.sin(time*2.0-u*6.2+v*2.4+x*.1);
  return [x-2.1+4.2*u,y-1.2+1.9*v,
    2.35+.60*v-edge*span*(.10-.045*wind)+edge*span*.025*ripple];
}
function drawStoryAwning(mesh,x,y,colour,time) {
  for(let col=0;col<12;col++) {
    const u=col/12,v=(col+1)/12,tint=col%2?'#dcd0a7':colour;
    for(let row=0;row<3;row++) {
      const a=row/3,b=(row+1)/3;
      mesh.quad(storyStageAwningPoint(x,y,time,u,a),storyStageAwningPoint(x,y,time,v,a),
        storyStageAwningPoint(x,y,time,v,b),storyStageAwningPoint(x,y,time,u,b),tint);
    }
    const hem=t=>[x-2.1+4.2*t,y-1.2-.055*Math.sin(time*2.5-t*5.8+x*.17)*Math.sin(Math.PI*t),
      2.12+.025*Math.sin(time*2.5-t*5.8+x*.17)*Math.sin(Math.PI*t)];
    mesh.quad(storyStageAwningPoint(x,y,time,u,0),storyStageAwningPoint(x,y,time,v,0),hem(v),hem(u),tint);
  }
}
function storyStageBarrel(mesh, x, y, z=0, scale=1) {
  mesh.cylinder([x,y,z+.05],[x,y,z+.9*scale],.38*scale,'#966d43',10);
  mesh.cylinder([x,y,z+.09],[x,y,z+.17],.4*scale,'#526061',10);
  mesh.cylinder([x,y,z+.70*scale],[x,y,z+.78*scale],.4*scale,'#526061',10);
  mesh.cylinder([x,y,z+.9*scale],[x,y,z+.93*scale],.36*scale,'#b28a56',10);
}
function storyStageSack(mesh,x,y,z=.0,scale=1,colour='#c9b785') {
  mesh.ellipsoid(x,y,z+.45*scale,.37*scale,.3*scale,.47*scale,colour,7);
  mesh.cylinder([x,y,z+.79*scale],[x+.06,y,z+.99*scale],.13*scale,'#bca574',6,.07*scale);
}

function buildStorySet(mesh) {
  const grass='#738360',stone='#b9b49c';
  storyStageFloor(mesh,0,0,680,680,-1.25,'#536d5c');
  storyStageFloor(mesh,0,-188,680,292,0,grass);
  storyStageFloor(mesh,0,153,680,370,0,grass);
  storyStageFloor(mesh,0,-38,680,8,-.68,'#447c83');
  for(const [a,b] of [[-44,-42],[-34,-32]]) {
    const za=a===-44?0:-.68,zb=a===-44?-.68:0;
    mesh.quad([-340,a,za],[340,a,za],[340,b,zb],[-340,b,zb],'#8a9878');
  }
  // Roads and square: individual large paving stones are baked into the set.
  storyStageFloor(mesh,0,-82,11.5,80,.025,'#b6a88b');
  storyStageFloor(mesh,0,1.5,11.5,67,.025,'#bab39a');
  storyStageFloor(mesh,0,12,76,5.7,.028,'#aca88e');
  storyStageFloor(mesh,0,-13,76,5.6,.028,'#aaa88d');
  storyStageFloor(mesh,-19,0,16,17,.03,'#b3ad92');
  storyStageFloor(mesh,20,8,11,9,.03,'#c0b79c');
  for(let row=0;row<39;row++)for(let col=0;col<6;col++) {
    const y=-30+row*1.55,x=-4.8+col*1.85+(row%2)*.22;
    storyStageFloor(mesh,x,y,1.72,1.40,.032,(row+col)%3?'#b9b49e':'#c6bfa6');
  }
  // Stone bridge over the water and real supports underneath the road deck.
  mesh.box(0,-38,-.8,12.1,11.2,1.02,'#9f9f88');
  mesh.box(0,-38,.16,12.1,11.2,.12,'#c0b9a0');
  mesh.quad([-6.05,-44.8,.03],[6.05,-44.8,.03],[6.05,-43.6,.28],[-6.05,-43.6,.28],'#bbb39a');
  mesh.quad([-6.05,-32.4,.28],[6.05,-32.4,.28],[6.05,-31.2,.03],[-6.05,-31.2,.03],'#bbb39a');
  for(const side of [-1,1]) {
    mesh.box(side*6,-38,.25,.45,11.4,.65,'#b0b29c');
    for(const yy of [-42.5,-38,-33.5]) mesh.box(side*6,yy,.25,.65,.65,.92,'#d0c7aa');
  }
  storyStageWall(mesh,-25,-28,38);
  storyStageWall(mesh,25,-28,38);
  storyStageWall(mesh,-44,7,70,true);
  storyStageWall(mesh,44,7,70,true);
  storyStageWall(mesh,0,42,88);
  for(const x of [-44,44]) for(const y of [-28,7,42]) storyStageTower(mesh,x,y,3.4,8.7);
  for(const x of [-9,9]) storyStageTower(mesh,x,-28,4.05,10.4);
  // A real arch, with an open centre. The portcullis is the only moving barrier.
  for(let k=0;k<16;k++) {
    const a=k*Math.PI/16,b=(k+1)*Math.PI/16;
    const ring=(r,t,yy)=>[Math.cos(t)*r,yy,4.65+Math.sin(t)*r];
    for(const yy of [-29.08,-26.92])mesh.quad(ring(5,a,yy),ring(6.3,a,yy),ring(6.3,b,yy),ring(5,b,yy),k%2?'#c4c5a9':'#d2cbb1');
    mesh.quad(ring(5,a,-29.08),ring(5,b,-29.08),ring(5,b,-26.92),ring(5,a,-26.92),'#8d9b89');
    mesh.quad(ring(6.3,a,-29.08),ring(6.3,b,-29.08),ring(6.3,b,-26.92),ring(6.3,a,-26.92),'#c0c3a8');
  }
  for(const x of [-5.65,5.65]) mesh.box(x,-28,0,1.3,2.16,4.8,'#c2c3a7');
  mesh.box(0,-28,10.25,11.7,2.6,.55,'#c4c8b0');
  for(let x=-5;x<=5;x+=2)mesh.box(x,-28,10.75,1.05,2.5,.85,'#c7c9ae');
  // Gate winch: drum, rope, ratchet and standing handwheel inside the west tower.
  mesh.box(-5.9,-24.1,0,1.7,1.4,.3,'#9c9d84');
  for(const x of [-6.5,-5.3])mesh.box(x,-24.1,.2,.17,.55,1.3,'#74553c');
  mesh.cylinder([-6.55,-24.1,1.14],[-5.2,-24.1,1.14],.29,'#8a6340',10);
  mesh.cylinder([-5.1,-24.1,1.14],[-5.0,-24.1,1.14],.62,'#4a5f60',10);
  for(let k=0;k<6;k++) {
    const a=k*Math.PI/3;
    mesh.cylinder([-4.95,-24.1,1.14],[-4.95,-24.1+Math.cos(a)*.62,1.14+Math.sin(a)*.62],.045,'#b7a77c',5);
  }
  mesh.cylinder([-5.95,-24.1,1.2],[-5.95,-26.8,9.7],.045,'#c1af7f',5);
  // Castle: open audience courtyard, throne, carved colonnade and high rear keep.
  storyStageFloor(mesh,0,24.3,19,16,.035,'#c6baa0');
  for(let x=-8.5;x<9;x+=1.7)for(let y=17.5;y<31;y+=1.7)
    storyStageFloor(mesh,x,y,1.62,1.62,.04,(Math.round(x*10+y*10)%4)?'#c7bea7':'#b6b39e');
  mesh.box(0,35,0,24,5,10.5,'#c8c3a8');
  mesh.box(0,32.45,0,7,.15,5.1,'#636f67');
  mesh.box(0,32.35,.05,4.8,.12,4.8,'#6a4d3b');
  for(const x of [-.8,.8])mesh.box(x,32.23,.2,.10,.1,4.45,'#ad8955');
  for(const x of [-8,-4,4,8]) {
    mesh.box(x,32.43,5.9,1.65,.16,2.55,'#4b7375');
    mesh.box(x,32.3,5.9,.12,.1,2.6,'#d8c99b');
    mesh.box(x,32.3,7.25,1.7,.1,.12,'#d8c99b');
    mesh.box(x,32.23,5.7,2,.4,.22,'#e1d0a7');
  }
  mesh.box(0,35,10.4,24.8,5.8,.5,'#d7cfb3');
  for(let x=-11.4;x<=12;x+=2)mesh.box(x,32.3,10.9,1.05,.9,1.1,'#d8d0b1');
  for(const side of [-1,1]) {
    mesh.box(side*10.2,27.8,0,1.3,10.5,4.7,'#c1bda1');
    for(const y of [19,24.7,30]) {
      mesh.box(side*9.1,y,0,1.1,1.1,.24,'#aaa98f');
      mesh.cylinder([side*9.1,y,.2],[side*9.1,y,5.1],.32,'#ddd1af',9,.26);
      mesh.box(side*9.1,y,4.95,1,1,.4,'#bcaf8e');
    }
    mesh.box(side*9.1,24.5,5.35,1.2,12.3,.35,'#b3a180');
    storyStageTower(mesh,side*14,34,4.3,12.4,true);
  }
  // Paired thrones sit behind the actors, so shoes remain on the same ground.
  mesh.box(0,30.3,0,8,3,.35,'#b8ab8d');
  for(const x of [-1.75,1.75]) {
    mesh.box(x,30.7,.35,1.28,1.2,.55,'#795c40');
    mesh.box(x,30.7,.92,1.15,1.05,.16,'#47737b');
    mesh.box(x,31.27,.94,1.4,.24,1.7,'#b7975b');
    mesh.box(x,31.1,1.1,1.1,.08,1.35,'#386a78');
    mesh.ellipsoid(x,31.28,2.67,.4,.16,.25,'#dfc47d',7);
    for(const side of [-1,1])mesh.box(x+side*.7,30.65,.8,.12,1.25,.6,'#c4a365');
  }
  storyStageFloor(mesh,0,23,3,12,.044,'#527b7c');
  for(const x of [-1.43,1.43])storyStageFloor(mesh,x,23,.075,12,.046,'#d1bd84');
  // Houses are arranged around walkable lanes, rather than scattered over paths.
  const houses=[[-33,-16,7.4,6,4.1,'#a36548'],[-22,-20,7,5.8,3.4,'#8a5745'],[-34,-3,7.4,6.1,4.7,'#a76d4e'],
    [-34,16.9,7.1,6.3,4.4,'#637e76'],[32,-16,7.7,6.3,4.3,'#8e6650'],[21,-20,6.6,5.4,3.3,'#ad754c'],
    [34,-1,7,6,4.3,'#668078'],[34,25,6.6,6.8,4.5,'#aa7252']];
  for(const h of houses)storyStageHouse(mesh,...h);
  // Granary: raised door, visible stacked sacks and roof vents.
  storyStageHouse(mesh,-23,24,10,7,5.1,'#8e6647','#c5b490');
  mesh.box(-23,20.4,.4,3.2,.18,3.4,'#654c35');
  for(let k=0;k<10;k++)storyStageSack(mesh,-26+(k%5)*.72,18.7-Math.floor(k/5)*.65,0,.9);
  for(let k=0;k<3;k++)storyStageBarrel(mesh,-18.9+k*.8,20.5,0,.8);
  // Infirmary is an open hospital yard with a covered rear ward.
  storyStageHouse(mesh,24,17.5,9.2,6.1,3.5,'#5f7e79','#d9ceb0');
  mesh.box(24,14.38,1.9,2.4,.1,.65,'#ece2be');
  mesh.box(24,14.28,2,.48,.06,.45,'#ad554a');
  mesh.box(24,14.24,2.17,.9,.06,.12,'#ad554a');
  for(const x of [17.2,24.1]) {
    mesh.box(x,7.3,.34,1.2,2.25,.19,'#795a42');
    mesh.box(x,7.3,.53,1.13,2.18,.16,'#ded6b4');
    mesh.box(x,8,.7,.9,.5,.18,'#eee4c5');
    for(const dx of [-.45,.45])for(const dy of [-.9,.9])mesh.box(x+dx,7.3+dy,0,.1,.1,.4,'#71543c');
  }
  storyStageBarrel(mesh,28,9.8,0,.8);
  // Market stalls, food, a fountain and a cartwright's workbench.
  for(const [x,y] of STORY_MARKET_STALLS) {
    mesh.box(x,y,0,3.7,1.7,.9,'#986b42');
    for(const xx of [-1.9,1.9])for(const yy of [-.9,.9])mesh.cylinder([x+xx,y+yy,0],[x+xx,y+yy,2.85],.08,'#75553a',5);
    for(const yy of [-1.2,.7])mesh.cylinder([x-2.1,y+yy,yy<0?2.35:2.95],
      [x+2.1,y+yy,yy<0?2.35:2.95],.035,'#75553a',4);
    for(let k=0;k<12;k++)mesh.ellipsoid(x-1.3+(k%6)*.5,y-.4+Math.floor(k/6)*.6,1.1,.19,.18,.18,k%3?'#b58d46':'#ba6048',6);
  }
  mesh.cylinder([-19,-8,.02],[-19,-8,.32],1.4,'#b4b39b',12);
  mesh.cylinder([-19,-8,.3],[-19,-8,.6],1.15,'#d0c6a6',12);
  mesh.cylinder([-19,-8,.61],[-19,-8,.63],.98,'#5d9190',14);
  mesh.cylinder([-19,-8,.5],[-19,-8,1.6],.18,'#c7b995',8);
  mesh.ellipsoid(-19,-8,1.57,.52,.52,.15,'#c9bf9e',9);
  mesh.box(-12,-18,.8,2.5,1,.18,'#886341');
  for(const x of [-13,-11])mesh.box(x,-18,0,.12,.8,.8,'#735438');
  // Camp in the distance: practical tents, extinguished fire and supply barrels.
  for(const [x,y] of [[-20,-87],[-10,-95],[12,-91],[23,-84]]) {
    const c='#967d62';
    mesh.quad([x-3,y-3,.05],[x+3,y-3,.05],[x+3,y,3.2],[x-3,y,3.2],c);
    mesh.quad([x-3,y,3.2],[x+3,y,3.2],[x+3,y+3,.05],[x-3,y+3,.05],'#766957');
    mesh.tri([x-3,y-3,.05],[x-3,y,3.2],[x-3,y+3,.05],'#aa9170');
    mesh.cylinder([x-3.2,y,0],[x-3.2,y,3.3],.075,'#6b533c',5);
    for(const yy of [-4,4])mesh.cylinder([x-3.2,y,3.3],[x-4,y+yy,.03],.025,'#c2af81',4);
    storyStageBarrel(mesh,x+3.8,y,0,.8);
  }
  // An open ration tub: slatted sides, a visible bottom and the last few grains.
  const tubX=-3.6,tubY=-86.25;
  mesh.cylinder([tubX,tubY,.05],[tubX,tubY,.11],.47,'#725637',12);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
    const rim=(angle,r,z)=>[tubX+Math.cos(angle)*r,tubY+Math.sin(angle)*r,z];
    mesh.quad(rim(a,.46,.08),rim(b,.46,.08),rim(b,.53,.54),rim(a,.53,.54),i%2?'#9a764c':'#89683f');
    mesh.cylinder(rim(a,.52,.44),rim(b,.52,.44),.025,'#515955',4);
  }
  for(let i=0;i<5;i++) mesh.ellipsoid(tubX+.1*Math.cos(i*2),tubY+.12*Math.sin(i*2),.15,.042,.036,.03,'#dfc18a',5);
  for(let k=0;k<9;k++) {
    const a=k*Math.PI*2/9;
    mesh.ellipsoid(17+Math.cos(a),-80+Math.sin(a),.2,.32,.28,.22,'#889084',6);
  }
  // Framing greenery and distant ridges give the set a horizon at every angle.
  for(let k=0;k<32;k++) {
    const side=k%2?1:-1,x=side*(53+(k%5)*9),y=-104+(k*17)%176;
    storyStageTree(mesh,x,y,5.5+(k%4)*1.15,k%3);
  }
  for(const [x,y,h] of STORY_NEAR_TREES)storyStageTree(mesh,x,y,h,1,false);
  for(let k=0;k<16;k++) {
    const a=k*Math.PI*2/16,x=Math.cos(a)*300,y=Math.sin(a)*315;
    mesh.ellipsoid(x,y,-13,108,83,36+(k%4)*10,k%2?'#6a8b80':'#729384',11);
  }
  // Wall banners and castle standards; fabric itself is drawn each frame.
  for(const [x,y,z] of STORY_SET_FLAGS)mesh.cylinder([x,y,z],[x,y,z+4.2],.065,'#a89362',6);
}

const STORY_SET_FLAGS = [
  [-9,-28,11.55],[9,-28,11.55],[-44,-28,9.8],[44,-28,9.8],
  [-14,34,18.8],[14,34,18.8],[-10,-88,0],[10,-88,0],[-7,30,0],[7,30,0]
];
function drawStoryStandard(mesh,x,y,z,time,red=false) {
  const colour=red?'#a45648':'#477c85';
  for(let n=0;n<8;n++) {
    const u=n/8,v=(n+1)/8;
    for(let row=0;row<3;row++) {
      const a=row/3,b=(row+1)/3;
      mesh.quad(storyStageBannerPoint(x,y,z,time,u,a),storyStageBannerPoint(x,y,z,time,v,a),
        storyStageBannerPoint(x,y,z,time,v,b),storyStageBannerPoint(x,y,z,time,u,b),
        (n===3||n===4)&&row===1?'#d5c08c':colour);
    }
  }
}
function storyStageBannerPoint(x,y,z,time,u,v) {
  const gust=storyStageBreeze(x,y,time),phase=u*6.7-time*2.5+x*.13+y*.04;
  const ripple=Math.sin(phase+v*.8)*(.13+.13*gust)*u+
    Math.sin(phase*1.8-v*2.5+time*.7)*.048*u*u;
  return [x+u*2.15-.055*u*v,y+ripple,z+3.9-1.35*v-.10*u-
    .035*u*Math.sin(phase-v*2.3)];
}

function drawStoryWater(mesh,time) {
  // Drifting, tapering ribbons wrap only after their width has eased to zero.
  // Their modulo seam therefore cannot jump an entire visible river highlight.
  for(let k=0;k<34;k++) {
    const phase=((k*.61803398875+time*.0045)%1+1)%1;
    const x=-110+220*phase;
    const fade=Math.sin(Math.PI*phase)**2;
    const y=-41.2+(k%6)*1.12+.16*Math.sin(time*.6+k*1.7);
    const length=(1.4+(k%4)*.48)*fade,thickness=(.022+.014*(k%3))*fade;
    const bend=Math.sin(time*.85+k)*.085;
    mesh.quad([x-length,y,-.656],[x,y+thickness+bend,-.654],
      [x+length,y+.035,-.656],[x,y-thickness+bend,-.654],k%3?'#76a49f':'#91b5a9');
  }
  // Four small continuous arcs spill into the market fountain. The fountain
  // remains legible in the opening square shot without a particle simulation.
  for(let jet=0;jet<4;jet++) {
    const angle=jet*Math.PI*.5+.35,c=Math.cos(angle),s=Math.sin(angle);
    const point=u=>[-19+c*(.25+.53*u),-8+s*(.25+.53*u),1.57+.20*Math.sin(Math.PI*u)-.9*u*u];
    for(let segment=0;segment<5;segment++) {
      const u=segment/5,v=(segment+1)/5;
      mesh.cylinder(point(u),point(v),.018+.004*Math.sin(time*4-jet-segment),
        segment%2?'#c1d6c0':'#8cbab0',3,.015);
    }
    const phase=((time*.72+jet*.25)%1+1)%1,radius=.07+.12*phase;
    const cx=-19+c*.78,cy=-8+s*.78;
    const width=.011*Math.sin(Math.PI*phase);
    for(let arc=0;arc<8;arc++) {
      const a=arc*Math.PI/4,b=(arc+1)*Math.PI/4;
      const p=(r,t)=>[cx+Math.cos(t)*r,cy+Math.sin(t)*r,.645];
      mesh.quad(p(radius-width,a),p(radius+width,a),p(radius+width,b),p(radius-width,b),'#a9c8b7');
    }
  }
}
function drawStoryReeds(mesh,time) {
  for(const side of [-1,1])for(let clump=0;clump<9;clump++) {
    const x=side*(9+clump*3.8),y=-43.5+(clump%2)*.28,ground=-(y+44)*.34;
    for(let blade=0;blade<3;blade++) {
      const xx=x+(blade-1)*.10,height=.34+(clump%3)*.09+blade*.045;
      const bend=height*(.15+.13*storyStageBreeze(xx,y,time)+.06*Math.sin(time*2+clump+blade));
      const base=[xx,y,ground],middle=[xx+bend*.3,y+.025,ground+height*.5],tip=[xx+bend,y+.07,ground+height];
      mesh.quad([base[0]-.025,base[1],base[2]],[base[0]+.025,base[1],base[2]],
        [middle[0]+.018,middle[1],middle[2]],[middle[0]-.018,middle[1],middle[2]],blade%2?'#75885a':'#8c9b61');
      mesh.tri([middle[0]-.018,middle[1],middle[2]],[middle[0]+.018,middle[1],middle[2]],tip,blade%2?'#75885a':'#8c9b61');
    }
  }
}
function drawStoryCart(mesh,cart,time) {
  if(!cart||cart.visible===false)return;
  const x=cart.x||0,y=cart.y||0,z=cart.z||0,heading=Number.isFinite(cart.rotation)?cart.rotation:Math.PI/2;
  const c=Math.cos(heading),s=Math.sin(heading);
  const p=(a,b,h)=>[x+a*c-b*s,y+a*s+b*c,z+h];
  const box=(a,b,h,w,d,hh,col)=>{const q=p(a,b,h);mesh.box(...q,w,d,hh,col,heading);};
  box(0,0,.64,3.2,1.8,.23,'#926c45');
  for(let n=-2;n<=2;n++)box(n*.59,0,.89,.06,1.76,.035,'#614d36');
  for(const side of [-1,1]) {
    for(let h=1;h<1.65;h+=.22)box(0,side*.93,h,3.45,.09,.15,'#b08a54');
    for(const a of [-1.56,1.56])box(a,side*.93,.7,.14,.14,1,'#785637');
    mesh.cylinder(p(-1.15,side*1.07,.58),p(1.1,side*1.07,.58),.055,'#715238',5);
  }
  for(const a of [-1.15,1.15]) {
    mesh.cylinder(p(a,-1.4,.59),p(a,1.4,.59),.085,'#5c5745',6);
    for(const side of [-1,1]) {
      const broken=cart.broken&&a>0&&side<0;
      const wheelH=broken?.43:.59, q=p(a,side*1.2,wheelH);
      const axis=broken?[c*.25-s*.06,s*.25+c*.06,-.04]:[-s*.15,c*.15,0];
      mesh.cylinder(q.map((v,i)=>v-axis[i]),q.map((v,i)=>v+axis[i]),.59,'#625c4c',12);
      mesh.cylinder(q.map((v,i)=>v-axis[i]*1.08),q.map((v,i)=>v+axis[i]*1.08),.47,'#aa8553',12);
      const spin=Number.isFinite(cart.travel)?cart.travel/.59:((cart.y+63)/.59);
      for(let n=0;n<8;n++) {
        const angle=n*Math.PI/4+spin;
        mesh.cylinder(p(a,side*1.37,wheelH),p(a+Math.cos(angle)*.49,side*1.37,wheelH+Math.sin(angle)*.49),.036,'#dfbd77',4);
      }
      mesh.ellipsoid(...p(a,side*1.4,wheelH),.12,.12,.12,'#6e6450',6);
    }
  }
  for(const side of [-1,1])mesh.cylinder(p(1.4,side*.58,.85),p(3.2,side*.58,.65),.075,'#8c6a44',6);
  const sackCount=cart.loaded===false?0:5;
  for(let k=0;k<sackCount;k++) {
    const q=p(-1+(k%3)*.8,-.42+Math.floor(k/3)*.75,.89);
    storyStageSack(mesh,...q,.8,k%2?'#cab787':'#b6a881');
  }
  // A rolled blanket makes this a refugee cart before it becomes a relief wagon.
  const blanket=p(-.4,.05,1.6);
  mesh.cylinder(blanket, p(.8,.05,1.6),.24,'#65888b',8);
}
function drawStorySetMotion(mesh,frame) {
  const time=frame.time||0,open=Math.min(1,Math.max(0,frame.gateOpen??1));
  const lift=open*7.3;
  for(let x=-4.7;x<=4.71;x+=.59) {
    // The upper end disappears into the stone gatehouse instead of rising
    // implausibly above the towers. The lower edge is the physical clearance.
    const archTop=4.65+Math.sqrt(Math.max(0,25-x*x)),bottom=.18+lift;
    if(bottom<archTop)mesh.box(x,-28.25,bottom,.085,.14,archTop-bottom,'#68746b');
    mesh.tri([x-.075,-28.32,.18+lift],[x+.075,-28.32,.18+lift],[x,-28.32,-.12+lift],'#b0b49d');
  }
  for(let z=.7;z<8.5;z+=1.35) {
    const zz=z+lift;
    if(zz>9.45)continue;
    const half=zz<4.65?4.8:Math.min(4.8,Math.sqrt(Math.max(0,25-(zz-4.65)**2)));
    if(half>.05)mesh.box(0,-28.25,zz,half*2,.18,.14,'#596d66');
  }
  for(const [x,y,z]of STORY_SET_FLAGS)drawStoryStandard(mesh,x,y,z,time,y<-50);
  for(const [x,y,height]of STORY_NEAR_TREES)drawStoryTreeCrown(mesh,x,y,height,1,time);
  for(const [x,y,colour]of STORY_MARKET_STALLS)drawStoryAwning(mesh,x,y,colour,time);
  drawStoryWater(mesh,time);
  drawStoryReeds(mesh,time);
  if(frame.looseSack)drawStorySupplyBag(mesh,[...frame.looseSack,.31]);
  drawStoryCart(mesh,frame.cart,time);
  drawStoryCart(mesh,frame.supplyCart,time);
  // The obstruction named by the screenplay has a visible contact point.
  // Once levered loose it falls beside the winch and remains there afterwards.
  if(time>=194) {
    const drop=Math.max(0,Math.min(1,(time-211)/.8));
    mesh.box(-4.3-1.8*drop,-25.3+1.5*drop,.8*(1-drop)+.05,
      2.25,.23,.2,'#79583b',-.78+drop*1.4);
    for(let k=0;k<3;k++)mesh.box(-4.8-k*.38-drop,-25.05+.22*k+drop,
      .035+.7*(1-drop),.36,.10,.07,'#a4804e',k*.6);
  }
  // Small torches on either side of the gate and the castle entrance.
  for(const [x,y,z]of [[-5.9,-29.3,3.5],[5.9,-29.3,3.5],[-7.8,31.9,2.5],[7.8,31.9,2.5]]) {
    mesh.cylinder([x,y,z-.6],[x,y-.23,z],.06,'#5a5743',5);
    const flicker=.13*Math.sin(time*12+x);
    mesh.ellipsoid(x,y-.23,z+.22,.14,.13,.31+flicker,'#e8ad53',6);
    mesh.ellipsoid(x,y-.24,z+.14,.075,.065,.19,'#f6dc84',5);
  }
  for(const effect of frame.effects||[]) {
    if(!Number.isFinite(effect.x)||!Number.isFinite(effect.y))continue;
    const age=Number.isFinite(effect.age)?effect.age:time%1;
    if(effect.type==='dust'||effect.kind==='dust')for(let k=0;k<5;k++) {
      const a=k*2.4;
      mesh.ellipsoid(effect.x+Math.cos(a)*age,effect.y+Math.sin(a)*age,(effect.z||0)+.2+age*.25,.15+age*.2,.1+age*.12,.1,'#b4a78c',5);
    }
    if(effect.type==='spark'||effect.kind==='spark')for(let k=0;k<6;k++) {
      const a=k*2.4+time;
      mesh.cylinder([effect.x,effect.y,(effect.z||1)+.1],
        [effect.x+Math.cos(a)*.2,effect.y+Math.sin(a)*.2,(effect.z||1)+.2],.012,'#f0d48b',4);
    }
  }
}

function storyStageLookAt(eye,target) {
  const z=storyStageUnit(storyStageSub(eye,target));
  let x=storyStageUnit(storyStageCross([0,0,1],z));
  if(Math.hypot(...x)<.01)x=[1,0,0];
  const y=storyStageCross(z,x),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
  return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
}
function storyStagePerspective(aspect,fov) {
  const f=1/Math.tan(fov*Math.PI/360),near=.12,far=750;
  return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]);
}
function storyStageMultiply(a,b) {
  const out=new Float32Array(16);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)out[c*4+r]+=a[k*4+r]*b[c*4+k];
  return out;
}

function createStoryStage() {
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  if(!gl)return {ready:false,canvas,render(){return false;},status:'WebGL2 ไม่พร้อม'};
  let lost=false;
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();lost=true;});
  // A restored context needs new GPU objects. Report unavailable so the owner
  // can create a fresh renderer, retaining the exact same screenplay time.
  canvas.addEventListener('webglcontextrestored',()=>{lost=true;});
  const shader=(type,source)=>{
    const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('Story shader: '+gl.getShaderInfoLog(s));
    return s;
  };
  const program=(vs,fs)=>{
    const p=gl.createProgram(),v=shader(gl.VERTEX_SHADER,vs),f=shader(gl.FRAGMENT_SHADER,fs);
    gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);gl.deleteShader(v);gl.deleteShader(f);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('Story renderer: '+gl.getProgramInfoLog(p));
    return p;
  };
  const sceneProgram=program(`#version 300 es
    precision highp float;
    layout(location=0) in vec3 aPosition;
    layout(location=1) in vec3 aNormal;
    layout(location=2) in vec3 aColour;
    uniform mat4 uVP;
    out vec3 vNormal,vColour,vWorld;
    void main(){vWorld=aPosition;vNormal=aNormal;vColour=aColour;gl_Position=uVP*vec4(aPosition,1.);}
  `,`#version 300 es
    precision highp float;
    in vec3 vNormal,vColour,vWorld;
    uniform vec3 uEye,uHaze,uLight;
    out vec4 frag;
    void main(){
      vec3 n=normalize(vNormal); if(!gl_FrontFacing)n=-n;
      float sun=max(0.,dot(n,normalize(vec3(-.55,-.38,.74))));
      float sky=.12+.12*max(n.z,0.);
      vec3 colour=vColour*(vec3(.48,.52,.53)+uLight*(sun*.59)+sky);
      float fog=smoothstep(88.,300.,length(vWorld-uEye));
      colour=mix(colour,uHaze,fog*.82);
      colour=colour/(vec3(.90)+colour*.17);
      frag=vec4(colour,1.);
    }
  `);
  const skyProgram=program(`#version 300 es
    precision highp float;
    const vec2 p[3]=vec2[](vec2(-1.,-1.),vec2(3.,-1.),vec2(-1.,3.));
    out vec2 uv;
    void main(){uv=p[gl_VertexID]*.5+.5;gl_Position=vec4(p[gl_VertexID],1.,1.);}
  `,`#version 300 es
    precision highp float;in vec2 uv;uniform float uWarm;out vec4 frag;
    void main(){
      vec3 horizon=mix(vec3(.76,.82,.75),vec3(.92,.79,.59),uWarm);
      vec3 zenith=mix(vec3(.37,.57,.66),vec3(.51,.65,.68),uWarm);
      vec3 c=mix(horizon,zenith,smoothstep(.05,1.,uv.y));
      float sun=exp(-length((uv-vec2(.77,.73))*vec2(1.5,1.))*8.);
      c+=vec3(.20,.15,.07)*sun;
      frag=vec4(c,1.);
    }
  `);
  const vpLoc=gl.getUniformLocation(sceneProgram,'uVP'),eyeLoc=gl.getUniformLocation(sceneProgram,'uEye');
  const hazeLoc=gl.getUniformLocation(sceneProgram,'uHaze'),lightLoc=gl.getUniformLocation(sceneProgram,'uLight');
  const warmLoc=gl.getUniformLocation(skyProgram,'uWarm');
  const staticMesh=new StoryMesh();buildStorySet(staticMesh);
  const dynamicMesh=new StoryMesh();
  const buffer=()=>{
    const vao=gl.createVertexArray(),vbo=gl.createBuffer();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
    for(let k=0;k<3;k++){gl.enableVertexAttribArray(k);gl.vertexAttribPointer(k,3,gl.FLOAT,false,36,k*12);}
    return {vao,vbo,count:0,capacity:0};
  };
  const staticBuffer=buffer(),dynamicBuffer=buffer(),portraitBuffer=buffer();
  const world=new Float32Array(staticMesh.data);
  staticBuffer.count=world.length/9;
  gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer.vbo);gl.bufferData(gl.ARRAY_BUFFER,world,gl.STATIC_DRAW);
  staticMesh.data.length=0;
  const portraitMesh=new StoryMesh();storyStageFloor(portraitMesh,0,0,100,100,-.02,'#6a7a77');
  portraitBuffer.count=portraitMesh.data.length/9;
  gl.bindBuffer(gl.ARRAY_BUFFER,portraitBuffer.vbo);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(portraitMesh.data),gl.STATIC_DRAW);
  let lastVP=null,dynamicData=new Float32Array(65536),dynamicKey=null,dynamicTime=-1,dynamicCameraKey='';
  const stage={
    canvas,
    get ready(){return !lost;},
    get status(){return lost?'กราฟิก 3D หยุดทำงาน':'ฉากภาพยนตร์ 3D พร้อม';},
    get metrics(){return {staticVertices:staticBuffer.count,dynamicVertices:dynamicBuffer.count,width:canvas.width,height:canvas.height};},
    project(x,y,z=0){
      if(!lastVP)return null;
      const p=lastVP,w=p[3]*x+p[7]*y+p[11]*z+p[15];
      if(w<=.1)return null;
      return {x:(.5+(p[0]*x+p[4]*y+p[8]*z+p[12])/w*.5)*canvas.width,
        y:(.5-(p[1]*x+p[5]*y+p[9]*z+p[13])/w*.5)*canvas.height,depth:w};
    },
    render(frame,width,height,quality='high') {
      if(lost||!frame?.camera)return false;
      const eye=frame.camera.eye,target=frame.camera.target;
      if(!eye?.every(Number.isFinite)||!target?.every(Number.isFinite)||width<1||height<1)return false;
      const cap=quality==='low'||quality===true?1152:1600,scale=Math.min(1,cap/Math.max(width,height));
      const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl.viewport(0,0,w,h);
      gl.clearColor(.58,.70,.69,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const warm=frame.mood==='dawn'||frame.mood==='hope'?.75:.22;
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.depthMask(false);
      gl.bindVertexArray(null);gl.useProgram(skyProgram);gl.uniform1f(warmLoc,warm);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);
      gl.useProgram(sceneProgram);
      const fov=Number.isFinite(frame.camera.fov)?Math.max(24,Math.min(78,frame.camera.fov)):46;
      // Portrait preserves the horizontal composition by increasing vertical FOV.
      const safeFov=w/h<1?Math.min(102,2*Math.atan(Math.tan(fov*Math.PI/360)*1.35/(w/h))*180/Math.PI):fov;
      lastVP=storyStageMultiply(storyStagePerspective(w/h,safeFov),storyStageLookAt(eye,target));
      gl.uniformMatrix4fv(vpLoc,false,lastVP);gl.uniform3fv(eyeLoc,eye);
      gl.uniform3fv(hazeLoc,warm>.5?[.79,.78,.65]:[.69,.77,.71]);
      gl.uniform3fv(lightLoc,warm>.5?[1.07,.90,.65]:[.99,.98,.82]);
      const backdrop=frame.portrait?portraitBuffer:staticBuffer;
      gl.bindVertexArray(backdrop.vao);gl.drawArrays(gl.TRIANGLES,0,backdrop.count);
      // Reuse a frozen frame, but never quantise live action: seeking to an
      // exact time must produce the same pose regardless of the previous shot.
      const actorKey=JSON.stringify(frame.actors||[]);
      const meshKey=[frame.time,frame.sceneIndex,frame.portrait?1:0,frame.gateOpen,w,h,actorKey,
        JSON.stringify(frame.cart),JSON.stringify(frame.supplyCart),JSON.stringify(frame.looseSack),JSON.stringify(frame.effects)].join('|');
      const cameraKey=[...eye,...target,fov].join('|');
      if(meshKey!==dynamicKey||frame.time===dynamicTime&&cameraKey!==dynamicCameraKey) {
        dynamicKey=meshKey;dynamicTime=frame.time;dynamicCameraKey=cameraKey;
        dynamicMesh.clear();
        if(!frame.portrait)drawStorySetMotion(dynamicMesh,frame);
        if(typeof drawStoryActors==='function') {
          const visible=[];
          for(const actor of frame.actors||[]) {
            if(actor.visible===false)continue;
            const z=(actor.z||0)+1, p=lastVP;
            const depth=p[3]*actor.x+p[7]*actor.y+p[11]*z+p[15];
            if(depth<.12)continue;
            const clipX=p[0]*actor.x+p[4]*actor.y+p[8]*z+p[12];
            const clipY=p[1]*actor.x+p[5]*actor.y+p[9]*z+p[13];
            const margin=4.5*Math.abs(p[5]);
            if(Math.abs(clipX)>depth+margin||Math.abs(clipY)>depth+margin)continue;
            const pixels=2.1*(actor.scale||1)*h/(2*Math.tan(safeFov*Math.PI/360)*depth);
            visible.push(pixels<48?{...actor,detail:0}:actor);
          }
          drawStoryActors(dynamicMesh,visible,frame.time||0);
        }
        if(dynamicData.length<dynamicMesh.data.length)dynamicData=new Float32Array(Math.ceil(dynamicMesh.data.length/65536)*65536);
        dynamicData.set(dynamicMesh.data);dynamicBuffer.count=dynamicMesh.data.length/9;
        gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuffer.vbo);
        if(dynamicBuffer.capacity<dynamicData.byteLength){dynamicBuffer.capacity=dynamicData.byteLength;gl.bufferData(gl.ARRAY_BUFFER,dynamicBuffer.capacity,gl.DYNAMIC_DRAW);}
        gl.bufferSubData(gl.ARRAY_BUFFER,0,dynamicData,0,dynamicMesh.data.length);
      }
      gl.bindVertexArray(dynamicBuffer.vao);gl.drawArrays(gl.TRIANGLES,0,dynamicBuffer.count);
      gl.bindVertexArray(null);gl.flush();
      return true;
    },
    dispose(){
      lost=true;
      for(const entry of [staticBuffer,dynamicBuffer,portraitBuffer]){gl.deleteBuffer(entry.vbo);gl.deleteVertexArray(entry.vao);}
      gl.deleteProgram(sceneProgram);gl.deleteProgram(skyProgram);
    }
  };
  return stage;
}

// The same set and rigged actors remain available on devices without WebGL2.
// This painter renderer favours continuity over frame rate and reuses each
// live frame for at most 1/10 second. A paused/seek frame is always exact;
// reusing a different timestamp from the same tenth makes scrubbing depend
// on playback history. Subtitles are drawn at native capture resolution.
let storySoftwareCache=null;
function drawStorySoftware(ctx,frame,width,height) {
  if(!frame?.camera||!ctx)return false;
  if(!storySoftwareCache) {
    const world=new StoryMesh();buildStorySet(world);
    storySoftwareCache={world:world.data,canvas:document.createElement('canvas'),key:null};
  }
  const cache=storySoftwareCache,eye=frame.camera.eye,target=frame.camera.target,time=frame.time||0;
  const live=typeof running==='boolean'&&running&&!frame.portrait;
  const actors=live?(frame.actors||[]).map(a=>[a.id,a.role,a.action].join(':')).join(','):JSON.stringify(frame.actors||[]);
  const props=live?'':JSON.stringify([frame.gateOpen,frame.cart,frame.supplyCart,frame.looseSack,frame.effects]);
  const key=[live?'live':'exact',live?Math.floor(time*10):time,width,height,frame.portrait?'portrait':'city',frame.sceneIndex,frame.camera.fov,
    actors,props].join('|');
  const cameraKey=[...eye,...target].join('|');
  if(cache.key===key&&(time!==cache.time||cache.cameraKey===cameraKey)) {
    ctx.drawImage(cache.canvas,0,0,width,height);return true;
  }
  cache.key=key;cache.time=time;cache.cameraKey=cameraKey;
  const scale=Math.min(1,960/Math.max(width,height)),w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
  if(cache.canvas.width!==w||cache.canvas.height!==h){cache.canvas.width=w;cache.canvas.height=h;}
  const g=cache.canvas.getContext('2d',{alpha:false});
  const sky=g.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#7faaa9');sky.addColorStop(1,'#d6d0b4');
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  const fov=Math.max(24,Math.min(78,frame.camera.fov||46));
  const safeFov=w/h<1?Math.min(102,2*Math.atan(Math.tan(fov*Math.PI/360)*1.35/(w/h))*180/Math.PI):fov;
  const view=storyStageLookAt(eye,target),halfH=Math.tan(safeFov*Math.PI/360),halfW=halfH*w/h;
  const dynamic=new StoryMesh();
  if(frame.portrait)storyStageFloor(dynamic,0,0,100,100,-.02,'#6a7a77');
  else drawStorySetMotion(dynamic,frame);
  if(typeof drawStoryActors==='function') {
    const actors=(frame.actors||[]).filter(a=>a.visible!==false).map(a=>{
      const distance=Math.hypot(a.x-eye[0],a.y-eye[1],(a.z||0)-eye[2]);
      return distance>16?{...a,detail:0}:a;
    });
    drawStoryActors(dynamic,actors,frame.time||0);
  }
  const triangles=[];
  const sun=storyStageUnit([-.55,-.38,.74]);
  const clipPlanes=[p=>p[2]-.12,p=>750-p[2],p=>p[0]+p[2]*halfW,p=>-p[0]+p[2]*halfW,
    p=>p[1]+p[2]*halfH,p=>-p[1]+p[2]*halfH];
  const clipPolygon=polygon=>{
    for(const plane of clipPlanes) {
      const next=[];
      for(let i=0;i<polygon.length;i++) {
        const a=polygon[i],b=polygon[(i+1)%polygon.length],da=plane(a),db=plane(b);
        if(da>=0)next.push(a);
        if((da>=0)!==(db>=0)) {
          const t=da/(da-db);next.push(a.map((v,j)=>v+(b[j]-v)*t));
        }
      }
      polygon=next;
      if(polygon.length<3)return [];
    }
    return polygon;
  };
  const add=data=>{
    for(let n=0;n<data.length;n+=27) {
      const polygon=[];
      for(let k=0;k<3;k++) {
        const i=n+k*9,x=data[i],y=data[i+1],z=data[i+2];
        polygon.push([view[0]*x+view[4]*y+view[8]*z+view[12],
          view[1]*x+view[5]*y+view[9]*z+view[13],-(view[2]*x+view[6]*y+view[10]*z+view[14])]);
      }
      let outside=false,fullyInside=true;
      for(const plane of clipPlanes) {
        const a=plane(polygon[0]),b=plane(polygon[1]),c=plane(polygon[2]);
        if(a<0&&b<0&&c<0){outside=true;break;}
        if(a<0||b<0||c<0)fullyInside=false;
      }
      if(outside)continue;
      const clipped=fullyInside?polygon:clipPolygon(polygon);
      if(clipped.length<3)continue;
      const points=clipped.flatMap(p=>[(p[0]/(p[2]*halfW)*.5+.5)*w,(.5-p[1]/(p[2]*halfH)*.5)*h]);
      if(points.length===6&&Math.abs((points[2]-points[0])*(points[5]-points[1])-(points[3]-points[1])*(points[4]-points[0]))<.28)continue;
      const nx=data[n+3],ny=data[n+4],nz=data[n+5];
      const toward=nx*(eye[0]-data[n])+ny*(eye[1]-data[n+1])+nz*(eye[2]-data[n+2])>=0?1:-1;
      const diffuse=Math.max(0,(nx*sun[0]+ny*sun[1]+nz*sun[2])*toward);
      const light=.60+diffuse*.58+.12*Math.max(0,nz*toward),depth=clipped.reduce((a,b)=>a+b[2],0)/clipped.length;
      const fog=Math.max(0,Math.min(.7,(depth-88)/230));
      const colour=[6,7,8].map((offset,i)=>Math.round(255*Math.min(1,data[n+offset]*light*(1-fog)+[.69,.77,.71][i]*fog)));
      const minZ=Math.min(data[n+2],data[n+11],data[n+20]);
      const maxZ=Math.max(data[n+2],data[n+11],data[n+20]);
      // Broad terrain triangles must be painted before the buildings they
      // support; average-depth sorting alone incorrectly covers near houses.
      const ground=maxZ<=.075&&maxZ-minZ<1.4;
      triangles.push({points,depth,ground,z:(minZ+maxZ)*.5,colour:'rgb('+colour.join(',')+')'});
    }
  };
  if(!frame.portrait)add(cache.world);
  add(dynamic.data);
  triangles.sort((a,b)=>a.ground!==b.ground?(a.ground?-1:1):a.ground?a.z-b.z||b.depth-a.depth:b.depth-a.depth);
  for(const t of triangles) {
    g.beginPath();g.moveTo(t.points[0],t.points[1]);
    for(let i=2;i<t.points.length;i+=2)g.lineTo(t.points[i],t.points[i+1]);
    g.closePath();
    g.fillStyle=t.colour;g.fill();
  }
  ctx.drawImage(cache.canvas,0,0,width,height);
  return true;
}
