'use strict';

// A self-contained film set. Metres: +X east, +Y north, +Z up. Geometry and
// lighting are presentation only; the screenplay is the sole clock authority.
const storyStageColours = new Map();
// The enlarged city must remain readable from its establishing cameras.
const STORY_ATMOSPHERE=Object.freeze({near:180,far:480,amount:.82});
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
  surfaceTri(points,normals,colour) {
    const [r,g,b]=storyStageRGB(colour);
    for(let i=0;i<3;i++){
      const p=points[i],n=normals[i];
      this.data.push(p[0],p[1],p[2],n[0],n[1],n[2],r,g,b);
    }
  }
  surfaceQuad(points,normals,colour) {
    const [r,g,b]=storyStageRGB(colour);
    for(const i of [0,1,2,0,2,3]){
      const p=points[i],n=normals[i];
      this.data.push(p[0],p[1],p[2],n[0],n[1],n[2],r,g,b);
    }
  }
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
    const direction=storyStageSub(b,a),length=Math.hypot(...direction);
    if(length<1e-9)return;
    const axis = storyStageUnit(direction);
    const side = storyStageUnit(storyStageCross(axis, Math.abs(axis[2]) < .9 ? [0,0,1] : [0,1,0]));
    const up = storyStageCross(axis, side);
    const ring = (p, r) => Array.from({length: segments}, (_, i) => {
      const angle = i*Math.PI*2/segments;
      return p.map((v, j) => v + r*(side[j]*Math.cos(angle) + up[j]*Math.sin(angle)));
    });
    const lo = ring(a, radius), hi = ring(b, radiusEnd);
    const normals=Array.from({length:segments},(_,i)=>{
      const angle=i*Math.PI*2/segments;
      return storyStageUnit(axis.map((v,j)=>length*(side[j]*Math.cos(angle)+up[j]*Math.sin(angle))-v*(radiusEnd-radius)));
    });
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      this.tri(a, lo[j], lo[i], colour);
      if(radius>0&&radiusEnd>0)this.surfaceQuad([lo[i],lo[j],hi[j],hi[i]],[normals[i],normals[j],normals[j],normals[i]],colour);
      else this.quad(lo[i], lo[j], hi[j], hi[i], colour);
      this.tri(b, hi[i], hi[j], colour);
    }
  }
  ellipsoid(x, y, z, rx, ry, rz, colour, segments = 8) {
    if(rx<=0||ry<=0||rz<=0)return;
    const latitudes = Math.max(4, Math.ceil(segments*.65));
    const point = (i, j) => {
      const a = i*Math.PI*2/segments, p = j*Math.PI/latitudes;
      return [x+Math.cos(a)*Math.sin(p)*rx, y+Math.sin(a)*Math.sin(p)*ry, z+Math.cos(p)*rz];
    };
    const normal=(i,j)=>{
      const a=i*Math.PI*2/segments,p=j*Math.PI/latitudes;
      return storyStageUnit([Math.cos(a)*Math.sin(p)/rx,Math.sin(a)*Math.sin(p)/ry,Math.cos(p)/rz]);
    };
    for (let j=0; j<latitudes; j++) for (let i=0; i<segments; i++) {
      // Outward winding agrees with the analytic normals, including poles.
      if(j===0)this.surfaceTri([point(i,j),point(i,j+1),point(i+1,j+1)],[normal(i,j),normal(i,j+1),normal(i+1,j+1)],colour);
      else if(j===latitudes-1)this.surfaceTri([point(i,j),point(i+1,j+1),point(i+1,j)],[normal(i,j),normal(i+1,j+1),normal(i+1,j)],colour);
      else this.surfaceQuad([point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j)],[normal(i,j),normal(i,j+1),normal(i+1,j+1),normal(i+1,j)],colour);
    }
  }
}

