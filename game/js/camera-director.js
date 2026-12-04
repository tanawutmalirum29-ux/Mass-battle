'use strict';

// Pure camera calculations. Uses render state only; never writes to the battle RNG.
const BATTLE_SHOT_LABELS={
  establish:'เปิดสนาม · เห็นสองทัพ',
  flank:'แนวรบ · มุมเฉียง',
  side:'แนวปะทะ · มุมข้าง',
  projectile:'ระยะไกล · ลูกธนูและเวท',
  impact:'จุดปะทะ · มุมใกล้',
  ground:'แนวหน้า · ระดับทหาร',
  hero:'ติดตามทหาร',
  aftermath:'ภาพรวมหลังการรบ'
};
const BATTLE_FILM_RADII=[5,7,6,5.5,19,6.5];
function battleFilmBounds(battle) {
  let x0=4000,y0=2600,x1=0,y1=0,alive=0,modelRadius=7;
  const teams=[{x:0,y:0,n:0},{x:0,y:0,n:0}];
  for(let i=0;i<battle.n;i++){
    if(!battle.alive[i])continue;
    const x=battle.x[i],y=battle.y[i],t=battle.team[i],r=20;
    if(!Number.isFinite(x)||!Number.isFinite(y))continue;
    modelRadius=Math.max(modelRadius,BATTLE_FILM_RADII[battle.type[i]]||7);
    x0=Math.min(x0,x-r);x1=Math.max(x1,x+r);
    y0=Math.min(y0,y-r);y1=Math.max(y1,y+r);
    teams[t].x+=x;teams[t].y+=y;teams[t].n++;alive++;
  }
  for(const team of teams){
    team.x=team.n?team.x/team.n:2000;
    team.y=team.n?team.y/team.n:1300;
  }
  if(!alive){x0=1250;x1=2750;y0=900;y1=1700;}
  const width=Math.max(100,x1-x0),height=Math.max(100,y1-y0);
  const center={x:(x0+x1)/2,y:(y0+y1)/2};
  const separation=teams.every(t=>t.n)?Math.hypot(teams[0].x-teams[1].x,teams[0].y-teams[1].y):0;
  const contact=battle.lastHit>0&&battle.time-battle.lastHit<2.8;
  const hot={x:contact&&Number.isFinite(battle.hotX)?Math.max(0,Math.min(4000,battle.hotX)):center.x,
    y:contact&&Number.isFinite(battle.hotY)?Math.max(0,Math.min(2600,battle.hotY)):center.y};
  const shots=battle.shots?.n||0,remaining=teams[0].n+teams[1].n,
    initial=(battle.initial?.[0]||0)+(battle.initial?.[1]||0),
    survivors=initial?remaining/initial:1;
  let phase='opening';
  if(battle.winner!==null)phase='aftermath';
  else if(contact&&survivors<.36)phase='finale';
  else if(contact)phase='clash';
  else if(shots>0)phase='ranged';
  else if(battle.time>3)phase='approach';
  return {x0,x1,y0,y1,width,height,center,teams,separation,hot,contact,shots,remaining,survivors,phase,modelRadius};
}
function battleFilmDistance(bounds,aspect,coverage=.88) {
  const a=Math.max(.34,Math.min(3.2,aspect||1.6));
  const vertical=Math.tan(Math.PI/6),horizontal=vertical*a;
  // Fit a bounding circle inside the smaller perspective FOV.
  const radius=Math.hypot(bounds.width,bounds.height)*.52+38;
  return Math.max(280,Math.min(9600,radius/Math.max(.13,Math.min(vertical,horizontal)*Math.max(.4,coverage))));
}
// Fit the padded army box in the actual tilted perspective frustum, rather
// than a sphere sized to the narrower axis. Include height and weapon clearance.
function battleFilmFrustumDistance(bounds,aspect,target,yaw,pitch,coverage=.88) {
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const radius=bounds.modelRadius||7,pad=Math.max(0,radius*3-20)+4;
  const v=Math.tan(Math.PI/6)*coverage,h=v*Math.max(.34,aspect);
  let required=280;
  for(const x of [bounds.x0-pad,bounds.x1+pad])
    for(const y of [bounds.y0-pad,bounds.y1+pad])
      for(const z of [0,radius*4.6]) {
        const dx=x-target[0],dy=y-target[1],dz=z-target[2];
        const along=dx*cy+dy*sy;
        const depth=along*cp+dz*sp;
        const right=-dx*sy+dy*cy,up=-along*sp+dz*cp;
        // Perspective depth is distance-depth. Every corner must fit both axes.
        required=Math.max(required,depth+Math.abs(right)/h,depth+Math.abs(up)/v,depth+2);
      }
  return required;
}
function battleFilmShot(phase,age=0,previous='') {
  // Editing the battlefield and true aftermath are always wide enough to be understood.
  if(phase==='aftermath')return 'aftermath';
  if(phase==='opening')return 'establish';
  // More than six simulated seconds per shot avoids rapid camera cuts.
  const cycle=Math.max(0,Math.floor(age/8));
  if(phase==='approach')return ['flank','side','establish'][cycle%3];
  if(phase==='ranged')return ['projectile','flank','side'][cycle%3];
  if(phase==='clash')return ['impact','side','ground','hero'][cycle%4];
  if(phase==='finale')return ['hero','impact','aftermath'][cycle%3];
  return previous||'establish';
}
function battleFilmPlan(bounds,aspect,shot,battle,hero=-1,cinematicOverview=true) {
  const fit=battleFilmDistance(bounds,aspect);
  const center=bounds.center,hot=bounds.hot;
  let target=[center.x,center.y,18],yaw=-.85,pitch=.76,distance=fit;
  switch(shot) {
    case 'establish':
    case 'aftermath':
      yaw=-.68;pitch=1.21;distance=fit*(shot==='aftermath'?1.1:1.02);target=[center.x,center.y,15];
      if(shot==='establish'&&cinematicOverview&&aspect<1) {
        // Portrait director: lower the camera by 8 degrees and dolly 20% closer.
        // Turn slightly toward the formation axis to use the tall frame.
        yaw=-.56;pitch=1.07;
        distance=Math.max(distance*.80,battleFilmFrustumDistance(bounds,aspect,target,yaw,pitch));
      }
      break;
    case 'flank':
      yaw=-1.11;pitch=.61;distance=fit*.96;break;
    case 'side':
      yaw=-Math.PI/2;pitch=.32;distance=fit*.91;break;
    case 'projectile':
      yaw=-1.08;pitch=.47;distance=fit*.65;
      target=[center.x*.65+hot.x*.35,center.y*.65+hot.y*.35,26];break;
    case 'impact':
      yaw=-1.40;pitch=.28;distance=Math.max(230,Math.min(1800,fit*.36));
      target=[hot.x,hot.y,15];break;
    case 'ground':
      yaw=-Math.PI/2;pitch=.135;distance=Math.max(230,Math.min(1300,fit*.29));
      target=[hot.x,hot.y,17];break;
    case 'hero':
      if(hero>=0&&battle.alive[hero]){
        const x=battle.x[hero],y=battle.y[hero],r=([5,7,6,5.5,19,6.5][battle.type[hero]]||6);
        target=[x,y,r*1.85];yaw=(battle.angle[hero]||0)+Math.PI;
        pitch=.25;distance=Math.max(130,Math.min(450,r*11+110));
      }else{
        yaw=-1.44;pitch=.31;distance=Math.max(260,Math.min(1700,fit*.40));target=[hot.x,hot.y,18];
      }
      break;
  }
  return {
    shot,label:BATTLE_SHOT_LABELS[shot]||'กล้อง',
    target:[Math.max(0,Math.min(4000,target[0])),Math.max(0,Math.min(2600,target[1])),target[2]],
    yaw,pitch,distance:Math.max(80,Math.min(9800,distance))
  };
}


