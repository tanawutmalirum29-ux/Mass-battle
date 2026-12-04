'use strict';

const FIGURE_ATLAS = [];
const FIGURE_DIRECTIONS = 16;
const figureSheets = TYPES.map(() => [null,null]);
function figureSheet(kind,team) {
  if(!figureSheets[kind][team]) {
    const art=FIGURE_ATLAS[kind];
    const sheet=new Image();
    sheet.src='data:image/png;base64,'+art.headers[team]+art.pixels;
    figureSheets[kind][team]=sheet;
  }
  return figureSheets[kind][team];
}

const figureOrder=[];
const figureSide=new Float32Array(MAX),figureDepth=new Float32Array(MAX);
function orderFigures(alpha,time,vertical,L,T,R,B) {
  figureOrder.length=0;
  for(let i=0;i<sim.n;i++) {
    if(!sim.alive[i]&&time-sim.fellAt[i]>=FIGURE_FALL_TIME[sim.type[i]])continue;
    const blend=sim.alive[i]?alpha:1;
    const x=sim.px[i]+(sim.x[i]-sim.px[i])*blend, y=sim.py[i]+(sim.y[i]-sim.py[i])*blend;
    if(!visible(x,y,TYPES[sim.type[i]].r*4.5,L,T,R,B))continue;
    figureSide[i]=vertical?-y:x;
    figureDepth[i]=vertical?x:y;
    figureOrder.push(i);
  }
  figureOrder.sort((a,b)=>figureDepth[a]-figureDepth[b]||a-b);
}
function drawFigures(alpha,z,ox,oy,L,T,R,B) {
  const vertical=portrait(), time=figureTime(sim,alpha,resultElapsed);
  orderFigures(alpha,time,vertical,L,T,R,B);
  // Rotate the ground coordinates in portrait, while keeping heads above feet.
  ctx.setTransform(z,0,0,z,vertical?canvas.width-oy:ox,vertical?ox:oy);
  for(const i of figureOrder) {
    const k=sim.type[i], r=TYPES[k].r, team=sim.team[i];
    const x=figureSide[i], y=figureDepth[i];
    const a=figureHeading(sim,i,sim.alive[i]?alpha:1)+(vertical?Math.PI*.5:0);
    const d=(Math.round(a*FIGURE_DIRECTIONS/TAU)+FIGURE_DIRECTIONS)%FIGURE_DIRECTIONS;
    const frame=sampleFigure(sim,i,time,alpha);
    if(frame<0)continue;
    const fade=sim.alive[i]?1:clamp((1-(time-sim.fellAt[i])/FIGURE_FALL_TIME[k])*4,0,1);
    ctx.globalAlpha=fade;
    if(!low) {
      const sh=shadows[k];
      ctx.drawImage(sh,x-sh.width/2+1,y-sh.height/2+1);
    }
    const sheet=figureSheet(k,team);
    if(!sheet.complete||!sheet.naturalWidth) {
      // Still visible on the first paint while the embedded atlas decodes.
      ctx.fillStyle=colors[team];
      ctx.fillRect(x-r*.58,y-r*1.7,r*1.16,r*1.7);
      continue;
    }
    const art=FIGURE_ATLAS[k], row=art.frames[Math.round(frame)], n=d*6;
    const scale=r/art.scale, hit=sim.alive[i]?clamp(sim.flash[i]/.12,0,1):0;
    const heightScale=scale*(1-.085*hit);
    const sx=row[n],sy=row[n+1],w=row[n+2],h=row[n+3];
    const dx=x+row[n+4]*scale-Math.cos(a)*r*.22*hit;
    const dy=y+row[n+5]*heightScale-Math.sin(a)*r*.15*hit;
    ctx.drawImage(sheet,sx,sy,w,h,dx,dy,w*scale,h*heightScale);
    if(hit>.06&&!low) {
      ctx.globalCompositeOperation='lighter';ctx.globalAlpha=hit*.33;
      ctx.drawImage(sheet,sx,sy,w,h,dx,dy,w*scale,h*heightScale);
      ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
    }
    if(sim.alive[i]&&z>1.3&&sim.hp[i]<TYPES[k].hp) {
      ctx.fillStyle='#172421bb';ctx.fillRect(x-r,dy-3,r*2,2);
      ctx.fillStyle=colors[team];ctx.fillRect(x-r,dy-3,r*2*clamp(sim.hp[i]/TYPES[k].hp,0,1),2);
    }
  }
  ctx.globalAlpha=1;
  worldTransform(z,ox,oy);
}