const storyStageFloorLayers=new WeakMap();
function storyStageFloor(mesh, x, y, width, depth, z, colour) {
  const layers=storyStageFloorLayers.get(mesh);
  if(layers) {
    layers.push({x0:x-width/2,x1:x+width/2,y0:y-depth/2,y1:y+depth/2,z,colour});
    return;
  }
  mesh.quad([x-width/2,y-depth/2,z],[x+width/2,y-depth/2,z],
    [x+width/2,y+depth/2,z],[x-width/2,y+depth/2,z],colour);
}
function storyStageFloorPieces(layers,{coplanarOnly=false}={}) {
  // Roads, paving, grass and interior tiles used to be nearly coplanar sheets.
  // At aerial distances their millimetre gaps fell into the same depth-buffer
  // value. Bake only the exposed part of each sheet, including road junctions
  // at exactly the same elevation. Material colors and elevations stay intact.
  const ordered=layers.map((layer,order)=>({...layer,order})).sort((a,b)=>b.z-a.z||b.order-a.order);
  const above=[],exposed=[],epsilon=1e-7;
  for(const layer of ordered) {
    let pieces=[layer];
    for(const cover of above) {
      if(coplanarOnly&&!cover.opening&&cover.z!==layer.z)continue;
      if(cover.x1<=layer.x0||cover.x0>=layer.x1||cover.y1<=layer.y0||cover.y0>=layer.y1)continue;
      const next=[];
      for(const piece of pieces) {
        const x0=Math.max(piece.x0,cover.x0),x1=Math.min(piece.x1,cover.x1);
        const y0=Math.max(piece.y0,cover.y0),y1=Math.min(piece.y1,cover.y1);
        if(x1-x0<=epsilon||y1-y0<=epsilon){next.push(piece);continue;}
        // Disjoint side strips and the two remaining middle strips conserve
        // the surface without changing its height or its walking footprint.
        if(x0-piece.x0>epsilon)next.push({...piece,x1:x0});
        if(piece.x1-x1>epsilon)next.push({...piece,x0:x1});
        if(y0-piece.y0>epsilon)next.push({...piece,x0,x1,y1:y0});
        if(piece.y1-y1>epsilon)next.push({...piece,x0,x1,y0:y1});
      }
      pieces=next;
      if(!pieces.length)break;
    }
    above.push(layer);
    if(!layer.opening)exposed.push(...pieces);
  }
  return exposed;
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
// Scenery only: a covered stone recess against the west tower. The short
// edge stops behind the current handwheel; the east-facing work area is open.
const STORY_WEST_RECESS=Object.freeze({
  back:{x:-6.96,y:-24.21,z:.015,width:.24,depth:2.45,height:2.66},
  top:{x:-6.11,y:-24.21,z:2.685,width:2.10,depth:2.56,height:.165}
});
function storyStageWestRecess(mesh){
  const {back,top}=STORY_WEST_RECESS;
  const block=(p,c)=>mesh.box(p.x,p.y,p.z,p.width,p.depth,p.height,c);
  block(back,'#848b7b');block(top,'#aaa994');
  mesh.box(top.x,top.y,2.850,2.17,2.61,.084,'#baba9e');
  for(let row=1;row<6;row++){
    const z=row*.43,offset=(row%2)*.34;
    mesh.box(-6.831,back.y,z,.018,2.43,.022,'#a2a392');
    for(const y of [-24.93+offset,-24.23+offset])
      mesh.box(-6.826,y,z-.44,.012,.020,.426,'#929487');
  }
  mesh.quad([-6.84,-25.41,.043],[-5.08,-25.41,.043],[-5.08,-23.01,.043],[-6.84,-23.01,.043],'#a1a38e');
}
const STORY_BRIDGE_WALK=Object.freeze({halfDeck:6.05,halfLane:3.90,south:-43.60,north:-32.40,top:.28});
function storyStageBridgeWalk(mesh){
  // Keep the historical outline, parapet and actor routes. Use a flush change
  // of stone to read the narrow wagon lane and the two occupied foot shoulders.
  const {halfDeck:d,halfLane:w,south:a,north:b,top}=STORY_BRIDGE_WALK;
  const z=top+.004;
  const pad=(lo,hi,begin,end,h,c)=>mesh.quad([lo,begin,h],[hi,begin,h],[hi,end,h],[lo,end,h],c);
  pad(-w,w,a+.02,b-.02,z,'#a8997f');
  pad(-d+.18,-w-.018,a+.025,b-.025,z,'#c7c4ae');
  pad(w+.018,d-.18,a+.025,b-.025,z,'#c7c4ae');
  for(const side of [-1,1]){
    const x=side*w;
    pad(x-.025,x+.025,a+.025,b-.025,z+.002,'#948971');
    for(let i=1;i<5;i++){
      const y=a+(b-a)*i/5;
      const lo=side<0?-d+.24:w+.11,hi=side<0?-w-.11:d-.24;
      pad(lo,hi,y-.017,y+.017,z+.002,'#b0aa91');
    }
  }
}
const STORY_NEAR_TREES=[[-35,31,6],[36.8,15.9,6.1],[-37,8,5.6],[30,34,6],[27,-3,4.4],[-29,-22,4.2]];
const STORY_MARKET_STALLS=[[-25,-3,'#ad6753','pottery'],[-25,4,'#d6b775','cloth'],[-13.5,3.3,'#5c8580','produce'],[-13.8,-6.6,'#8b7393','bread']];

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
// A hollow glazed bowl with a missing piece on the lip, seen from the aisle.
function storyStageBowl(mesh,x,y,z,radius,height,glaze,chipped=false,tilt=0) {
  // Hold the darkest edge in one broken notch, with small irregular shoulders.
  // The centre vertex is shared with the scripted thumb contact in story-props.
  const rim=Array.from({length:16},(_,i)=>[i*Math.PI/8,1]).filter(([a])=>
    !chipped||Math.abs(a-(Math.PI*2+FILM_CHIP_ANGLE))>.251);
  if(chipped)for(const [offset,lip] of [[-.25,1],[-.185,.94],[-.12,.78],[-.073,.83],
    [0,FILM_CHIP_LIP],[.055,.75],[.11,.72],[.158,.91],[.25,1]])
    rim.push([Math.PI*2+FILM_CHIP_ANGLE+offset,lip]);
  rim.sort((a,b)=>a[0]-b[0]);
  const ring=(i,r,h)=>{
    const [a]=rim[i%rim.length],dx=r*radius*Math.cos(a),dz=h*height;
    return [x+dx*Math.cos(tilt)+dz*Math.sin(tilt),y+r*radius*Math.sin(a),z+dz*Math.cos(tilt)-dx*Math.sin(tilt)];
  };
  const inside=chipped?'#72a9a3':'#ca926c';
  for(let i=0;i<rim.length;i++){
    const j=(i+1)%rim.length,a=rim[i][1],b=rim[j][1],broken=a<1||b<1;
    const fallA=broken?.095:0,fallB=broken?.095:0;
    mesh.quad(ring(i,.45,0),ring(j,.45,0),ring(j,1,b-fallB),ring(i,1,a-fallA),glaze);
    if(broken)mesh.quad(ring(i,1,a-fallA),ring(j,1,b-fallB),ring(j,1,b),ring(i,1,a),i%2?'#dfb58d':'#ca936d');
    mesh.quad(ring(i,1,a),ring(j,1,b),ring(j,.91,b),ring(i,.91,a),broken?'#e8c9a8':'#e1cf9f');
    mesh.quad(ring(i,.91,a),ring(j,.91,b),ring(j,.32,.19),ring(i,.32,.19),inside);
    mesh.tri(ring(i,.32,.19),ring(j,.32,.19),ring(0,0,.19),inside);
  }
}

function storyStageMarketGoods(mesh,x,y,trade) {
  if(trade==='pottery') {
    for(const dx of [-1.1,-.52,.06,.68,1.26])
      storyStageBowl(mesh,x+dx,y-.32,.9,.23,.17,'#b36f50');
    for(const dx of [-.95,.12,1.13]){
      mesh.cylinder([x+dx,y+.26,.9],[x+dx,y+.26,1.29],.18,'#b36e4b',8,.28);
      mesh.cylinder([x+dx,y+.26,1.29],[x+dx,y+.26,1.48],.28,'#c5865e',8,.13);
    }
    // A low end shelf places the saved bowl within a child's reach.
    mesh.box(-23.47,-4.46,.69,1.46,.68,.08,'#815735');
    for(const xx of [-24.07,-22.88])for(const yy of [-4.70,-4.22])mesh.box(xx,yy,0,.09,.09,.69,'#79573c');
    // The red strip is Mali's landmark coming up the aisle.
    mesh.box(-23.10,-3.94,1.70,.22,.10,.76,'#bd503e');
  } else if(trade==='cloth') {
    for(const [i,col] of ['#518b8d','#af6556','#d5ad72','#616f8c'].entries()){
      const xx=x-1.25+i*.78;
      mesh.cylinder([xx,y+.43,1.08],[xx,y-.28,1.08],.19,col,8);
      mesh.box(xx,y-.66,.91,.41,.4,.04,col);
      mesh.box(xx,y-.85,.48,.41,.04,.47,col);
      mesh.box(xx,y-.875,.55,.41,.012,.035,'#e5d3a3');
    }
  } else if(trade==='bread') {
    for(const row of [-.44,.35])mesh.box(x,y+row,.9,3.18,.65,.07,'#67503b');
    mesh.box(-12.8,-5.90,.94,.91,.48,.035,'#bf935a');
  } else {
    for(const [i,col] of ['#8eaa5d','#cca556','#b4634c'].entries()){
      const xx=x-1.14+i*1.14;
      mesh.box(xx,y,.9,.98,1.1,.14,'#9d704a');
      for(let k=0;k<6;k++)mesh.ellipsoid(xx-.25+k%3*.25,y-.23+Math.floor(k/3)*.40,1.16,.142,.155,.13,col,6);
    }
  }
}
// Stock is kept behind the stalls on the west edge. These measured marks
// are separate from the cross-aisle and the actors' cooking/market paths.
const STORY_MARKET_EDGE=[
  {x:-27.12,y:-5.84,w:1.02,d:.69,kind:'crate'},
  {x:-27.67,y:-2.08,w:.81,d:.68,kind:'basket'},
  {x:-27.06,y:.72,w:.82,d:.66,kind:'basket'},
  {x:-26.80,y:5.81,w:1.13,d:.63,kind:'textiles'},
  {x:-26.74,y:7.15,w:.98,d:.68,kind:'crate'},
  {x:-24.56,y:-5.13,w:.72,d:.49,kind:'low textile'},
  {x:-24.52,y:1.08,w:.79,d:.63,kind:'crate'}
];
const STORY_APOTHECARY=Object.freeze({x:24,y:20.1,width:9.2,depth:6.1,roofOverhang:.5});
function storyStageApothecary(mesh){
  const {x,y,width,depth}=STORY_APOTHECARY;
  storyStageHouse(mesh,x,y,width,depth,3.5,'#5f7e79','#d9ceb0');
  const south=y-depth*.5;
  mesh.box(x,south-.07,1.9,2.4,.1,.65,'#ece2be');
  mesh.box(x,south-.17,2,.48,.06,.45,'#ad554a');
  mesh.box(x,south-.21,2.17,.9,.06,.12,'#ad554a');
  mesh.quad([x-.82,south-1.75,.031],[x+.82,south-1.75,.031],
    [x+.82,south-.15,.031],[x-.82,south-.15,.031],'#b1ad91');
}
// Small residential yards stay away from the cross streets and camera aisles.
const STORY_HOME_YARDS=Object.freeze([
  {x:-33.78,y:-8.23,halfX:1.77,halfY:1.15,kind:'laundry'},
  {x:35.4,y:19.10,halfX:1.85,halfY:1.27,kind:'herbs'}
]);
function storyStageHomeYards(mesh){
  const box=(x,y,z,w,d,h,c)=>mesh.box(x,y,z,w,d,h,c);
  for(const {x,y,halfX:dx,halfY:dy,kind} of STORY_HOME_YARDS){
    const fence=(k,v,w,d)=>box(k,v,.04,w,d,.17,'#987c57');
    for(const side of [-1,1]){
      const px=x+side*(dx-.13);
      fence(px,y,.13,dy*1.41);
      for(const v of [-.63,.63])box(px,y+v,.025,.12,.12,.48,'#8f7654');
      box(px,y,.35,.095,dy*1.45,.065,'#a68b63');
    }
    // The front opens to the yard; there is no barrier across the lane.
    if(kind==='laundry'){
      const a=x-1.03,b=x+1.08;
      for(const k of [a,b])mesh.cylinder([k,y+.37,.012],[k,y+.37,1.66],.052,'#8c795d',6);
      mesh.cylinder([a,y+.37,1.57],[b,y+.37,1.53],.014,'#b8a582',5);
      for(const [off,c] of [[-.65,'#97856e'],[.10,'#8c9b8d'],[.69,'#b09578']]){
        const u=x+off,z=1.54-.022*off,v=y+.367;
        mesh.quad([u-.22,v,z],[u+.22,v,z],[u+.196,v+.023,z-.51],[u-.19,v-.026,z-.49],c);
      }
      box(x+.61,y-.51,.017,.67,.39,.43,'#a78a61');
    }else{
      for(const off of [-.58,.52]){
        box(x+off,y,.022,.81,1.32,.18,'#82654f');
        for(let j=0;j<3;j++)for(const side of [-1,1])
          mesh.ellipsoid(x+off+side*.19,y-.39+j*.38,.31,.127,.139,.158,j%2?'#738a56':'#627b51',6);
      }
      storyStageBarrel(mesh,x+1.23,y+.4,.005,.53);
    }
  }
}
function storyStageMarketEdge(mesh){
  for(const [i,p] of STORY_MARKET_EDGE.entries()){
    const {x,y,w,d,kind}=p;
    if(kind==='basket'){
      mesh.cylinder([x,y,.04],[x,y,.31],w*.35,'#987b50',8,w*.47);
      mesh.cylinder([x,y,.30],[x,y,.352],w*.49,'#b89b69',8);
      for(let j=0;j<4;j++){
        const a=j*Math.PI/2,dx=Math.cos(a)*w*.22,dy=Math.sin(a)*d*.25;
        const xx=x+dx,yy=y+dy,ring=[[xx-.106,yy,.341],[xx,yy-.108,.341],[xx+.106,yy,.341],[xx,yy+.108,.341]];
        const colour=(j+i)%3?'#8c9b63':'#b09561';
        for(let k=0;k<4;k++)mesh.tri([xx,yy,.410],ring[k],ring[(k+1)%4],colour);
      }
    }else{
      mesh.box(x,y,.025,w,d,.40,'#926f46');
      for(const side of [-1,1])mesh.box(x+side*w*.44,y,.042,.061,d+.034,.38,'#755a3d');
      mesh.box(x,y,.39,w+.04,d+.03,.05,'#ac895a');
      for(const row of [-1,1])mesh.box(x,y+row*d*.47,.094,w,.035,.05,'#ac895a');
      if(kind==='textiles'||kind==='low textile'){
        for(const [j,colour] of ['#657e80','#aa745f','#ba985f'].entries()){
          const z=.442+j*.056;
          mesh.box(x+(j-1)*.034,y-.021,z,w*.79,d*.76,.045,colour);
          mesh.box(x+(j-1)*.034,y-d*.407,z+.007,w*.79,.012,.022,'#c5ac83');
        }
      }else if(i===0)storyStageSack(mesh,x+.035,y,.433,.58,'#bea882');
    }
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

// Measured layout shared by architecture, blocking checks and the camera director.
// Room openings are physical gaps in the mesh; the renderer never hides a wall.
const STORY_CITY_BOUNDS=Object.freeze({west:-76,east:76,south:-28,north:96});
const STORY_ROOM_LAYOUTS=Object.freeze([
  {id:'palace',bounds:[-10.6,10.6,18,34.5],floor:.04,ceiling:9.2,walls:[
    {along:'x',at:18,from:-10.6,to:10.6,thickness:.7,height:9.2,openings:[{from:-5.5,to:5.5,sill:0,top:7.2}]},
    {along:'x',at:34.5,from:-10.6,to:10.6,thickness:.7,height:9.2,openings:[]},
    ...[-10.6,10.6].map(at=>({along:'y',at,from:18,to:34.5,thickness:.7,height:9.2,
      openings:[{from:21.6,to:24,sill:3.7,top:7},{from:27.3,to:29.7,sill:3.7,top:7}]}))
  ]},
  {id:'hospital',bounds:[14.6,29.5,3,10.4],floor:.04,ceiling:4.7,walls:[
    ...[3,10.4].map(at=>({along:'x',at,from:14.6,to:29.5,thickness:.42,height:4.7,
      openings:[{from:16,to:22.5,sill:0,top:3.45},{from:24.3,to:27.8,sill:1.65,top:3.4}]})),
    ...[14.6,29.5].map(at=>({along:'y',at,from:3,to:10.4,thickness:.42,height:4.7,
      openings:[{from:6.5,to:8.8,sill:1.65,top:3.4}]}))
  ]}
]);
function storyStageWallParts(wall) {
  const parts=[],box=(from,to,z,height)=>{
    if(to-from<.001||height<.001)return;
    parts.push({x:wall.along==='x'?(from+to)/2:wall.at,
      y:wall.along==='x'?wall.at:(from+to)/2,z,
      width:wall.along==='x'?to-from:wall.thickness,
      depth:wall.along==='x'?wall.thickness:to-from,height});
  };
  let cursor=wall.from;
  for(const opening of wall.openings) {
    box(cursor,opening.from,0,wall.height);
    box(opening.from,opening.to,0,opening.sill);
    box(opening.from,opening.to,opening.top,wall.height-opening.top);
    cursor=opening.to;
  }
  box(cursor,wall.to,0,wall.height);
  return parts;
}
function storyStageRoomWalls(mesh,room,colour,trim) {
  for(const wall of room.walls) {
    for(const part of storyStageWallParts(wall))mesh.box(part.x,part.y,part.z,part.width,part.depth,part.height,colour);
    const beam=(a,b,z,width,height,col=trim)=>wall.along==='x'?
      mesh.box((a+b)/2,wall.at,z,b-a,width,height,col):mesh.box(wall.at,(a+b)/2,z,width,b-a,height,col);
    beam(wall.from,wall.to,wall.height-.3,wall.thickness+.16,.3);
    for(const opening of wall.openings) {
      for(const side of [opening.from,opening.to])beam(side-.09,side+.09,opening.sill,wall.thickness+.13,opening.top-opening.sill);
      beam(opening.from-.16,opening.to+.16,opening.top,wall.thickness+.23,.16);
      if(opening.sill>0) {
        beam(opening.from-.18,opening.to+.18,opening.sill-.15,wall.thickness+.38,.18);
        const middle=(opening.from+opening.to)/2;
        beam(middle-.055,middle+.055,opening.sill,.12,opening.top-opening.sill,'#8e9b85');
        beam(opening.from,opening.to,opening.sill+(opening.top-opening.sill)*.58,.12,.08,'#8e9b85');
      }
    }
  }
}
function storyStageBench(mesh,x,y,rotation=0) {
  mesh.box(x,y,.51,2.1,.64,.14,'#926c46',rotation);
  const c=Math.cos(rotation),s=Math.sin(rotation);
  for(const dx of [-.78,.78])for(const dy of [-.21,.21])
    mesh.box(x+dx*c-dy*s,y+dx*s+dy*c,0,.12,.12,.51,'#5e5946',rotation);
}
function storyStageLamp(mesh,x,y,z=0) {
  mesh.box(x,y,z,.5,.5,.18,'#8f9984');
  mesh.cylinder([x,y,z+.15],[x,y,z+3.2],.07,'#595d4c',5);
  mesh.box(x,y,z+3.02,.4,.4,.52,'#c9aa66');
  mesh.box(x,y,z+3.56,.58,.58,.1,'#4e5c53');
  for(const dx of [-.19,.19])for(const dy of [-.19,.19])mesh.box(x+dx,y+dy,z+3.02,.035,.035,.55,'#5b6250');
}
function storyStagePalace(mesh) {
  const room=STORY_ROOM_LAYOUTS[0];
  // Enter through a deep stone portal into the roofed great hall. The back
  // wall, tall side windows and coffered ceiling stay present in every shot.
  storyStageFloor(mesh,0,26.3,21.2,16.6,.035,'#b9b39e');
  for(let x=-9.6;x<10;x+=1.6)for(let y=19;y<34;y+=1.6)
    storyStageFloor(mesh,x,y,1.5,1.5,.04,(Math.round(x*10+y*10)%4)?'#c8c3ab':'#aaa992');
  storyStageRoomWalls(mesh,room,'#c8c5ae','#ded2ae');
  mesh.box(0,26.25,9.2,22.6,18,.28,'#a69b7b');
  storyStageRoof(mesh,0,26.25,9.48,23.2,18.6,5.0,'#547d7d','#3d646c');
  for(const x of [-8.1,8.1])for(const y of [20.5,26.1,31.8]) {
    mesh.box(x,y,0,1.02,1.02,.24,'#a9ac94');
    mesh.cylinder([x,y,.2],[x,y,8.7],.3,'#e0d5b7',10,.25);
    mesh.box(x,y,8.5,.98,.98,.4,'#c9ba91');
  }
  for(const y of [20.5,26.1,31.8]) {
    mesh.box(0,y,8.83,20.5,.28,.27,'#857255');
    for(const x of [-7,-3.5,0,3.5,7])mesh.box(x,26.1,8.9,.19,15.6,.18,'#a58b61');
  }
  for(const x of [-6.2,6.2]) {
    mesh.box(x,18,0,1.1,1.5,7.5,'#d3c6a1');
    mesh.box(x,18,7.4,1.6,1.8,.45,'#e0cda3');
    // Open oak door leaves stand against the vestibule walls.
    mesh.box(x<0?-7:7,18.44,.08,2.7,.18,5.95,'#6d5140');
    for(const z of [.65,3.1,5.45])mesh.box(x<0?-7:7,18.56,z,2.8,.08,.1,'#b99960');
  }
  for(const y of [23.5,29.2]) {
    mesh.cylinder([0,y,8.9],[0,y,7.1],.045,'#8a784f',5);
    mesh.cylinder([0,y,7.02],[0,y,7.18],.9,'#b5a16b',10);
    for(let k=0;k<6;k++) {
      const a=k*Math.PI/3,x=Math.cos(a)*.8,yy=y+Math.sin(a)*.8;
      mesh.cylinder([x,yy,7.14],[x,yy,7.48],.065,'#ede3c3',5);
      mesh.ellipsoid(x,yy,7.55,.075,.075,.13,'#ebc377',5);
    }
  }
  // A recessed throne dais, layered stone reredos and heraldic medallion.
  mesh.box(0,32.75,0,8.8,2.8,.18,'#ada78c');
  mesh.box(0,34.05,.18,7.2,.23,7.2,'#7f9990');
  for(const x of [-3.7,3.7])mesh.box(x,33.88,.18,.24,.25,7.35,'#d8c694');
  mesh.box(0,33.88,7.3,7.65,.25,.25,'#d8c694');
  mesh.cylinder([0,33.83,5.55],[0,33.69,5.55],1.03,'#c1a46b',12);
  mesh.cylinder([0,33.67,5.55],[0,33.62,5.55],.82,'#3d6d76',12);
  for(const dx of [-.36,0,.36])mesh.box(dx,33.57,5.25,.16,.05,.72+(dx===0?.19:0),'#e1c77f');
  mesh.box(0,33.57,5.15,.97,.05,.2,'#e1c77f');
  mesh.box(0,30.7,0,8,3,.22,'#b8ab8d');
  for(const x of [-1.75,1.75]) {
    mesh.box(x,31,.22,1.28,1.2,.55,'#795c40');
    mesh.box(x,31,.79,1.15,1.05,.16,'#47737b');
    mesh.box(x,31.57,.81,1.4,.24,1.9,'#b7975b');
    mesh.box(x,31.4,.99,1.1,.08,1.5,'#386a78');
    mesh.ellipsoid(x,31.58,2.8,.4,.16,.25,'#dfc47d',7);
    for(const side of [-1,1])mesh.box(x+side*.7,30.95,.68,.12,1.25,.6,'#c4a365');
  }
  storyStageFloor(mesh,0,24.1,3,12.1,.049,'#3e6c77');
  for(const x of [-1.43,1.43])storyStageFloor(mesh,x,24.1,.075,12.1,.051,'#d1bd84');
  for(const side of [-1,1]) {
    const x=side*21;
    // Residential wings and galleries are substantial buildings behind the hall.
    mesh.box(x,44,0,13,17,9.6,'#c0bea7');
    mesh.box(x,44,0,13.5,17.5,.5,'#8e9989');
    storyStageRoof(mesh,x,44,9.6,14,18,4.5,'#527b7d','#3d626b');
    for(const yy of [37.5,42,46.5,51])for(const z of [2,6.3]) {
      mesh.box(side*27.53,yy,z,.09,1.5,2.15,'#4b6e72');
      mesh.box(side*27.6,yy,z+.95,.08,1.65,.1,'#d6c7a0');
      mesh.box(side*27.62,yy,z-.12,.3,1.85,.16,'#c8b78e');
    }
    for(const xx of [x-3,x+3])for(const z of [2,6.3]) {
      mesh.box(xx,35.47,z,1.7,.09,2.15,'#4d6d72');
      mesh.box(xx,35.35,z-.14,1.95,.3,.17,'#d9c7a0');
    }
    mesh.box(x,35.47,.1,2.2,.09,3.6,'#6b5743');
    storyStageTower(mesh,side*20,49,4.7,22,true);
    for(const yy of [59,76])storyStageTree(mesh,side*23,yy,5.8,1);
    for(const yy of [62,73])storyStageBench(mesh,side*14.5,yy,side*Math.PI/2);
  }
  // The central keep rises above both wings, with a second roofline and spire.
  mesh.box(0,46,0,29,21,18.3,'#c3c3ac');
  mesh.box(0,46,0,30,22,.55,'#949e8e');
  mesh.box(0,46,9.3,29.5,21.5,.32,'#ddd2b4');
  mesh.box(0,46,17.9,30,22,.55,'#d5cfb2');
  for(const x of [-11,-5.5,0,5.5,11])for(const z of [11,15]) {
    mesh.box(x,35.45,z,1.8,.12,2.25,'#496d75');
    mesh.box(x,35.35,z+1.05,1.9,.08,.1,'#d9cca6');
    mesh.box(x,35.3,z-.12,2,.35,.18,'#ddd0a9');
  }
  storyStageRoof(mesh,0,46,18.45,31,23,7.3,'#4c777b','#385f6a');
  mesh.box(0,47,23,5,5,5.9,'#c0c4ab');
  storyStageRoof(mesh,0,47,28.9,6.1,6.1,4.4,'#476f78','#365b66');
  mesh.cylinder([0,47,33.3],[0,47,36],.085,'#c3a76c',6);
  mesh.ellipsoid(0,47,36.1,.22,.22,.34,'#dec27a',7);
  // Formal gardens continue behind the palace rather than ending at a backdrop.
  storyStageFloor(mesh,0,67.5,37,19,.025,'#b6af95');
  for(const x of [-9,9])for(const y of [62,73]) {
    storyStageFloor(mesh,x,y,9.3,5.7,.04,'#4d6c4c');
    for(const dy of [-2.7,2.7])mesh.box(x,y+dy,0,9.4,.45,.63,'#56754c');
    for(const dx of [-4.5,4.5])mesh.box(x+dx,y,0,.45,5.7,.63,'#5e7c50');
    for(let k=0;k<6;k++)mesh.ellipsoid(x-3.4+k*1.35,y,.55,.28,.32,.21,k%2?'#aa7f5d':'#c29b72',5);
  }
  mesh.cylinder([0,66,.03],[0,66,.55],2.6,'#aab19b',16);
  mesh.cylinder([0,66,.56],[0,66,.6],2.35,'#699390',16);
  mesh.cylinder([0,66,.6],[0,66,2.3],.37,'#c5c2a5',10);
  mesh.ellipsoid(0,66,2.25,1.12,1.12,.2,'#d4cbae',12);
}
function storyStageHospital(mesh) {
  const room=STORY_ROOM_LAYOUTS[1];
  storyStageFloor(mesh,22.05,6.7,15,7.5,.035,'#c9c3a9');
  for(let x=15.2;x<29.5;x+=1.1)for(let y=3.5;y<10.5;y+=1.1)
    storyStageFloor(mesh,x,y,1.02,1.02,.04,(Math.round(x*10+y*10)%3)?'#cdcbb6':'#b4bdab');
  storyStageRoomWalls(mesh,room,'#ddd6bd','#8fa18e');
  mesh.box(22.05,6.7,4.7,15.9,8.5,.18,'#b6b79f');
  storyStageRoof(mesh,22.05,6.7,4.88,16.5,9.1,2.1,'#668b84','#50766f');
  for(const x of [15.3,23.3,28.8])mesh.box(x,6.7,4.45,.15,7.2,.22,'#8c9378');
  for(const y of [3,10.4]) {
    mesh.box(19.25,y,3.55,5.3,.55,.65,'#eee5ca');
    mesh.box(19.25,y+(y<5?-.29:.29),3.65,.17,.06,.4,'#ad6252');
    mesh.box(19.25,y+(y<5?-.33:.33),3.8,.55,.06,.1,'#ad6252');
    // Folded doors are visible beside both the street and ambulance entrances.
    mesh.box(15.2,y+(y<5?.28:-.28),.05,1.1,.16,3.24,'#6a8076');
    mesh.box(23.2,y+(y<5?.28:-.28),.05,1.1,.16,3.24,'#6a8076');
  }
  for(const [x,y] of [[15.65,7.3],FILM_WARD_NEAR.bed,[27.3,7.3]]) {
    mesh.box(x,y,.34,1.2,2.25,.19,'#795a42');
    mesh.box(x,y,.53,1.13,2.18,.16,'#ded6b4');
    mesh.box(x,y+.7,.7,.9,.5,.18,'#eee4c5');
    mesh.box(x,y-.25,.7,1.1,1.18,.055,'#a7b9a1');
    for(const dx of [-.45,.45])for(const dy of [-.9,.9])mesh.box(x+dx,y+dy,0,.1,.1,.4,'#71543c');
    for(const yy of [y-1.16,y+1.16]) {
      mesh.box(x,yy,.52,1.25,.09,.47,'#8d7351');
      for(const dx of [-.55,.55])mesh.box(x+dx,yy,.1,.1,.1,.95,'#7a6347');
    }
  }
  // Linen, wash basin and treatment cabinet make this a working ward.
  mesh.box(28.8,4.5,0,.8,1.4,1.25,'#897a58');
  for(const z of [.42,.83,1.2])mesh.box(28.35,4.5,z,.06,1.25,.07,'#d6caa6');
  for(let k=0;k<4;k++)mesh.box(28.3,4.12+k*.24,.9,.12,.16,.23,k%2?'#829f8e':'#c7b799');
  mesh.box(15.28,9.5,0,.78,1.0,1.1,'#9b8966');
  mesh.cylinder([15.25,9.5,1.12],[15.25,9.5,1.28],.36,'#cbd0b5',10,.46);
  mesh.cylinder([15.25,9.5,1.29],[15.25,9.5,1.3],.39,'#7caba4',10);
  storyStageBench(mesh,26,4);
  for(let k=0;k<3;k++)mesh.box(25.5+k*.4,4,.67,.33,.5,.09,'#e1ddc7');
  for(const y of [5,8.7]) {
    mesh.cylinder([21.4,y,4.64],[21.4,y,4.05],.035,'#8b8a6c',5);
    mesh.ellipsoid(21.4,y,3.92,.24,.24,.23,'#e0c482',7);
  }
}
function storyStageOuterDistricts(mesh) {
  // Four neighbourhoods have different roof heights, frontage and yards.
  // The x ±43 avenues, y36 side streets and y68 cross street stay unobstructed.
  const roofs=['#a87451','#875d4a','#8c7154','#687e71','#a16d57','#7d6655'];
  let serial=0;
  for(const side of [-1,1])for(const x of [53,65])for(const y of [-18,-1,23,55,81]) {
    const i=serial++,height=3.5+(i%4)*.7,width=6.9+(i%3)*.55,depth=6+(i%2)*1.1;
    storyStageHouse(mesh,x*side,y,width,depth,height,roofs[i%roofs.length],i%3?'#c5bea2':'#d2c3a0');
    if(i%3===0)storyStageBarrel(mesh,x*side+width*.5+.7,y-depth*.35,0,.8);
    if(height>5)for(const dx of [-width*.28,width*.28])mesh.box(x*side+dx,y-depth*.5-.12,3.8,1.02,.1,1.1,'#53645e');
  }
  for(const side of [-1,1])for(const [x,y] of [[33,46],[33,58],[30,81],[18,81],[6,81]]) {
    const i=serial++;
    storyStageHouse(mesh,x*side,y,7.1+(i%2),6.7,4.1+(i%3)*.65,roofs[i%6],i%2?'#d2c6a7':'#bbbba0');
  }
  // A two-storey guildhall and workshop court break up the residential roofline.
  for(const side of [-1,1]) {
    const x=side*59;
    storyStageHouse(mesh,x,43,15,10,side>0?8.7:6.1,side>0?'#6a8175':'#97734f','#c5c2a5');
    for(const dx of [-5,0,5])mesh.box(x+dx,37.92,5.4,1.5,.12,1.7,'#4d6561');
    storyStageFloor(mesh,x,33,17,4.7,.035,'#b2ae95');
    for(const dx of [-5,5])storyStageBench(mesh,x+dx,32);
    for(const yy of [-20,16,34,64,86])storyStageLamp(mesh,side*47,yy);
    for(const yy of [2,25,52,82])storyStageTree(mesh,side*37,yy,4.4+(yy%3)*.3,1);
    // Vegetable plots, low fencing and washing lines occupy the back yards.
    for(const xx of [53,65]) {
      storyStageFloor(mesh,side*xx,72,7.7,5.5,.035,'#807554');
      for(let row=0;row<5;row++) {
        mesh.box(side*xx,70+row,.04,7,.18,.12,'#61794b');
        for(const dx of [-3,-1,1,3])mesh.ellipsoid(side*xx+dx,70+row,.27,.3,.22,.25,'#6e8953',5);
      }
      for(const dx of [-4,4])for(const dy of [-3,3])mesh.box(side*xx+dx,72+dy,0,.1,.1,.9,'#847355');
      for(const dy of [-3,3])mesh.box(side*xx,72+dy,.55,8,.07,.09,'#aa9168');
    }
  }
  // Bell tower in the civic quarter, with an actual open bell chamber.
  mesh.box(68,43,0,4.5,4.5,11.7,'#b3b59b');
  mesh.box(68,43,11.65,5.4,5.4,.35,'#d0c7a5');
  for(const dx of [-1.8,1.8])for(const dy of [-1.8,1.8])mesh.box(68+dx,43+dy,12,.55,.55,3.7,'#b5b79b');
  mesh.cylinder([68,43,15.1],[68,43,13.25],.3,'#a18c57',8,.8);
  storyStageRoof(mesh,68,43,15.7,6,6,3,'#607c73','#4c6b65');
}

// Cut through both the road and its underlying grass. The rut stays on the
// road after the wheel rolls out, including on a direct seek to the rescue.
function drawStoryWheelRut(mesh,floors) {
  const x=FILM_CART_STOP[0]-1.20,y=FILM_CART_STOP[1]+1.15;
  const road=.025,halfWidth=.78;
  // One road opening in both renderers, filled by a continuous surface
  // below the cart. The curved mud boundary is geometry, not stacked slabs.
  const left=-2.04,right=4.04,lo=-4.96,hi=5.02;
  floors.push({x0:x+left,x1:x+right,y0:y+lo,y1:y+hi,z:road,opening:true});
  const marks=[lo,-4.45,-3.72,-2.9,-2.21,-1.68,-1.1,-.6,0,.64,1.30,2,2.59,3.37,4.12,4.6,hi];
  const bounds=a=>{
    const width=2.80*Math.pow(Math.max(0,1-((a+.05)/5.07)**2),.62);
    const drift=.92+.18*Math.sin(a*1.69);
    return [Math.max(left,drift-width*.92),Math.min(right,drift+width)];
  };
  for(let i=1;i<marks.length;i++){
    const from=marks[i-1],to=marks[i],mid=(from+to)/2;
    const [al,ar]=bounds(from),[bl,br]=bounds(to);
    const patch=(ax,bx,cx,dx,colour)=>mesh.quad([x+ax,y+from,.025],[x+bx,y+from,.025],
      [x+cx,y+to,.025],[x+dx,y+to,.025],colour);
    patch(left,al,bl,left,'#b6a88b');patch(ar,right,right,br,'#b6a88b');
    const brown=i%4===0?'#82705c':i%4===1?'#84725d':'#80705b';
    if(mid>-1.68&&mid<2){
      patch(al,-halfWidth,-halfWidth,bl,brown);patch(halfWidth,ar,br,halfWidth,brown);
    }else patch(al,ar,br,bl,brown);
  }
  // The silt bank stays warm; still water picks up cool daylight. Keeping
  // the edge dark separates the puddle without bright blue floodwater.
  // No extra geometry or height changes in either renderer.
  for(const [dx,dy,rx,ry] of [[2.50,-2.3,.73,1.36],[2.34,.26,.75,1.67],
    [-1.30,.07,.42,1.25],[1.06,2.91,.72,.56],[-.27,-3.4,.48,.60]]){
    const ring=(a,r,z)=>[x+dx+Math.cos(a)*rx*r*(1+.05*Math.sin(3*a)),
      y+dy+Math.sin(a)*ry*r*(1+.06*Math.cos(2*a)),z];
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
      mesh.quad(ring(a,1.12,.037),ring(b,1.12,.037),ring(b,1,.042),ring(a,1,.042),'#746148');
      mesh.tri([x+dx,y+dy,.042],ring(a,1,.042),ring(b,1,.042),i%5?'#667873':'#75847d');
    }
  }
  const rows=[[-1.68,0,0],[-1.29,.40,.11],[-.62,.56,.19],[.10,.60,.18],
    [.88,.52,.14],[1.56,.32,.08],[2.0,0,0]];
  let previous,previousWater;
  for(const [along,width,bank] of rows){
    const point=(side,height)=>[x+side,y+along,height],bend=.055*Math.sin(along*3)*width;
    const bottom=bank?-.285:road;
    const row=[point(-halfWidth,road),point(bend-width*1.23,road),point(bend-width,road+bank),
      point(bend-width*.54,bottom),point(bend+width*.49,bottom),point(bend+width*.92,road+bank*.73),
      point(bend+width*1.21,road),point(halfWidth,road)];
    if(previous){
      const colours=['#b0a183','#8e7653','#5c4733','#463a2c','#5f4d37','#8a7354','#b0a183'];
      for(let i=0;i<colours.length;i++)mesh.quad(previous[i],previous[i+1],row[i+1],row[i],colours[i]);
    }
    // Opaque silt water sits near the axle, while the bed remains 32 cm below the road.
    const waterZ=bank?.044:road,w=width*.64;
    const surface=[point(bend-w,waterZ),point(bend+w,waterZ)];
    // Cool silt-water albedo compensates for the warm direct light in both renderers.
    // Keep the water distinct from the banks without changing its depth or footprint.
    if(previousWater)mesh.quad(previousWater[0],previousWater[1],surface[1],surface[0],'#627a7e');
    previousWater=surface;
    previous=row;
  }
  for(const [dx,dy,r] of [[-.57,-.58,.12],[.49,-.29,.09],[-.61,.26,.085],[.53,.80,.11],[-.44,1.22,.07]]){
    mesh.ellipsoid(x+dx,y+dy,.06,r,r*1.45,r*.62,'#917855',7);
  }
}
// Built into the static mesh: no new animated geometry, actor or per-frame load.
function storyStageDyerYard(mesh) {
  const {x,y,pierX,boatX,boatY}=FILM_DYER_YARD,wood='#735043',deck='#8e7157',beam='#58463a';
  // Gravel track from the main road to the shed and down to the jetty.
  storyStageFloor(mesh,14.2,-46.5,17.6,1.8,.026,'#a59776');
  storyStageFloor(mesh,22.7,-45.55,2.2,2.2,.027,'#a59776');
  storyStageFloor(mesh,x,y,8.35,5.25,.02,'#807656');
  mesh.box(x,y,0,7.8,4.6,.28,'#8f8b71');
  mesh.box(x,y-2.18,.28,7.8,.22,2.55,'#ae9676');
  for(const dx of [-3.77,3.77]) {
    mesh.box(x+dx,y-.72,.28,.2,3.12,2.53,'#bda382');
    mesh.box(x+dx,y+2.16,.28,.25,.24,2.58,beam);
  }
  mesh.box(x,y+2.18,2.59,7.95,.22,.24,beam);
  mesh.box(x-.15,y+2.18,.28,.18,.18,2.34,beam);
  storyStageRoof(mesh,x,y,2.85,8.7,5.4,1.2,'#667069','#53615e');
  for(const [dx,dy,liquid] of [[-2.8,1.45,'#476a83'],[-1.45,1.49,'#684f80'],[1.9,1.63,'#8f6a4c']])
    storyStageBowl(mesh,x+dx,y+dy,.30,.47,.63,liquid);
  // Racks face the camera and make the dye works read without a sign or actor.
  const rackY=y+2.83;
  for(const dx of [-2.9,2.7])mesh.box(x+dx,rackY,.12,.13,.13,2.34,beam);
  mesh.cylinder([x-2.95,rackY,2.23],[x+2.75,rackY,2.23],.035,wood,5);
  for(const [dx,width,drop,colour] of [[-2.6,1.13,1.12,'#516e9b'],[-1.24,1.04,1.47,'#7477a3'],[.04,1.14,1.04,'#886383'],[1.44,.89,1.34,'#a38665']]){
    for(let k=0;k<5;k++){
      const a=k/5,b=(k+1)/5;
      const edge=(u,z)=>[x+dx+u*width,rackY+.054*Math.sin(u*Math.PI*5)+(z<2?.09:0),z];
      mesh.quad(edge(a,2.22),edge(b,2.22),edge(b,2.22-drop),edge(a,2.22-drop),colour);
    }
  }
  // Landing rests on posts, over the southern bank slope and the water.
  mesh.box(pierX,-42.02,.08,1.64,4.74,.13,wood);
  for(let i=0;i<16;i++)mesh.box(pierX,-39.83-i*.29,.209,1.68,.275,.055,i%3?deck:'#9c7a5c');
  for(const sx of [-.69,.69])for(const sy of [-40.1,-42.25,-43.66])
    mesh.box(pierX+sx,sy,-1.02,.16,.19,1.59,beam);
  mesh.box(pierX,-44.46,.035,1.67,.25,.08,deck);
  // Moored empty workboat; flared sides and two benches, not a floating box.
  const outline=[[-2.03,0],[-1.3,-.57],[1.14,-.62],[2.03,0],[1.12,.60],[-1.3,.58]];
  const ring=(q,z)=>outline.map(([xx,yy])=>[boatX+xx*q,boatY+yy*q,z]);
  const top=ring(1,-.21),bottom=ring(.72,-.67),inner=ring(.86,-.31);
  for(let i=0;i<top.length;i++){
    const j=(i+1)%top.length;
    mesh.quad(bottom[i],bottom[j],top[j],top[i],i%2?'#725047':'#875d4e');
    mesh.quad(top[i],top[j],inner[j],inner[i],'#ac8467');
    mesh.tri([boatX,boatY,-.49],inner[i],inner[j],'#785a49');
  }
  for(const dx of [-.64,.68])mesh.box(boatX+dx,boatY,-.37,.33,.87,.09,'#a4866d');
  mesh.cylinder([boatX-2.03,boatY,-.20],[pierX+.69,-40.1,.42],.024,'#bda78a',4);
}
// Worn flat stones connect the existing granary approach to the kitchen side
// of the cross-street. Geometry stays below all hand and performing marks.
const STOCK_LINK_MAIN=[[-22.55,19.83],[-20.31,18.80],[-17.37,17.42],[-15.10,16.77],[-15.04,14.90]];
function storyStageStockLink(mesh){
  for(let i=0;i<STOCK_LINK_MAIN.length-1;i++){
    const a=STOCK_LINK_MAIN[i],b=STOCK_LINK_MAIN[i+1],dx=b[0]-a[0],dy=b[1]-a[1];
    const d=Math.hypot(dx,dy),nx=-dy/d,ny=dx/d,count=Math.ceil(d/.46);
    for(let j=0;j<count;j++){
      const u=j/count+.012,v=(j+1)/count-.012;
      for(const side of [-1,1]){
        const p=(t,w)=>[a[0]+dx*t+nx*w,a[1]+dy*t+ny*w,.029+i*.001];
        const o=side*.022,r=side*(.63+(j%3)*.035);
        mesh.quad(p(u,o),p(u,r),p(v,r),p(v,o),
          ['#a79c83','#b4a68d','#ac9d85'][(i+j+(side>0?1:0))%3]);
      }
    }
  }
}
const STORY_CAMP_CANVAS = [
  {x:-10.50,y:-78.95,w:4.9,d:4.4,top:2.85,cloth:'#a57864',shade:'#855e50'},
  {x:-17.40,y:-77.80,w:5.8,d:4.6,top:3.05,cloth:'#a38968',shade:'#7c6c59'},
];
function storyStageCampCanvas(mesh){
  // Canvas and ordinary camp stores are static scenic dressing on the grass.
  // The ration scene's table, route, hand marks and timings remain untouched.
  for(const [i,{x,y,w,d,top,cloth,shade}] of STORY_CAMP_CANVAS.entries()){
    const a=x-w/2,b=x+w/2,c=y-d/2,e=y+d/2,h=1.68;
    mesh.quad([a,c,h],[b,c,h],[b,y,top],[a,y,top],cloth);
    mesh.quad([a,y,top],[b,y,top],[b,e,h],[a,e,h],shade);
    mesh.quad([a,e,.07],[b,e,.07],[b,e,h],[a,e,h],shade);
    mesh.tri([a,e,h],[a,y,top],[a,c,h],cloth);
    mesh.quad([a,c,.07],[a,e,.07],[a,e,h],[a,c,h],cloth);
    // A ridge seam and a rolled canvas edge keep the small tents readable
    // as fabric, not as new solid walls in the landscape.
    mesh.cylinder([a,y,top+.012],[b,y,top+.012],.026,'#ccb59a',5);
    mesh.cylinder([b,c,h-.06],[b,e,h-.06],.065,shade,7);
    for(const xx of [a+.74,b-.74])
      mesh.cylinder([xx,c,h+.012],[xx,y,top+.015],.016,'#bea288',5);
    for(const xx of [a,b])for(const yy of [c,e])
      mesh.cylinder([xx,yy,.018],[xx,yy,h+.04],.075,'#6f5543',6);
    mesh.box(x-.70,y+.72,.035,.87,.64,.49,'#8f6d50');
    mesh.ellipsoid(x+.58,y+.64,.25,.47,.34,.22,'#ad9474',7);
    mesh.ellipsoid(x+.91,y+.50,.17,.30,.30,.16,'#b8a080',7);
    if(i===0)mesh.quad([b,c,1.17],[b,c+.53,1.17],[b,c+.53,1.68],[b,c,1.68],'#a45449');
  }
}

function buildStorySet(mesh,{partitionFloors=true}={}) {
  const grass='#738360',stone='#b9b49c';
  // The river bed stays below the entire landscape. All walkable surfaces are
  // partitioned together, so no hidden grass/road/tile sheet can fight another.
  storyStageFloor(mesh,0,0,680,680,-1.25,'#536d5c');
  const floorLayers=[];storyStageFloorLayers.set(mesh,floorLayers);
  storyStageFloor(mesh,0,-189,680,290,0,grass);
  storyStageFloor(mesh,0,153,680,370,0,grass);
  storyStageFloor(mesh,0,-38,680,8,-.68,'#447c83');
  for(const [a,b] of [[-44,-42],[-34,-32]]) {
    const za=a===-44?0:-.68,zb=a===-44?-.68:0;
    mesh.quad([-340,a,za],[340,a,za],[340,b,zb],[-340,b,zb],'#8a9878');
  }
  // Roads and square: individual large paving stones are baked into the set.
  storyStageFloor(mesh,0,-82,11.5,80,.025,'#b6a88b');
  storyStageFloor(mesh,0,1.5,11.5,67,.025,'#bab39a');
  storyStageFloor(mesh,0,12,146,5.7,.028,'#aca88e');
  storyStageFloor(mesh,0,-13,146,5.6,.028,'#aaa88d');
  // Pull-outs leave the paved north–south street and southern cross-lane open.
  storyStageFloor(mesh,-8.4,-20.6,7.4,4.0,.026,'#a29174');
  storyStageFloor(mesh,7.15,-9.8,5.4,5.35,.026,'#a49375');
  for(const x of [-43,43])storyStageFloor(mesh,x,31,6.5,114,.028,'#b4ac90');
  storyStageFloor(mesh,0,68,146,5.2,.028,'#b1aa90');
  for(const x of [-52,52])storyStageFloor(mesh,x,36,44,4.8,.028,'#aaa48b');
  storyStageFloor(mesh,0,89,140,4.5,.028,'#a9a58c');
  storyStageFloor(mesh,-18.325,.125,17.35,17.25,.03,'#b3ad92');
  // The cross-aisle runs between the stalls, leaving the route from the
  // fountain to the pottery shelf clear for the returning family.
  for(let i=0;i<4;i++){
    storyStageFloor(mesh,-24.85+i*3.28,-.92,3.23,.54,.037,i%3?'#c0b294':'#b8a88c');
    storyStageFloor(mesh,-24.44+i*3.28,-1.50,3.23,.54,.037,i%3?'#bbae93':'#c6b89c');
  }
  for(const [x,y] of STORY_MARKET_STALLS)storyStageFloor(mesh,x,y,4.2,2.45,.038,'#9a8161');
  storyStageFloor(mesh,20,8,11,9,.03,'#c0b79c');
  for(let row=0;row<39;row++)for(let col=0;col<6;col++) {
    const y=-30+row*1.55,x=-4.8+col*1.85+(row%2)*.22;
    storyStageFloor(mesh,x,y,1.72,1.40,.032,(row+col)%3?'#b9b49e':'#c6bfa6');
  }
  // Stone bridge over the water and real supports underneath the road deck.
  mesh.box(0,-38,-.8,12.1,11.2,1.02,'#9f9f88');
  mesh.box(0,-38,.16,12.1,11.2,.12,'#c0b9a0');
  storyStageBridgeWalk(mesh);
  mesh.quad([-6.05,-44.8,.03],[6.05,-44.8,.03],[6.05,-43.6,.28],[-6.05,-43.6,.28],'#bbb39a');
  mesh.quad([-6.05,-32.4,.28],[6.05,-32.4,.28],[6.05,-31.2,.03],[-6.05,-31.2,.03],'#bbb39a');
  for(const side of [-1,1]) {
    mesh.box(side*6,-38,.25,.45,11.4,.65,'#b0b29c');
    for(const yy of [-42.5,-38,-33.5]) mesh.box(side*6,yy,.25,.65,.65,.92,'#d0c7aa');
  }
  storyStageDyerYard(mesh);
  const {west,east,south,north}=STORY_CITY_BOUNDS;
  storyStageWall(mesh,(west-6)/2,south,-6-west);
  storyStageWall(mesh,(east+6)/2,south,east-6);
  for(const x of [west,east])storyStageWall(mesh,x,(south+north)/2,north-south,true);
  storyStageWall(mesh,(west+east)/2,north,east-west);
  for(const x of [west,east])for(const y of [south,14,55,north])storyStageTower(mesh,x,y,3.4,8.7);
  for(const x of [-38,0,38])storyStageTower(mesh,x,north,3.4,8.7);
  for(const x of [-9,9])storyStageTower(mesh,x,-28,4.05,10.4);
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
  // This model reads as a sheltered space beside the west tower. Shared stage marks remain fixed.
  storyStageWestRecess(mesh);
  mesh.box(-5.9,-24.1,0,1.7,1.4,.3,'#9c9d84');
  for(const x of [-6.5,-5.3])mesh.box(x,-24.1,.2,.17,.55,1.3,'#74553c');
  mesh.cylinder([-6.55,-24.1,1.31],[-4.83,-24.1,1.31],.29,'#8a6340',10);
  // The axle, running line and handwheel are sampled together with the gate.
  mesh.cylinder([-5.95,-24.37,1.31],[-5.95,-26.8,9.7],.045,'#c1af7f',5);
  mesh.cylinder([-5.95,-26.8,9.7],[-4.64,-28.03,9.7],.045,'#c1af7f',5);
  storyStagePalace(mesh);
  // Houses are arranged around walkable lanes, rather than scattered over paths.
  const houses=[[-33,-16,7.4,6,4.1,'#a36548'],[-22,-20,7,5.8,3.4,'#8a5745'],[-34,-3,7.4,6.1,4.7,'#a76d4e'],
    [-34,16.9,7.1,6.3,4.4,'#637e76'],[32,-16,7.7,6.3,4.3,'#8e6650'],[21,-20,6.6,5.4,3.3,'#ad754c'],
    [34,-1,7,6,4.3,'#668078'],[34,25,6.6,6.8,4.5,'#aa7252']];
  for(const h of houses)storyStageHouse(mesh,...h);
  storyStageHomeYards(mesh);
  // Granary: raised door, visible stacked sacks and roof vents.
  storyStageHouse(mesh,-23,24,10,7,5.1,'#8e6647','#c5b490');
  mesh.box(-23,20.4,.4,3.2,.18,3.4,'#654c35');
  // A glazed service hatch slides up over the stock recess. Its sill and
  // jambs stand in front of the granary wall so the contents remain visible.
  mesh.box(-22.55,20.20,.78,1.66,.11,1.13,'#493f34');
  mesh.box(-22.55,20.08,.77,1.82,.35,.10,'#866548');
  for(const x of [-23.39,-21.71])mesh.box(x,20.06,.8,.12,.18,2.06,'#856341');
  for(const x of [-22.92,-22.22])mesh.ellipsoid(x,20.12,1.08,.27,.10,.22,'#cdb183',7);
  storyStageStockLink(mesh);
  // Market kitchen receiving bench, pot and ladle. The sac arrives on top.
  const {bench,pot,reserve}=FILM_KITCHEN;
  // Flush pavers join the market edge; the cross street starts at y=9.15.
  for(const x of [-15.42,-13.72,-12.02,-10.32])
    mesh.quad([x,6.56,.035],[x+.036,6.56,.035],[x+.036,8.74,.035],[x,8.74,.035],'#aa9a80');
  const furniture=(part,colour)=>mesh.box(part.x,part.y,part.z,part.width,part.depth,part.height,colour);
  furniture(bench,'#987550');
  for(const x of [-15.34,-14.66])mesh.box(x,bench.y,.04,.10,.51,.4,'#776047');
  furniture(pot,'#8d7962');
  furniture(reserve,'#886d47');
  for(let i=0;i<5;i++)mesh.box(reserve.x-.98+i*.49,reserve.y,.19,.03,.60,.01,'#715737');
  storyStageBowl(mesh,pot.x,pot.y,.52,.35,.34,'#585f54');
  const [jugX,jugY,jugTop]=FILM_WARD_NEAR.water;
  mesh.box(jugX,jugY,jugTop-.08,.52,.45,.08,'#9d8965');
  for(const dx of [-.18,.18])for(const dy of [-.15,.15])
    mesh.box(jugX+dx,jugY+dy,.04,.07,.08,jugTop-.11,'#846c54');
  mesh.box(17.24,5.55,.04,.50,.46,.72,'#99805d');
  mesh.box(-18.15,-3.26,.04,.64,.66,.58,'#a68055');
  for(let k=0;k<10;k++)storyStageSack(mesh,-26+(k%5)*.72,18.7-Math.floor(k/5)*.65,0,.9);
  for(let k=0;k<3;k++)storyStageBarrel(mesh,-18.9+k*.8,20.5,0,.8);
  // The apothecary faces the ward across the clear ambulance street.
  storyStageApothecary(mesh);
  storyStageHospital(mesh);
  storyStageOuterDistricts(mesh);
  // Market stalls, food, a fountain and a cartwright's workbench.
  for(const [x,y,,trade] of STORY_MARKET_STALLS) {
    mesh.box(x,y,0,3.7,1.7,.9,'#986b42');
    for(const xx of [-1.9,1.9])for(const yy of [-.9,.9])mesh.cylinder([x+xx,y+yy,0],[x+xx,y+yy,2.85],.08,'#75553a',5);
    for(const yy of [-1.2,.7])mesh.cylinder([x-2.1,y+yy,yy<0?2.35:2.95],
      [x+2.1,y+yy,yy<0?2.35:2.95],.035,'#75553a',4);
    storyStageMarketGoods(mesh,x,y,trade);
  }
  storyStageMarketEdge(mesh);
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
  storyStageCampCanvas(mesh);
  // An open ration tub: slatted sides, a visible bottom and the last few grains.
  const {tub,crate}=FILM_CAMP_RATION,tubX=tub.x,tubY=tub.y;
  mesh.cylinder([tubX,tubY,.05],[tubX,tubY,.11],.47,'#725637',12);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6,b=(i+1)*Math.PI/6;
    const rim=(angle,r,z)=>[tubX+Math.cos(angle)*r,tubY+Math.sin(angle)*r,z];
    mesh.quad(rim(a,.46,.08),rim(b,.46,.08),rim(b,.53,.54),rim(a,.53,.54),i%2?'#9a764c':'#89683f');
    mesh.cylinder(rim(a,.52,.44),rim(b,.52,.44),.025,'#515955',4);
  }
  mesh.box(crate.x,crate.y,crate.z,crate.width,crate.depth,crate.height,'#8e7350');
  mesh.box(.02,-83.48,.03,1.02,.62,.86,'#826342');
  mesh.cylinder([.46,-83.39,.04],[.46,-83.39,.56],.29,'#795f47',8);
  storyStageBowl(mesh,.46,-83.39,.55,.32,.37,'#4c5754');
  drawStoryWheelRut(mesh,floorLayers);
  mesh.ellipsoid(2.22,-45.65,.045,.26,.38,.16,'#958878',7);
  for(let k=0;k<9;k++) {
    const a=k*Math.PI*2/9;
    mesh.ellipsoid(17+Math.cos(a),-80+Math.sin(a),.2,.32,.28,.22,'#889084',6);
  }
  // Framing greenery and distant ridges give the set a horizon at every angle.
  for(let k=0;k<32;k++) {
    const side=k%2?1:-1,x=side*(91+(k%5)*10),y=-104+(k*17)%224;
    storyStageTree(mesh,x,y,5.5+(k%4)*1.15,k%3);
  }
  for(const [x,y,h] of STORY_NEAR_TREES)storyStageTree(mesh,x,y,h,1,false);
  for(let k=0;k<16;k++) {
    const a=k*Math.PI*2/16,x=Math.cos(a)*300,y=Math.sin(a)*315;
    mesh.ellipsoid(x,y,-13,108,83,36+(k%4)*10,k%2?'#6a8b80':'#729384',11);
  }
  // Wall banners and castle standards; fabric itself is drawn each frame.
  for(const [x,y,z] of STORY_SET_FLAGS)mesh.cylinder([x,y,z],[x,y,z+4.2],.065,'#a89362',6);
  storyStageFloorLayers.delete(mesh);
  const floors=storyStageFloorPieces(floorLayers,{coplanarOnly:!partitionFloors});
  for(const floor of floors) {
    const {x0,x1,y0,y1,z,colour}=floor;
    mesh.quad([x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z],colour);
  }
  return floors;
}

const STORY_SET_FLAGS = [
  [-9,-28,11.55],[9,-28,11.55],[-76,-28,9.8],[76,-28,9.8],
  [-20,49,28.4],[20,49,28.4],[-10,-88,0],[10,-88,0],[-7,30,0],[7,30,0]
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
  const sink=Number.isFinite(cart.sink)?cart.sink:cart.broken?.29:0;
  const p=(a,b,h)=>[x+a*c-b*s,y+a*s+b*c,z+h];
  const box=(a,b,h,w,d,hh,col)=>{const q=p(a,b,h);mesh.box(...q,w,d,hh,col,heading);};
  box(0,0,.64,3.2,1.8,.23,'#926c45');
  for(let n=-2;n<=2;n++)box(n*.59,0,.89,.06,1.76,.035,'#614d36');
  for(const side of [-1,1]) {
    // Leave the boarding steps open beside the family cart's front seat.
    const front=side<0&&cart.sink!==undefined?.85:1.725;
    for(let h=1;h<1.65;h+=.22)box((front-1.725)/2,side*.93,h,front+1.725,.09,.15,'#b08a54');
    for(const a of [-1.56,front-.165])box(a,side*.93,.7,.14,.14,1,'#785637');
    mesh.cylinder(p(-1.15,side*1.07,.58),p(1.1,side*1.07,.58),.055,'#715238',5);
  }
  for(const a of [-1.15,1.15]) {
    mesh.cylinder(p(a,-1.4,.59),p(a,1.4,.59-(a>0?sink:0)),.085,'#5c5745',6);
    for(const side of [-1,1]) {
      const depression=a>0&&side>0?sink:0;
      const wheelH=.59-depression,q=p(a,side*1.2,wheelH);
      const axis=[-s*.15,c*.15,-depression*.15/2.4];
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
  if(cart.sink!==undefined){
    const seat=FILM_CART_SEAT;
    for(const side of [-.24,.24])box(seat.forward,seat.side+side,seat.deck,.25,.08,seat.top-seat.deck,'#775335');
    box(seat.forward,seat.side,seat.top-.08,.45,.74,.08,'#bc965f');
    box(1.39,-1.08,.58,.62,.36,.06,'#a3835a');
    box(1.30,-1.48,.36,.72,.43,.06,'#9c7b52');
    box(1.45,-1.63,.17,.60,.35,.06,'#896943');
    box(-1.63,0,.87, .13,1.78,.10,'#9d794b');
  }
  const sackCount=cart.loaded===false?0:5;
  for(let k=0;k<sackCount;k++) {
    const q=p(-1+(k%3)*.8,-.42+Math.floor(k/3)*.75,.89);
    storyStageSack(mesh,...q,.8,k%2?'#cab787':'#b6a881');
  }
  // A rolled blanket makes this a refugee cart before it becomes a relief wagon.
  const blanket=p(-.4,.05,1.6);
  mesh.cylinder(blanket, p(.8,.05,1.6),.24,'#65888b',8);
}
function drawStoryWinch(mesh,winch){
  const w=FILM_WINCH,point=(r,a)=>[w.x,w.y+Math.cos(a)*r,w.z+Math.sin(a)*r];
  const centre=point(0,0);
  for(let i=0;i<12;i++){
    const a=winch.angle+i*Math.PI/6;
    mesh.cylinder(point(.56,a),point(.56,a+Math.PI/6),.048,'#68543e',5);
    if(i%2===0)mesh.cylinder(centre,point(.55,a),.039,'#bd9b67',5);
    if(i%6===0)mesh.cylinder(point(w.pegRadius,a),filmWinchPeg(a),.053,'#cfac72',6);
  }
  mesh.cylinder(centre,[w.x+.2,w.y,w.z],.09,'#655542',7);
  const turnsLeft=1-winch.rope/w.drop;
  for(let i=0;i<8;i++){
    const x=-6.43+i*.14,a=winch.angle+i*.68,coil=.26+.05*turnsLeft;
    mesh.cylinder([x,w.y+Math.cos(a)*coil,w.z+Math.sin(a)*coil],
      [x+.12,w.y+Math.cos(a+.68)*coil,w.z+Math.sin(a+.68)*coil],.043,'#d1b884',5);
  }
  mesh.cylinder([-4.64,-28.03,9.70],[-4.64,-28.03,1.74+winch.open*w.drop],.045,'#b8a379',5);
  mesh.box(-5.44+.65*winch.latch,-27.86,1.35,1.22,.21,.22,'#514c41');
  for(const x of [-5.74,-5.23])mesh.box(x,-27.86,1.29,.12,.28,.34,'#857b64');
}
function drawStoryProp(mesh,prop){
  const [x,y,z]=prop.point,s=prop.scale||1;
  switch(prop.kind){
    case 'bowl':
      storyStageBowl(mesh,x,y,z,FILM_MARKET_BOWL.radius,FILM_MARKET_BOWL.height,'#377c81',true);
      break;
    case 'rested-shield': {
      const a=prop.normal,tilt=prop.tilt,nx=Math.cos(a),ny=Math.sin(a);
      const at=(across,up,depth=0)=>[x-ny*across+nx*(depth-up*Math.sin(tilt)),
        y+nx*across+ny*(depth-up*Math.sin(tilt)),z+up*Math.cos(tilt)];
      const outline=[[-.25,.27],[0,.35],[.25,.27],[.22,-.12],[0,-.38],[-.22,-.12]];
      const back=outline.map(([u,v])=>at(u,v,-.045)),rim=outline.map(([u,v])=>at(u,v));
      const face=outline.map(([u,v])=>at(u*.88,v*.88,.018));
      for(let i=0;i<rim.length;i++){
        const j=(i+1)%rim.length;
        mesh.quad(back[i],back[j],rim[j],rim[i],'#af9b68');
        mesh.tri(at(0,0,-.045),back[j],back[i],'#654639');
        mesh.tri(at(0,0),rim[i],rim[j],'#af9b68');
        mesh.tri(at(0,0,.018),face[i],face[j],'#4f6f89');
      }
      mesh.cylinder(at(0,-.17,.028),at(0,.23,.028),.019,'#c3ac77',6);
      mesh.cylinder(at(-.17,.07,.03),at(.17,.07,.03),.018,'#c3ac77',5);
      mesh.cylinder(at(0,.065,.03),at(0,.065,.09),.062,'#758491',6,.043);
      break;
    }
    case 'sack':drawStorySupplyBag(mesh,prop.point,s,prop.open);break;
    case 'box':
      mesh.box(x,y,z-.22*s,.44*s,.53*s,.44*s,'#ab8559');
      break;
    case 'cup':storyStageBowl(mesh,x,y,z,.13,.115,'#aa6849',false,prop.tilt);break;
    case 'coin':mesh.cylinder([x,y,z-.012],[x,y,z+.012],.051,'#e6b951',9);break;
    case 'bread':
      mesh.ellipsoid(x,y,z,.183,.123,.105,'#cc9453',8);
      for(const dx of [-.063,.045])mesh.box(x+dx,y,z+.091,.026,.065,.011,'#f2cc91',-.35);
      break;
    case 'lid':
      mesh.cylinder([x,y,z-.014],[x,y,z+.014],.54,'#957552',12);
      mesh.box(x,y-.19,z+.015,.27,.10,.045,'#c4a06d');break;
    case 'measure':
      storyStageBowl(mesh,x,y,z,.14,.085,'#a68558');
      mesh.cylinder([x,y-.09,z+.06],[x,y-.075,z+.34],.029,'#816647',6);break;
    case 'ladle': {
      const tilt=prop.tilt||0;
      storyStageBowl(mesh,x,y,z,.125,.061,'#947446',false,tilt);
      mesh.cylinder(filmOffset(prop.point,filmTiltOffset([0,0,.035],tilt)),
        filmOffset(prop.point,filmTiltOffset([.09,-.09,.22],tilt)),.024,'#a38760',5);break;
    }
    case 'grain':
      for(let i=0;i<9;i++)mesh.ellipsoid(x+.064*Math.cos(i*2.4),y+.062*Math.sin(i*2.4),z+.021+(i%3)*.012,.032,.022,.018,'#eed39b',5);
      break;
    case 'shutter':
      mesh.box(x,y,z-.51,1.56,.095,1.02,'#9e8055');
      for(const dx of [-.55,-.19,.19,.55])mesh.box(x+dx,y-.057,z-.5,.032,.03,1,'#715b42');
      mesh.cylinder([x+.58,y-.11,z-.37],[x+.7,y-.11,z-.37],.041,'#564b3c',6);
      break;
    case 'linen':
      mesh.box(x,y,z-.043,.50,.46,.086,'#e8dfba');mesh.box(x,y-.12,z+.045,.50,.04,.008,'#748c80');break;
    case 'jug':
      mesh.ellipsoid(x,y,z+.17,.16,.15,.21,'#6d9999',8);
      mesh.cylinder([x,y,z+.29],[x,y,z+.40],.102,'#739e9d',8,.12);break;
    case 'bandage':
      mesh.cylinder([x,y-.063,z],[x,y+.063,z],.088*prop.remaining,'#f2e8ce',8);
      mesh.cylinder([x,y-.067,z],[x,y-.064,z],.021,'#a39478',6);break;
  }
}
// The front wheel leaves a water-filled rut, not dry ground. Keep these
// short, small drops at the actual rut contact; nothing floats through the
// actors or the wheel spokes as a growing solid dust cloud.
function drawStoryMudSplash(mesh,effect) {
  const duration=Number.isFinite(effect.duration)?effect.duration:0;
  const age=Number.isFinite(effect.age)?effect.age:-1;
  if(!Number.isFinite(effect.x)||!Number.isFinite(effect.y)||duration<=0||age<0||age>=duration)return;
  const q=age/duration,ground=Number.isFinite(effect.z)?effect.z:.025;
  for(let k=0;k<8;k++){
    const lag=(k%3)*.10;
    if(q<lag)continue;
    const t=(q-lag)/(1-lag),a=k*2.39996323;
    const reach=(.19+(k%4)*.07)*t,arc=(.12+(k%3)*.045)*4*t*(1-t);
    const radius=(.028+(k%3)*.008)*(1-t);
    if(radius<.004)continue;
    mesh.ellipsoid(effect.x+Math.cos(a)*reach,effect.y+Math.sin(a)*reach,
      ground+arc+radius,radius,radius*.8,radius*1.22,k%2?'#82705c':'#748e87',5);
  }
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
  if(frame.winch)drawStoryWinch(mesh,frame.winch);
  for(const prop of frame.props||[])drawStoryProp(mesh,prop);
  drawStoryCart(mesh,frame.cart,time);
  drawStoryCart(mesh,frame.supplyCart,time);
  if(frame.winch){
    const {point,angle}=frame.winch.timber;
    mesh.box(...point,2.25,.23,.2,'#79583b',angle);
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
    if(effect.type==='mudSplash'||effect.kind==='mudSplash')drawStoryMudSplash(mesh,effect);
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
function storyStageNear(camera) {
  // Ground-level and interior cameras keep their close range. Above the city
  // roofs an aerial camera has ample empty foreground: use that range for
  // depth precision instead of wasting it on a 12 cm near plane 200 m away.
  return Math.max(.12,Math.min(2,(camera.eye[2]-40)*.03));
}
function storyStagePerspective(aspect,fov,near=.12) {
  const f=1/Math.tan(fov*Math.PI/360),far=750;
  return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)/(near-far),-1,0,0,2*far*near/(near-far),0]);
}
function storyStageMultiply(a,b) {
  const out=new Float32Array(16);
  for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)out[c*4+r]+=a[k*4+r]*b[c*4+k];
  return out;
}

// Use the size of the on-screen performer in both renderers. A conservative
// sphere also covers a raised hand or the cloth at the tip of the scout's flag.
function storyVisibleActors(cast,viewProjection,width,height,fov,foregroundCast,distantCast=false){
  const visible=[],p=viewProjection,halfH=Math.tan(fov*Math.PI/360);
  const sidePlane=Math.hypot(1,height/(width*halfH)),topPlane=Math.hypot(1,1/halfH);
  for(const actor of cast){
    if(actor.visible===false)continue;
    const scale=actor.scale||1,z=(actor.z||0)+scale;
    const depth=p[3]*actor.x+p[7]*actor.y+p[11]*z+p[15];
    const radius=(actor.heldItem==='flag'?2.6:1.48)*scale;
    if(depth+radius<=.12)continue;
    const x=p[0]*actor.x+p[4]*actor.y+p[8]*z+p[12],y=p[1]*actor.x+p[5]*actor.y+p[9]*z+p[13];
    if(Math.abs(x)>depth+radius*sidePlane||Math.abs(y)>depth+radius*topPlane)continue;
    const screenHeight=2.1*scale*height/(2*halfH*Math.max(depth,.12));
    // Explicit low detail is respected; anonymous non-featured formations
    // have a stable cheap rig. Do not pop between meshes as camera distance
    // or recording resolution crosses a pixel threshold.
    // In a crowded scripted cut, authored background roles use the simpler
    // mesh for the entire shot. Positions, animation and partner contacts stay
    // the same; free/follow cameras do not carry the scripted cast list.
    const crowd=actor.featured===false||(!actor.featured&&/^(guard-|enemy-|rank-)/.test(actor.id||''))||
      !!(foregroundCast&&!foregroundCast.includes(actor.id));
    // The authored aerial establishing shot can use a moving colour
    // silhouette for tiny people. A close or operator-controlled view
    // still uses the usual rigs; screen fraction is resolution independent.
    const silhouette=distantCast&&screenHeight<height*.041;
    visible.push({...actor,screenHeight,detail:actor.detail??(crowd?0:1),...(silhouette?{distantSilhouette:true}:{})});
  }
  return visible;
}

function createStoryStage() {
  const canvas=document.createElement('canvas');
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,depth:true,preserveDrawingBuffer:true,powerPreference:'high-performance'});
  if(!gl)return {ready:false,canvas,render(){return false;},status:'WebGL2 ไม่พร้อม'};
  let lost=false;
  const unavailable=()=>lost||gl.isContextLost();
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
    uniform vec3 uEye,uHaze,uLight,uSun;
    out vec4 frag;
    void main(){
      vec3 n=normalize(vNormal); if(!gl_FrontFacing)n=-n;
      float sun=max(0.,dot(n,normalize(uSun)));
      float sky=.12+.12*max(n.z,0.);
      vec3 colour=vColour*(vec3(.48,.52,.53)+uLight*(sun*.59)+sky);
      float fog=smoothstep(${STORY_ATMOSPHERE.near.toFixed(1)},${STORY_ATMOSPHERE.far.toFixed(1)},length(vWorld-uEye));
      colour=mix(colour,uHaze,fog*${STORY_ATMOSPHERE.amount.toFixed(2)});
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
    precision highp float;in vec2 uv;uniform float uWarm;uniform bool uPortrait;uniform bool uRiverNight;out vec4 frag;
    void main(){
      if(uPortrait){
        float glow=1.-smoothstep(.08,.91,length((uv-vec2(.42,.64))*vec2(.93,1.)));
        frag=vec4(mix(vec3(.075,.14,.18),vec3(.26,.36,.37),glow),1.);
        return;
      }
      if(uRiverNight){
        vec3 tint=mix(vec3(.35,.45,.49),vec3(.115,.18,.25),smoothstep(.04,1.,uv.y));
        frag=vec4(tint,1.);return;
      }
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
  const sunLoc=gl.getUniformLocation(sceneProgram,'uSun');
  const warmLoc=gl.getUniformLocation(skyProgram,'uWarm'),portraitLoc=gl.getUniformLocation(skyProgram,'uPortrait'),nightLoc=gl.getUniformLocation(skyProgram,'uRiverNight');
  const staticMesh=new StoryMesh();buildStorySet(staticMesh);
  const dynamicMesh=new StoryMesh();
  const buffer=()=>{
    const vao=gl.createVertexArray(),vbo=gl.createBuffer();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
    for(let k=0;k<3;k++){gl.enableVertexAttribArray(k);gl.vertexAttribPointer(k,3,gl.FLOAT,false,36,k*12);}
    return {vao,vbo,count:0,capacity:0};
  };
  const staticBuffer=buffer(),dynamicBuffer=buffer();
  const dramaSets=new Map();
  const world=new Float32Array(staticMesh.data);
  staticBuffer.count=world.length/9;
  let staticVertices=staticBuffer.count;
  const drawStatic=entry=>{
    gl.bindVertexArray(entry.vao);gl.drawArrays(gl.TRIANGLES,0,entry.count);
  };
  gl.bindBuffer(gl.ARRAY_BUFFER,staticBuffer.vbo);gl.bufferData(gl.ARRAY_BUFFER,world,gl.STATIC_DRAW);
  staticMesh.data.length=0;
  let lastVP=null,dynamicData=new Float32Array(65536),dynamicKey=null,dynamicTime=-1,dynamicCameraKey='';
  const stage={
    canvas,
    get ready(){return !unavailable();},
    get status(){return unavailable()?'กราฟิก 3D หยุดทำงาน':'ฉากภาพยนตร์ 3D พร้อม';},
    get metrics(){return {staticVertices,dynamicVertices:dynamicBuffer.count,width:canvas.width,height:canvas.height};},
    project(x,y,z=0){
      if(!lastVP)return null;
      const p=lastVP,w=p[3]*x+p[7]*y+p[11]*z+p[15];
      if(w<=.1)return null;
      return {x:(.5+(p[0]*x+p[4]*y+p[8]*z+p[12])/w*.5)*canvas.width,
        y:(.5-(p[1]*x+p[5]*y+p[9]*z+p[13])/w*.5)*canvas.height,depth:w};
    },
    render(frame,width,height,quality='high') {
      if(unavailable()||!frame?.camera)return false;
      if(typeof storyTreatmentFrame==='function')frame=storyTreatmentFrame(frame);
      const eye=frame.camera.eye,target=frame.camera.target;
      if(!eye?.every(Number.isFinite)||!target?.every(Number.isFinite)||width<1||height<1)return false;
      const cap=quality==='low'||quality===true?1152:1600,scale=Math.min(1,cap/Math.max(width,height));
      const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      gl.viewport(0,0,w,h);
      gl.clearColor(.58,.70,.69,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      const warm=frame.mood==='dawn'||frame.mood==='hope'?.75:.22,night=!!frame.season?.night||frame.setId==='drama-river-bank'||frame.setId==='drama-pickup-cabin';
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);gl.depthMask(false);
      gl.bindVertexArray(null);gl.useProgram(skyProgram);gl.uniform1f(warmLoc,warm);
      gl.uniform1i(portraitLoc,frame.portrait?1:0);gl.uniform1i(nightLoc,night?1:0);gl.drawArrays(gl.TRIANGLES,0,3);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);
      gl.useProgram(sceneProgram);
      const fov=Number.isFinite(frame.camera.fov)?Math.max(24,Math.min(78,frame.camera.fov)):46;
      // Portrait preserves the horizontal composition by increasing vertical FOV.
      const safeFov=w/h<1&&!frame.portrait?Math.min(102,2*Math.atan(Math.tan(fov*Math.PI/360)*1.35/(w/h))*180/Math.PI):fov;
      lastVP=storyStageMultiply(storyStagePerspective(w/h,safeFov,storyStageNear(frame.camera)),storyStageLookAt(eye,target));
      gl.uniformMatrix4fv(vpLoc,false,lastVP);gl.uniform3fv(eyeLoc,eye);
      gl.uniform3fv(hazeLoc,night?[.35,.45,.49]:warm>.5?[.79,.78,.65]:[.69,.77,.71]);
      gl.uniform3fv(lightLoc,night?[.66,.77,.91]:warm>.5?[1.07,.90,.65]:[.99,.98,.82]);
      gl.uniform3fv(sunLoc,frame.portrait?[.72,.22,.66]:[-.55,-.38,.74]);
      const drama=storyDramaSetBuilder(frame.setId);
      if(drama&&!dramaSets.has(frame.setId)){
        const set=new StoryMesh();drama(set);const entry=buffer();
        const data=new Float32Array(set.data);entry.count=data.length/9;
        gl.bindBuffer(gl.ARRAY_BUFFER,entry.vbo);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
        dramaSets.set(frame.setId,entry);
      }
      const activeStatic=drama?dramaSets.get(frame.setId):staticBuffer;
      const extendedCity=frame.setId==='city';
      staticVertices=activeStatic.count+(extendedCity?staticBuffer.count:0);
      if(!frame.portrait){
        if(extendedCity)drawStatic(staticBuffer);
        drawStatic(activeStatic);
      }
      // Reuse a frozen frame, but never quantise live action: seeking to an
      // exact time must produce the same pose regardless of the previous shot.
      const actorKey=JSON.stringify(frame.actors||[]);
      const meshKey=[frame.setId,frame.time,frame.sceneIndex,frame.portrait?1:0,frame.gateOpen,w,h,actorKey,
        JSON.stringify(frame.cart),JSON.stringify(frame.supplyCart),JSON.stringify(frame.props),JSON.stringify(frame.season),JSON.stringify(frame.winch),JSON.stringify(frame.effects)].join('|');
      const cameraKey=[...eye,...target,fov,frame.camera.distantCast,...(frame.camera.foregroundCast||[])].join('|');
      if(meshKey!==dynamicKey||frame.time===dynamicTime&&cameraKey!==dynamicCameraKey) {
        dynamicKey=meshKey;dynamicTime=frame.time;dynamicCameraKey=cameraKey;
        dynamicMesh.clear();
        if(!frame.portrait)drawStoryStageMotion(dynamicMesh,frame,!!drama);
        if(typeof drawStoryActors==='function') {
          const cast=frame.actors||[],visible=storyVisibleActors(cast,lastVP,w,h,safeFov,frame.camera.foregroundCast,frame.camera.distantCast);
          drawStoryActors(dynamicMesh,visible,frame.time||0,cast);
        }
        if(dynamicData.length<dynamicMesh.data.length)dynamicData=new Float32Array(Math.ceil(dynamicMesh.data.length/65536)*65536);
        dynamicData.set(dynamicMesh.data);dynamicBuffer.count=dynamicMesh.data.length/9;
        gl.bindBuffer(gl.ARRAY_BUFFER,dynamicBuffer.vbo);
        if(dynamicBuffer.capacity<dynamicData.byteLength){dynamicBuffer.capacity=dynamicData.byteLength;gl.bufferData(gl.ARRAY_BUFFER,dynamicBuffer.capacity,gl.DYNAMIC_DRAW);}
        gl.bufferSubData(gl.ARRAY_BUFFER,0,dynamicData,0,dynamicMesh.data.length);
      }
      gl.bindVertexArray(dynamicBuffer.vao);gl.drawArrays(gl.TRIANGLES,0,dynamicBuffer.count);
      gl.bindVertexArray(null);gl.flush();
      // The native context can become invalid before the async DOM event.
      // Never tell the capture canvas to copy a cleared drawing buffer.
      return !unavailable();
    },
    dispose(){
      lost=true;
      for(const entry of [staticBuffer,dynamicBuffer,...dramaSets.values()]){gl.deleteBuffer(entry.vbo);gl.deleteVertexArray(entry.vao);}
      gl.deleteProgram(sceneProgram);gl.deleteProgram(skyProgram);
    }
  };
  return stage;
}

