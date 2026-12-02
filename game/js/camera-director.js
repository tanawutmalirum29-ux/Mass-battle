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
function battleFilmBounds(battle) {
  let x0=4000,y0=2600,x1=0,y1=0,alive=0;
  const teams=[{x:0,y:0,n:0},{x:0,y:0,n:0}];
  for(let i=0;i<battle.n;i++){
    if(!battle.alive[i])continue;
    const x=battle.x[i],y=battle.y[i],t=battle.team[i],r=20;
    if(!Number.isFinite(x)||!Number.isFinite(y))continue;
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
  return {x0,x1,y0,y1,width,height,center,teams,separation,hot,contact,shots,remaining,survivors,phase};
}
function battleFilmDistance(bounds,aspect,coverage=.88) {
  const a=Math.max(.34,Math.min(3.2,aspect||1.6));
  const vertical=Math.tan(Math.PI/6),horizontal=vertical*a;
  // Fit a bounding circle inside the smaller perspective FOV.
  const radius=Math.hypot(bounds.width,bounds.height)*.52+38;
  return Math.max(280,Math.min(9600,radius/Math.max(.13,Math.min(vertical,horizontal)*Math.max(.4,coverage))));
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
function battleFilmPlan(bounds,aspect,shot,battle,hero=-1) {
  const fit=battleFilmDistance(bounds,aspect);
  const center=bounds.center,hot=bounds.hot;
  let target=[center.x,center.y,18],yaw=-.85,pitch=.76,distance=fit;
  switch(shot) {
    case 'establish':
    case 'aftermath':
      yaw=-.68;pitch=1.21;distance=fit*(shot==='aftermath'?1.1:1.02);target=[center.x,center.y,15];break;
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