// The wide view stamps small, prefiltered versions of the same silhouettes
// into the crowd raster. One readback serves a whole class, faction and zoom.
const crowdPoses={idle:[0],walk:[2,7],attack:[3,5,7],fall:[2,5],channel:[2,5]};
const crowdFrames=[],crowdFrameFor=new Uint8Array(figureFrameCount);
for(const [clip,keys] of Object.entries(crowdPoses)) {
  const {first,intervals}=FIGURE_CLIPS[clip], start=crowdFrames.length;
  for(const key of keys)crowdFrames.push(first+key);
  for(let i=0;i<=intervals;i++) {
    let nearest=0;
    for(let n=1;n<keys.length;n++)if(Math.abs(keys[n]-i)<Math.abs(keys[nearest]-i))nearest=n;
    crowdFrameFor[first+i]=start+nearest;
  }
}
const crowdSheets=TYPES.map(()=>[null,null]);
function crowdSheet(kind,team,radius) {
  const cached=crowdSheets[kind][team];
  if(cached?.radius===radius)return cached;
  const source=figureSheet(kind,team);
  if(!source.complete||!source.naturalWidth)return null;
  const art=FIGURE_ATLAS[kind],scale=radius/art.scale,tiles=[];
  const sheet=document.createElement('canvas');
  let width=0,height=0;
  for(const frame of crowdFrames) {
    const row=art.frames[frame];let x=0,rowHeight=0;
    for(let heading=0;heading<8;heading++) {
      const n=heading*12,w=Math.max(1,Math.round(row[n+2]*scale)),h=Math.max(1,Math.round(row[n+3]*scale));
      tiles.push({x,y:height,w,h,dx:Math.round(row[n+4]*scale),dy:Math.round(row[n+5]*scale),frame,n});
      x+=w+1;rowHeight=Math.max(h,rowHeight);
    }
    width=Math.max(width,x);height+=rowHeight+1;
  }
  sheet.width=width;sheet.height=height;
  const g=sheet.getContext('2d',{willReadFrequently:true});
  g.imageSmoothingQuality='high';
  for(const tile of tiles) {
    const row=art.frames[tile.frame],n=tile.n;
    g.drawImage(source,row[n],row[n+1],row[n+2],row[n+3],tile.x,tile.y,tile.w,tile.h);
  }
  const pixels=new Uint32Array(g.getImageData(0,0,width,height).data.buffer);
  return crowdSheets[kind][team]={radius,tiles,width,pixels};
}

let pickerTeam=-1;
function drawPickerFigures(team) {
  if(pickerTeam===team)return;
  pickerTeam=team;
  for(let k=0;k<TYPES.length;k++) {
    const button=$('unit'+k);
    let icon=button.querySelector('canvas');
    if(!icon) {
      icon=document.createElement('canvas');icon.width=icon.height=80;
      icon.setAttribute('aria-hidden','true');button.append(icon);
    }
    const sheet=figureSheet(k,team);
    const draw=()=>{
      if(pickerTeam!==team)return;
      const row=FIGURE_ATLAS[k].frames[0],n=6; // Three-quarter view.
      const w=row[n+2],h=row[n+3],scale=76/Math.max(w,h),g=icon.getContext('2d');
      g.clearRect(0,0,80,80);
      g.drawImage(sheet,row[n],row[n+1],w,h,(80-w*scale)*.5,(80-h*scale)*.5,w*scale,h*scale);
    };
    if(sheet.complete&&sheet.naturalWidth)draw();
    else sheet.addEventListener('load',draw,{once:true});
  }
}