// Both backends consume the same prop dispatcher. A new set cannot silently
// lose its practical actions only on devices using the Canvas renderer.
function drawStoryStageMotion(mesh,frame,customSet=false){
  const id=frame.setId;
  if(id==='city'){
    drawStorySetMotion(mesh,frame);
    for(const prop of frame.season.props)drawGateSeasonProp(mesh,prop,frame.time);
    return;
  }
  if(typeof id==='string'&&id.startsWith('gate-season-')){
    if(typeof drawGateSeasonProps==='function')drawGateSeasonProps(mesh,frame);
    return;
  }
  if(!customSet){drawStorySetMotion(mesh,frame);return;}
  if(id==='drama-office')drawDramaOfficeProps(mesh,frame);
  if(id==='drama-river-bank')drawDramaRiverSurface(mesh,frame);
  if(id==='drama-pickup-cabin')drawDramaPickupTraffic(mesh,frame);
  if(id==='drama-inheritance-office'){drawDramaBriefingFolder(mesh,frame);drawDramaEvidenceLedger(mesh,frame);}
  if(id==='drama-bangkok-cafe')drawDramaCafeReport(mesh,frame);
  if(id==='drama-lodging')drawDramaLodgingPhoto(mesh,frame);
  if(id==='drama-dressing-room')drawDramaDressingProps(mesh,frame);
  if(id==='drama-greenhouse')drawDramaGreenhouseProps(mesh,frame);
  if(['drama-inheritance-office','drama-perfume-archive','drama-private-hall','drama-family-house','drama-office-hall','drama-company-stairs','drama-bangkok-cafe','drama-rear-garden','drama-staff-lounge','drama-temple-empty'].includes(id))drawDramaArchiveNoticeProps(mesh,frame);
  if(id==='drama-riverside-workshop')drawDramaWorkshopLedger(mesh,frame);
  if(id==='drama-emergency')drawDramaEmergencyCurtain(mesh,frame);
}