// v2.3: visual-interest analysis. Pure read-only work, calculated about four times
// per second. The simulation's seed, event stream and unit state are untouched.
function battleFilmInterest(battle, bounds) {
  const cols=12, rows=8, cellW=4000/cols, cellH=2600/rows;
  const cells=Array.from({length:cols*rows},()=>({blue:0,red:0,active:0,fx:0,projectiles:0}));
  const index=(x,y)=>Math.min(rows-1,Math.max(0,Math.floor(y/cellH)))*cols+
    Math.min(cols-1,Math.max(0,Math.floor(x/cellW)));
  for(let i=0;i<battle.n;i++) {
    if(!battle.alive[i])continue;
    const x=battle.x[i],y=battle.y[i];
    if(!Number.isFinite(x)||!Number.isFinite(y))continue;
    const cell=cells[index(x,y)];
    if(battle.team[i])cell.red++;else cell.blue++;
    const attack=Number(battle.attack?.[i])||0, flash=Number(battle.flash?.[i])||0;
    const large=battle.type[i]===4?1.3:0;
    cell.active+=Math.min(3,attack*4)+Math.min(3,flash*6)+large;
  }
  let effects=0,bursts=0;
  if(battle.fx?.a){
    const a=battle.fx.a;
    for(let i=0;i<battle.fx.n;i++){
      if(a.life?.[i]<=0)continue;
      if(!Number.isFinite(a.x[i])||!Number.isFinite(a.y[i]))continue;
      const impact=Number(a.kind?.[i])>=2?4:1;
      cells[index(a.x[i],a.y[i])].fx+=impact;
      effects++;if(impact>1)bursts++;
    }
  }
  if(battle.shots?.a){
    const a=battle.shots.a;
    for(let i=0;i<battle.shots.n;i++){
      const x=(Number(a.sx?.[i])||0)*.42+(Number(a.tx?.[i])||0)*.58;
      const y=(Number(a.sy?.[i])||0)*.42+(Number(a.ty?.[i])||0)*.58;
      cells[index(x,y)].projectiles++;
    }
  }
  let best=-Infinity,bestCol=0,bestRow=0;
  for(let row=0;row<rows;row++)for(let col=0;col<cols;col++){
    let blue=0,red=0,active=0,fx=0,shots=0;
    // A 3x3 neighborhood captures fighting along a tile boundary.
    for(let yy=Math.max(0,row-1);yy<=Math.min(rows-1,row+1);yy++)
      for(let xx=Math.max(0,col-1);xx<=Math.min(cols-1,col+1);xx++){
        const c=cells[yy*cols+xx],weight=xx===col&&yy===row?1:.38;
        blue+=c.blue*weight;red+=c.red*weight;
        active+=c.active*weight;fx+=c.fx*weight;shots+=c.projectiles*weight;
      }
    const clash=Math.sqrt(Math.max(0,blue*red));
    const score=clash*1.9+active*.75+fx*6+shots*2.5+
      Math.min(100,blue+red)*.07;
    if(score>best){best=score;bestCol=col;bestRow=row;}
  }
  const cluster={x:(bestCol+.5)*cellW,y:(bestRow+.5)*cellH};
  const recentHit=bounds.contact&&Number.isFinite(battle.hotX)&&Number.isFinite(battle.hotY);
  const blend=recentHit?(bursts? .83:.68):.12;
  const focus={x:Math.max(0,Math.min(4000,cluster.x*(1-blend)+bounds.hot.x*blend)),
    y:Math.max(0,Math.min(2600,cluster.y*(1-blend)+bounds.hot.y*blend))};
  return {
    focus,cluster,intensity:Math.min(100,Math.sqrt(Math.max(0,best))*4.2),
    impact:bursts,fx:effects,shots:battle.shots?.n||0,
    fighting:bounds.contact,counts:bounds.remaining
  };
}