// The same set and rigged actors remain available on devices without WebGL2.
// This painter renderer favours continuity over frame rate and reuses each
// live frame for at most 1/10 second. A paused/seek frame is always exact;
// reusing a different timestamp from the same tenth makes scrubbing depend
// on playback history. Subtitles are drawn at native capture resolution.
function storyDramaSetBuilder(id){
  // The dye district extends the premiere's city mesh on both renderers.
  if(id==='city')return buildGateCityDistrict;
  if(typeof id==='string'&&id.startsWith('gate-season-')&&typeof buildGateSeasonSet==='function'){
    const type=id.slice('gate-season-'.length);
    if(GATE_SEASON_SET_TYPES.includes(type))return mesh=>buildGateSeasonSet(mesh,type);
  }
  if(id==='drama-funeral')return buildDramaFuneralSet;
  if(id==='drama-temple-road')return buildDramaTempleRoad;
  if(id==='drama-office')return buildDramaOfficeSet;
  if(id==='drama-river-bank')return buildDramaRiverBank;
  if(id==='drama-emergency')return buildDramaEmergencyBay;
  if(id==='drama-family-house')return buildDramaFamilyHouse;
  if(id==='drama-pickup-cabin')return buildDramaPickupCabin;
  if(id==='drama-inheritance-office')return buildDramaBriefingRoom;
  if(id==='drama-office-hall')return buildDramaOfficeHall;
  if(id==='drama-bangkok-cafe')return buildDramaBangkokCafe;
  if(id==='drama-lodging')return buildDramaLodging;
  if(id==='drama-riverside-workshop')return buildDramaWorkshop;
  if(id==='drama-records-hall')return buildDramaRecordsHall;
  if(id==='drama-perfume-archive')return buildDramaPerfumeArchive;
  if(id==='drama-flower-shop')return buildDramaFlowerShop;
  if(id==='drama-rear-garden')return buildDramaRearGarden;
  if(id==='drama-temple-empty')return buildDramaTempleEmpty;
  if(id==='drama-morning-bank')return buildDramaMorningBank;
  if(id==='drama-staff-lounge')return buildDramaStaffLounge;
  if(id==='drama-lift-hall')return buildDramaLiftHall;
  if(id==='drama-company-stairs')return buildDramaCompanyStairs;
  if(id==='drama-private-hall')return buildDramaPrivateHall;
  if(id==='drama-greenhouse')return buildDramaGreenhouse;
  if(id==='drama-perfume-hall')return buildDramaPerfumeHall;
  if(id==='drama-office-parking')return buildDramaOfficeParking;
  if(id==='drama-dressing-room')return buildDramaDressingRoom;
  return null;
}
// For the Canvas fallback, rasterize polygons with per-pixel depth
// in one buffer, then upload once. Keep 2x coverage samples
// so the final downsample preserves small edges without changing geometry.
function storySoftwareRasterLayer(cache,target,w,h,triangles,focus=null) {
  const ratio=2,W=w*ratio,H=h*ratio;
  if(!cache.raster||cache.raster.width!==W||cache.raster.height!==H){
    const layer=document.createElement('canvas');layer.width=W;layer.height=H;
    let g,pixels;
    try{g=layer.getContext('2d');pixels=g?.createImageData(W,H);}catch{return false;}
    if(!pixels)return false;
    cache.raster={layer,g,width:W,height:H,pixels,words:new Uint32Array(pixels.data.buffer),depth:new Float32Array(W*H),
      little:new Uint8Array(new Uint32Array([0x01020304]).buffer)[0]===4};
  }
  const r=cache.raster,words=r.words,depth=r.depth;words.fill(0);depth.fill(0);
  // Perspective-correct inverse depth resolves every surface, including cloth,
  // fingers, furniture and water. Average triangle sorting cannot resolve two
  // crossing faces; restricting depth to a few bowl shots left all other cuts
  // dependent on draw order. Reuse one bounded buffer across exact seeks.
  for(const item of triangles){
    const v=item.points,n=v.length,[red,green,blue]=item.colour;
    const rgba=r.little?(0xff000000|blue<<16|green<<8|red)>>>0:(red<<24|green<<16|blue<<8|255)>>>0;
    const inverse=item.inverse,shades=item.shades;
    let minY=Infinity,maxY=-Infinity;
    for(let i=1;i<n;i+=2){const y=v[i]*ratio;minY=Math.min(minY,y);maxY=Math.max(maxY,y);}
    for(let j=Math.max(0,Math.ceil(minY-.5)),end=Math.min(H,Math.ceil(maxY-.5));j<end;j++){
      const y=(j+.5)/ratio;
      let minX=Infinity,maxX=-Infinity,leftDepth=0,rightDepth=0;
      let lr=0,lg=0,lb=0,rr=0,rg=0,rb=0;
      for(let k=0;k<n;k+=2){
        const q=(k+2)%n,x1=v[k],y1=v[k+1],x2=v[q],y2=v[q+1];
        if((y1>y)===(y2>y))continue;
        const t=(y-y1)/(y2-y1),x=(x1+(x2-x1)*t)*ratio;
        const iz=inverse?inverse[k/2]*(1-t)+inverse[q/2]*t:0;
        let cr=0,cg=0,cb=0;
        if(shades){
          const a=shades[k/2],b=shades[q/2],u=inverse[k/2]*(1-t),v=inverse[q/2]*t;
          cr=a[0]*u+b[0]*v;cg=a[1]*u+b[1]*v;cb=a[2]*u+b[2]*v;
        }
        if(x<minX){minX=x;leftDepth=iz;lr=cr;lg=cg;lb=cb;}
        if(x>maxX){maxX=x;rightDepth=iz;rr=cr;rg=cg;rb=cb;}
      }
      const left=Math.max(0,Math.ceil(minX-.5)),right=Math.min(W,Math.ceil(maxX-.5)),base=j*W;
      if(left>=right)continue;
      // Legacy callers supplying flat 2D polygons keep painter semantics.
      if(!inverse){words.fill(rgba,base+left,base+right);continue;}
      const span=maxX-minX,step=(rightDepth-leftDepth)/span;
      const rStep=(rr-lr)/span,gStep=(rg-lg)/span,bStep=(rb-lb)/span,offset=left+.5-minX;
      let iz=leftDepth+offset*step;
      // Most terrain and masonry are flat shaded. Avoid colour interpolation
      // and the per-pixel smooth/flat branch on this identical depth path.
      if(!shades){
        for(let x=left;x<right;x++,iz+=step){
          const at=base+x;if(iz<depth[at]||iz<=0)continue;
          depth[at]=iz;words[at]=rgba;
        }
        continue;
      }
      let cr=lr+offset*rStep,cg=lg+offset*gStep,cb=lb+offset*bStep;
      for(let x=left;x<right;x++,iz+=step,cr+=rStep,cg+=gStep,cb+=bStep){
        const at=base+x;
        if(iz<depth[at]||iz<=0)continue;
        depth[at]=iz;
        const red=Math.min(255,Math.max(0,Math.round(cr/iz))),green=Math.min(255,Math.max(0,Math.round(cg/iz))),blue=Math.min(255,Math.max(0,Math.round(cb/iz)));
        words[at]=r.little?(0xff000000|blue<<16|green<<8|red)>>>0:(red<<24|green<<16|blue<<8|255)>>>0;
      }
    }
  }
  r.g.putImageData(r.pixels,0,0);
  target.save();target.imageSmoothingEnabled=true;target.imageSmoothingQuality='medium';target.drawImage(r.layer,0,0,w,h);target.restore();
  return true;
}
// Conservative bounding spheres for contiguous static triangle blocks.
const STORY_CULL_STRIDE=27*32;
function storySoftwareBounds(data){
  const out=[];
  for(let start=0;start<data.length;start+=STORY_CULL_STRIDE){
    let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
    for(let i=start;i<Math.min(data.length,start+STORY_CULL_STRIDE);i+=9){
      x0=Math.min(x0,data[i]);x1=Math.max(x1,data[i]);y0=Math.min(y0,data[i+1]);y1=Math.max(y1,data[i+1]);z0=Math.min(z0,data[i+2]);z1=Math.max(z1,data[i+2]);
    }
    out.push([(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,Math.hypot(x1-x0,y1-y0,z1-z0)/2+1e-5]);
  }
  return out;
}
function storySoftwareBlockOutside(bound,view,near,halfW,halfH){
  const [x,y,z,r]=bound;
  const vx=view[0]*x+view[4]*y+view[8]*z+view[12],vy=view[1]*x+view[5]*y+view[9]*z+view[13],d=-(view[2]*x+view[6]*y+view[10]*z+view[14]);
  // The view matrix is orthonormal; a small conservative tolerance covers rounding.
  const margin=1e-4+1e-6*(Math.abs(vx)+Math.abs(vy)+Math.abs(d)+r);
  return d+r+margin<near||d-r-margin>750||Math.abs(vx)>d*halfW+r*Math.hypot(1,halfW)+margin||Math.abs(vy)>d*halfH+r*Math.hypot(1,halfH)+margin;
}
let storySoftwareCache=null;
function drawStorySoftware(ctx,frame,width,height,providedCache=null) {
  if(!frame?.camera||!ctx)return false;
  if(typeof storyTreatmentFrame==='function')frame=storyTreatmentFrame(frame);
  const perf=globalThis.massPerf,setupStart=perf?.stamp();
  const cache=providedCache||(storySoftwareCache??={world:null,drama:new Map(),canvas:document.createElement('canvas'),key:null});
  const drama=storyDramaSetBuilder(frame.setId);
  if(drama&&!cache.drama.has(frame.setId)){
    const set=new StoryMesh();drama(set);cache.drama.set(frame.setId,set.data);
  }
  const usesCity=!drama||frame.setId==='city';
  if(!frame.portrait&&usesCity&&!cache.world) {
    // Preserve the broad source floors and partition equal-height roads.
    // Raised surfaces are resolved by depth; coplanar road intersections
    // still need explicit boundaries to keep the visible material stable.
    const world=new StoryMesh();buildStorySet(world,{partitionFloors:false});
    cache.world=world.data;
  }
  const night=!!frame.season?.night||frame.setId==='drama-river-bank'||frame.setId==='drama-pickup-cabin';
  const eye=frame.camera.eye,target=frame.camera.target,time=frame.time||0;
  const live=typeof running==='boolean'&&running&&!frame.portrait;
  const actors=live?(frame.actors||[]).map(a=>[a.id,a.role,a.action].join(':')).join(','):JSON.stringify(frame.actors||[]);
  const props=live?'':JSON.stringify([frame.gateOpen,frame.cart,frame.supplyCart,frame.props,frame.season,frame.winch,frame.effects]);
  const key=[live?'live':'exact',live?Math.floor(time*10):time,width,height,frame.portrait?'portrait':frame.setId||'city',frame.sceneIndex,frame.camera.fov,
    actors,props].join('|');
  const cameraKey=[...eye,...target].join('|');
  if(cache.key===key&&(time!==cache.time||cache.cameraKey===cameraKey)) {
    ctx.drawImage(cache.canvas,0,0,width,height);perf?.mark('canvasSetup',setupStart);perf?.count('canvasCached');return true;
  }
  perf?.mark('canvasSetup',setupStart);perf?.count('canvasRebuild');
  cache.key=key;cache.time=time;cache.cameraKey=cameraKey;
  const scale=Math.min(1,960/Math.max(width,height)),w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale));
  if(cache.canvas.width!==w||cache.canvas.height!==h){cache.canvas.width=w;cache.canvas.height=h;}
  const g=cache.canvas.getContext('2d',{alpha:false});
  const sky=g.createLinearGradient(0,0,frame.portrait?w*.4:0,h);
  sky.addColorStop(0,frame.portrait?'#435c5e':night?'#202f44':'#7faaa9');
  sky.addColorStop(1,frame.portrait?'#14242f':night?'#60767e':'#d6d0b4');
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  const fov=Math.max(24,Math.min(78,frame.camera.fov||46));
  const safeFov=w/h<1&&!frame.portrait?Math.min(102,2*Math.atan(Math.tan(fov*Math.PI/360)*1.35/(w/h))*180/Math.PI):fov;
  const view=storyStageLookAt(eye,target),halfH=Math.tan(safeFov*Math.PI/360),halfW=halfH*w/h;
  const geometryStart=perf?.stamp(),dynamic=new StoryMesh();
  if(!frame.portrait)drawStoryStageMotion(dynamic,frame,!!drama);
  if(typeof drawStoryActors==='function') {
    const vp=storyStageMultiply(storyStagePerspective(w/h,safeFov,storyStageNear(frame.camera)),view);
    const cast=frame.actors||[],visible=storyVisibleActors(cast,vp,w,h,safeFov,frame.camera.foregroundCast,frame.camera.distantCast);
    drawStoryActors(dynamic,visible,frame.time||0,cast);
  }
  perf?.mark('geometry',geometryStart);
  const projectStart=perf?.stamp(),triangles=[];
  const sun=storyStageUnit(frame.portrait?[.72,.22,.66]:[-.55,-.38,.74]);
  const warm=frame.mood==='dawn'||frame.mood==='hope',haze=night?[.35,.45,.49]:warm?[.79,.78,.65]:[.69,.77,.71];
  const lightTint=night?[.66,.77,.91]:warm?[1.07,.90,.65]:[.99,.98,.82],ambient=[.48,.52,.53];
  const near=storyStageNear(frame.camera);
  const clipPlanes=[p=>p[2]-near,p=>750-p[2],p=>p[0]+p[2]*halfW,p=>-p[0]+p[2]*halfW,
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
  const add=(data,bounds)=>{
    for(let n=0;n<data.length;n+=27) {
      if(bounds&&n%STORY_CULL_STRIDE===0&&storySoftwareBlockOutside(bounds[n/STORY_CULL_STRIDE],view,near,halfW,halfH)){
        n+=STORY_CULL_STRIDE-27;perf?.count('culledBlocks');continue;
      }
      // Most city geometry lies outside a close camera. Transform and reject
      // it before allocating lighting colours or doing any fog calculations.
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
      const abx=data[n+9]-data[n],aby=data[n+10]-data[n+1],abz=data[n+11]-data[n+2];
      const acx=data[n+18]-data[n],acy=data[n+19]-data[n+1],acz=data[n+20]-data[n+2];
      const facing=(aby*acz-abz*acy)*(eye[0]-data[n])+(abz*acx-abx*acz)*(eye[1]-data[n+1])+
        (abx*acy-aby*acx)*(eye[2]-data[n+2])>=0?1:-1;
      const smooth=Math.abs(data[n+3]-data[n+12])>.015||Math.abs(data[n+3]-data[n+21])>.015||
        Math.abs(data[n+4]-data[n+13])>.015||Math.abs(data[n+4]-data[n+22])>.015||
        Math.abs(data[n+5]-data[n+14])>.015||Math.abs(data[n+5]-data[n+23])>.015;
      // Flat masonry/terrain uses one face colour. Only curved surfaces need
      // vertex colours, still attached before clipping for exact interpolation.
      if(smooth)for(let k=0;k<3;k++) {
        const i=n+k*9,x=data[i],y=data[i+1],z=data[i+2];
        const nx=data[i+3],ny=data[i+4],nz=data[i+5];
        const diffuse=Math.max(0,(nx*sun[0]+ny*sun[1]+nz*sun[2])*facing);
        const sky=.12+.12*Math.max(0,nz*facing);
        const distance=Math.hypot(eye[0]-x,eye[1]-y,eye[2]-z);
        const q=Math.max(0,Math.min(1,(distance-STORY_ATMOSPHERE.near)/(STORY_ATMOSPHERE.far-STORY_ATMOSPHERE.near)));
        const fog=q*q*(3-2*q)*STORY_ATMOSPHERE.amount;
        for(let channel=0;channel<3;channel++){
          const lit=data[i+6+channel]*(ambient[channel]+lightTint[channel]*diffuse*.59+sky),colour=lit*(1-fog)+haze[channel]*fog;
          polygon[k].push(255*Math.min(1,colour/(.90+colour*.17)));
        }
      }
      const clipped=fullyInside?polygon:clipPolygon(polygon);
      if(clipped.length<3)continue;
      const points=clipped.flatMap(p=>[(p[0]/(p[2]*halfW)*.5+.5)*w,(.5-p[1]/(p[2]*halfH)*.5)*h]);
      if(points.length===6&&Math.abs((points[2]-points[0])*(points[5]-points[1])-(points[3]-points[1])*(points[4]-points[0]))<.28)continue;
      const nx=data[n+3],ny=data[n+4],nz=data[n+5];
      const diffuse=Math.max(0,(nx*sun[0]+ny*sun[1]+nz*sun[2])*facing);
      const sky=.12+.12*Math.max(0,nz*facing),depth=clipped.reduce((a,b)=>a+b[2],0)/clipped.length;
      const distance=Math.hypot((polygon[0][0]+polygon[1][0]+polygon[2][0])/3,
        (polygon[0][1]+polygon[1][1]+polygon[2][1])/3,(polygon[0][2]+polygon[1][2]+polygon[2][2])/3);
      const q=Math.max(0,Math.min(1,(distance-STORY_ATMOSPHERE.near)/(STORY_ATMOSPHERE.far-STORY_ATMOSPHERE.near)));
      const fog=q*q*(3-2*q)*STORY_ATMOSPHERE.amount;
      const colour=[6,7,8].map((offset,i)=>{
        const lit=data[n+offset]*(ambient[i]+lightTint[i]*diffuse*.59+sky),tone=lit*(1-fog)+haze[i]*fog;
        return Math.round(255*Math.min(1,tone/(.90+tone*.17)));
      });
      const minZ=Math.min(data[n+2],data[n+11],data[n+20]);
      const maxZ=Math.max(data[n+2],data[n+11],data[n+20]);
      // Broad terrain triangles must be painted before the buildings they
      // support; average-depth sorting alone incorrectly covers near houses.
      const ground=maxZ<=.075&&maxZ-minZ<1.4;
      const inverse=clipped.map(p=>1/p[2]);
      const shades=smooth?clipped.map(p=>p.slice(3,6)):null;
      triangles.push({points,depth,ground,z:(minZ+maxZ)*.5,colour,inverse,shades});
    }
  };
  const addStatic=data=>{
    cache.bounds??=new WeakMap();
    if(!cache.disableCull&&!cache.bounds.has(data))cache.bounds.set(data,storySoftwareBounds(data));
    add(data,cache.disableCull?null:cache.bounds.get(data));
  };
  if(!frame.portrait){
    if(usesCity)addStatic(cache.world);
    if(drama)addStatic(cache.drama.get(frame.setId));
  }
  add(dynamic.data);
  triangles.sort((a,b)=>a.ground!==b.ground?(a.ground?-1:1):a.ground?a.z-b.z||b.depth-a.depth:b.depth-a.depth);
  perf?.mark('projection',projectStart);perf?.count('triangles',triangles.length);
  const rasterStart=perf?.stamp();
  if(!storySoftwareRasterLayer(cache,g,w,h,triangles))for(const t of triangles){
    g.beginPath();g.moveTo(t.points[0],t.points[1]);
    for(let i=2;i<t.points.length;i+=2)g.lineTo(t.points[i],t.points[i+1]);
    g.closePath();g.fillStyle='rgb('+t.colour.join(',')+')';g.fill();
  }
  perf?.mark('raster',rasterStart);
  ctx.drawImage(cache.canvas,0,0,width,height);
  return true;
}