// A shot is held for a meaningful real-time interval; changes in combat
// justify a cut, not a fixed timer. The previous shot and history are penalized.
function battleFilmChooseShot(bounds,interest,previous='establish',age=0,history=[]) {
  const phase=bounds.phase;
  if(phase==='opening')return 'establish';
  if(phase==='aftermath')return 'aftermath';
  const score={
    establish:phase==='approach'?34:phase==='ranged'?23:13,
    flank:phase==='approach'?47:phase==='ranged'?32:phase==='clash'?24:20,
    side:phase==='approach'?39:phase==='ranged'?35:phase==='clash'?43:36,
    projectile:phase==='ranged'?48:12,
    impact:phase==='clash'?48:phase==='finale'?47:13,
    ground:phase==='clash'?34:phase==='finale'?39:11,
    hero:phase==='finale'?52:phase==='clash'?20:8
  };
  const heat=interest.intensity||0;
  score.impact+=Math.min(24,heat*.3)+Math.min(18,interest.impact*6);
  score.projectile+=Math.min(35,(interest.shots||0)*1.3);
  score.ground+=Math.min(13,heat*.17);
  if(bounds.survivors<.22)score.hero+=15;
  if(bounds.separation>650)score.establish+=7;
  if(bounds.separation<170)score.impact+=8;
  for(const shot of Object.keys(score)){
    if(shot===previous)score[shot]-=12;
    const position=history.lastIndexOf(shot);
    if(position>=0)score[shot]-=Math.max(0,11-(history.length-1-position)*5);
  }
  // A different shot must be substantially more compelling before a cut.
  const minimum=previous==='hero'?7:previous==='impact'?5.5:6.5;
  const urgent=interest.impact>=3&&heat>25&&age>=4;
  if(age<minimum&&!urgent)return previous;
  const options=Object.entries(score).sort((a,b)=>b[1]-a[1]);
  const best=options.find(([shot])=>shot!==previous)||options[0];
  if(age<14&&!urgent&&score[previous]!==undefined&&best[1]<score[previous]+10)
    return previous;
  return best[0];
}

// Offset the subject to a safe third of the frame instead of always dead center.
// The two-dimensional offset is transformed into the camera's world-space right
// and vertical-screen axes. It never affects battle entity positions.
function battleFilmCompose(plan,aspect,focus,side=1) {
  if(!focus||!Number.isFinite(focus.x)||!Number.isFinite(focus.y))return plan;
  const yaw=plan.yaw,pitch=plan.pitch,dist=plan.distance;
  const right=[-Math.sin(yaw),Math.cos(yaw)];
  const up=[-Math.cos(yaw)*Math.sin(pitch),-Math.sin(yaw)*Math.sin(pitch)];
  const a=Math.max(.45,Math.min(2.5,aspect||1));
  const xShift=Math.min(370,dist*Math.tan(Math.PI/6)*a*.20)*Math.sign(side||1);
  const yShift=Math.min(165,dist*Math.tan(Math.PI/6)*.075);
  const target=[Math.max(0,Math.min(4000,focus.x-right[0]*xShift+up[0]*yShift)),
    Math.max(0,Math.min(2600,focus.y-right[1]*xShift+up[1]*yShift)),plan.target[2]];
  return {...plan,target};
}
