'use strict';

// Rigs face +X, with +Z up. Distances in the art are multiples of the unit's
// collision radius. Only the renderers use these clips and sampling rules.
const FIGURE_CLIPS = {};
let figureFrameCount = 0;
for (const [name, intervals] of [['idle',4], ['walk',10], ['attack',10], ['fall',6], ['channel',6]]) {
  FIGURE_CLIPS[name] = {first: figureFrameCount, intervals};
  figureFrameCount += intervals + 1;
}
// One full left/right cycle, in collision radii. The simulation and baked views
// sample the same sole contacts, including when an archer reverses direction.
const FIGURE_GAITS = [
  {stride:1.94, stance:.66, clearance:.28, sway:.10, arms:.26}, // dragging shuffle
  {stride:2.22, stance:.61, clearance:.33, sway:.06, arms:.22}, // shield march
  {stride:2.34, stance:.58, clearance:.31, sway:.05, arms:.08}, // shaft stays level
  {stride:2.12, stance:.56, clearance:.36, sway:.07, arms:.16}, // light skirmishing step
  {stride:1.85, stance:.69, clearance:.25, sway:.16, arms:.27}, // heavy tread
  {stride:2.02, stance:.64, clearance:.25, sway:.055, arms:.13} // measured staff walk
];
const FIGURE_WINDUP = [.20, .28, .30, .55, .57, .58];
const FIGURE_RECOVERY = [.26, .33, .32, .37, .63, .52];
const FIGURE_FALL_TIME = [.46, .58, .52, .48, .83, .62];
const FIGURE_IMPACT = .5;
function figureFrame(clip, t) {
  return FIGURE_CLIPS[clip].first + Math.min(1, Math.max(0, t)) * FIGURE_CLIPS[clip].intervals;
}
function figureTime(battle, alpha, aftermath) {
  return battle.winner === null ? Math.max(0, battle.time - (1-alpha)*DT) : battle.time + aftermath;
}
function figureHeading(b,i,alpha) {
  let delta=b.angle[i]-b.previousAngle[i];
  if(delta>Math.PI)delta-=TAU;
  else if(delta < -Math.PI)delta+=TAU;
  return b.previousAngle[i]+delta*alpha;
}
function sampleFigure(b, i, time, alpha) {
  const k = b.type[i];
  if (!b.alive[i]) {
    const age = time - b.fellAt[i];
    return age < FIGURE_FALL_TIME[k] ? figureFrame('fall', age / FIGURE_FALL_TIME[k]) : -1;
  }
  // A stable offset staggers neighbours without advancing either of the game's RNGs.
  const offset = (i * .61803398875) % 1;
  if (b.story?.channeling && b.story.mage === i) return figureFrame('channel', (time*.85 + offset) % 1);
  const sinceStrike = time - b.struckAt[i];
  if (sinceStrike < FIGURE_RECOVERY[k]) {
    return figureFrame('attack', FIGURE_IMPACT + (1-FIGURE_IMPACT)*sinceStrike/FIGURE_RECOVERY[k]);
  }
  const unit = TYPES[k], target = b.target[i];
  const cooldown = b.cool[i] + Math.max(0, b.time-time);
  if (b.winner === null && target >= 0 && b.alive[target] && cooldown < FIGURE_WINDUP[k]) {
    const dx = b.x[target]-b.x[i], dy = b.y[target]-b.y[i];
    const reach = unit.range + (unit.kind ? 0 : unit.r + TYPES[b.type[target]].r);
    const distance = Math.hypot(dx,dy);
    if (!unit.kind || distance > unit.range*.2) {
      const closing = ((b.velocityX[i]-b.velocityX[target])*dx + (b.velocityY[i]-b.velocityY[target])*dy) / (distance || 1);
      const contact = distance<=reach ? 0 : closing>0 ? (distance-reach)/closing : Infinity;
      const remaining = Math.max(0,cooldown,contact);
      if(remaining<FIGURE_WINDUP[k])return figureFrame('attack',FIGURE_IMPACT*(1-remaining/FIGURE_WINDUP[k]));
    }
  }
  const step = b.travel[i]-b.previousTravel[i];
  if (b.winner === null && Math.abs(step) > .10) {
    const distance = b.previousTravel[i]+alpha*step;
    const phase = offset + distance/(unit.r*FIGURE_GAITS[k].stride);
    return figureFrame('walk', phase-Math.floor(phase));
  }
  return figureFrame('idle', (time*(k === 4 ? .52 : .78) + offset) % 1);
}
const JOINT = {
  hips: 0, chest: 1, head: 2, cape: 3,
  rightArm: 4, rightForearm: 5, rightHand: 6, leftArm: 7, leftForearm: 8, leftHand: 9,
  rightThigh: 10, rightShin: 11, rightFoot: 12, leftThigh: 13, leftShin: 14, leftFoot: 15,
  weapon: 16, stringTop: 17, stringBottom: 18, arrow: 19,
  capeMid: 20, capeHem: 21, pennant: 22
};
const JOINT_COUNT = Object.keys(JOINT).length;
// Cloth sections share their hinge edges. Their poses are baked alongside the
// skeleton, so both the tactical atlas and the instanced renderer stay in sync.
const FIGURE_CAPE_LENGTH = [0,1.35,0,1.02,0,1.91];
const FIGURE_CAPE_SECTIONS = [.31,.34,.35];
const figureAdd = (a,b) => a.map((v,i) => v+b[i]);
const figureSub = (a,b) => a.map((v,i) => v-b[i]);
const figureScale = (a,s) => a.map(v => v*s);
const figureDot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const figureCross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
function figureUnit(a) { return figureScale(a, 1/(Math.hypot(...a)||1)); }
function figureBasis(x,y,z,p) {
  return [x[0],y[0],z[0],p[0], x[1],y[1],z[1],p[1], x[2],y[2],z[2],p[2]];
}
function figureRigid(p, pitch=0, roll=0, yaw=0) {
  const c=Math.cos(pitch), s=Math.sin(pitch), a=Math.cos(roll), b=Math.sin(roll);
  const u=Math.cos(yaw), v=Math.sin(yaw);
  return figureBasis([u*c,v*c,-s], [u*s*b-v*a,v*s*b+u*a,c*b], [u*s*a+v*b,v*s*a-u*b,c*a], p);
}
function figurePoint(m,p) {
  return [0,4,8].map(j=>m[j]*p[0]+m[j+1]*p[1]+m[j+2]*p[2]+m[j+3]);
}
function figureCompose(a,b) {
  const m = new Array(12);
  for (let r=0; r<12; r+=4) for (let c=0; c<4; c++) {
    m[r+c] = a[r]*b[c] + a[r+1]*b[4+c] + a[r+2]*b[8+c] + (c===3 ? a[r+3] : 0);
  }
  return m;
}
function figureSegment(a,b) {
  const axis = figureSub(b,a), up = figureUnit(axis);
  const side = Math.abs(up[1]) < .98 ? [0,1,0] : [1,0,0];
  const x = figureUnit(figureCross(side,up));
  return figureBasis(x,figureCross(up,x),axis,a);
}
// Two links meet at a knee or elbow in the plane of the supplied bend vector.
function figureLimb(out, first, a, b, bend, length) {
  const axis=figureSub(b,a), dir=figureUnit(axis);
  const normal=figureUnit(figureSub(bend,figureScale(dir,figureDot(dir,bend))));
  const height=Math.sqrt(Math.max(.004,length*length-figureDot(axis,axis)*.25));
  const joint=figureAdd(figureAdd(a,figureScale(axis,.5)),figureScale(normal,height));
  out[first]=figureSegment(a,joint);
  out[first+1]=figureSegment(joint,b);
}
// A grip is centred on its implement. Its +Z axis points towards the wrist,
// while +X follows the shaft. Keeping that wrist on the forearm plane avoids
// the old independent hand rotation that bent fingers away from the handle.
function figureGrip(center, shaft, shoulder, bend, size=1) {
  const x=figureUnit(shaft),towards=figureAdd(figureSub(shoulder,center),figureScale(bend,.35));
  let z=figureSub(towards,figureScale(x,figureDot(towards,x)));
  if(Math.hypot(...z)<.04)z=figureSub([0,0,-1],figureScale(x,-x[2]));
  if(Math.hypot(...z)<.04)z=[0,1,0];
  z=figureUnit(z);
  return {matrix:figureBasis(x,figureCross(z,x),z,center),wrist:figureAdd(center,figureScale(z,.20*size))};
}

// Each key holds the two hand locations relative to the hips, weapon elevation
// and sweep, and the torso lean and dip. Key 5 is the simulation's impact tick.
const FIGURE_ATTACK_KEYS = [
  // Zombie: loose, uneven arms, drawing back before a two-handed lunge.
  [[.72,-.48,.65, .95,.40,.84, 0,0,.36,-.08],
   [.25,-.94,.92, .41,.82,1.05, 0,0,.16,-.22],
   [1.16,-.30,1.06, 1.07,.43,.72, 0,0,.62,-.17],
   [1.08,-.16,.55, .92,.63,.65, 0,0,.47,-.20]],
  // Knight: high sword guard, transverse cut, shield held forward.
  [[.43,-.74,.55, .51,.67,.65, .94,-.20,.06,0],
   [-.09,-.83,1.39, .67,.52,.82, 1.98,-.71,-.12,-.12],
   [.88,-.35,.72, .36,.67,.67, .02,.70,.26,-.19],
   [.70,.02,.50, .33,.75,.63, -.24,.95,.21,-.14]],
  // Spearman: the forward hand guides the shaft and the back hand drives it.
  [[.00,-.64,.48, .68,-.23,.67, .22,.30,.08,0],
   [-.37,-.68,.54, .34,-.40,.58, .07,.19,-.09,-.16],
   [.32,-.40,.72, .96,-.16,.75, .025,.28,.32,-.21],
   [.25,-.46,.65, .91,-.21,.69, .06,.25,.24,-.18]],
  // Archer: draw to the cheek and release the string into the bow.
  [[.25,-.12,.68, .64,.36,.72, 0,-.18,.05,0],
   [-.04,-.32,1.12, .96,.26,1.05, 0,-.12,-.09,-.06],
   [-.26,-.48,1.12, .98,.25,1.03, 0,-.12,-.13,-.06],
   [-.36,-.57,1.02, .82,.32,.89, .08,-.15,-.06,-.03]],
  // Giant: shoulder the stone mallet, lift overhead, then sink into the blow.
  [[.45,-.86,.64, .46,.87,.25, .85,-.22,.13,0],
   [-.09,-.84,1.54, .25,.62,1.17, 1.98,-.28,-.28,-.12],
   [1.03,-.52,.27, .78,.67,.24, 0,.04,.49,-.34],
   [.91,-.51,.22, .64,.77,.18, -.06,.08,.39,-.30]],
  // Mage: gather the light at the shoulder, then extend staff and open palm.
  [[.35,-.65,.55, .37,.60,.48, 1.38,-.21,.02,0],
   [.08,-.70,1.19, .48,.52,.99, 1.76,-.18,-.13,-.07],
   [.92,-.40,.92, .84,.41,.81, .32,.03,.23,-.10],
   [.80,-.50,.77, .63,.60,.68, .55,-.03,.15,-.06]]
];
function figureAttackKey(k,t) {
  const keys=FIGURE_ATTACK_KEYS[k];
  const stops=[0,.32,FIGURE_IMPACT,.66,1];
  let n=0;
  while (n<3 && t>stops[n+1]) n++;
  let f=(t-stops[n])/(stops[n+1]-stops[n]);
  f=f*f*(3-2*f);
  return keys[n].map((v,j)=>v+(keys[(n+1)%4][j]-v)*f);
}
const FIGURE_BOW_TIPS = [[-.38,-.36,1.02],[-.38,.36,-1.02]];
function figureWalkingFoot(gait,phase,drag) {
  const stance=gait.stance+(drag?.07:0);
  const reach=gait.stride*stance;
  if(phase<=stance)return {x:reach/2-gait.stride*phase,z:0,pitch:0};
  const swing=(phase-stance)/(1-stance), lift=Math.sin(Math.PI*swing);
  const clearance=gait.clearance*(drag?.36:1);
  return {x:reach*(swing*swing*(3-2*swing)-.5),
    z:lift*lift*clearance,pitch:Math.min(.24,clearance/.94)*Math.sin(2*Math.PI*swing)*lift};
}
function figurePose(k,clip,t) {
  // The zombie preview stands with relaxed hands like the art sheet. Keep all
  // moving poses and their timing separate from this idle-only silhouette.
  const key = clip==='attack' ? figureAttackKey(k,t) :
    (k===0&&clip==='idle' ? [.30,-.660,.090, .32,.665,.135, 0,0,.25,-.08] : FIGURE_ATTACK_KEYS[k][0]);
  const walk=clip==='walk', channel=clip==='channel', fall=clip==='fall'?t:0;
  const gait=FIGURE_GAITS[k], wave=Math.sin(TAU*t);
  const swing=walk?wave:0, transfer=walk?Math.cos(TAU*t):0, bounce=transfer*transfer;
  const breath=clip==='idle'||channel ? Math.sin(TAU*t) : 0;
  const broad=k===4?1.31:k===0?.84:1, hipHeight=k===4?1.12:k===0?1.10:1.25;
  const stepWidth=k===4?.44:.31;
  const shoulder=.56*broad, sway=-gait.sway*transfer;
  const hipZ=hipHeight+key[9]+bounce*(k===4?.078:.095)+breath*.024-.25*fall;
  const hips=figureRigid([0,sway,hipZ],0,-transfer*.045,-swing*.04);
  const chest=figureRigid([0,sway,hipZ],key[8]+bounce*.045+breath*.025,
    -(k===4?.095:.045)*transfer, .077*swing + (clip==='attack'?Math.sin(t*Math.PI)*key[7]*.27:0));
  const p = new Array(JOINT_COUNT);
  p[JOINT.hips]=hips;
  p[JOINT.chest]=chest;
  p[JOINT.head]=figureCompose(chest,figureRigid([k===0?.19:.035,0,k===4?1.12:1.10],
    -key[8]*.56-breath*.04,k===0?.15:0,-swing*.06));
  const clothImpulse=clip==='attack'?Math.sin(Math.PI*t)**2:0;
  const clothWave=TAU*t,clothEnergy=walk?.11:channel?.065:.035+clothImpulse*.085;
  p[JOINT.cape]=figureCompose(chest,figureRigid([-.40,0,.96],
    .13+bounce*.065-(key[8]-FIGURE_ATTACK_KEYS[k][0][8])*.45+clothEnergy*Math.sin(clothWave-.35),0,0));
  const clothLength=FIGURE_CAPE_LENGTH[k]||1;
  p[JOINT.capeMid]=figureCompose(p[JOINT.cape],figureRigid([0,0,-clothLength*FIGURE_CAPE_SECTIONS[0]],
    .035+clothEnergy*1.30*Math.sin(clothWave-1.05)+clothImpulse*.11));
  p[JOINT.capeHem]=figureCompose(p[JOINT.capeMid],figureRigid([0,0,-clothLength*FIGURE_CAPE_SECTIONS[1]],
    -.035+clothEnergy*1.65*Math.sin(clothWave-1.80)-clothImpulse*.075));
  const hands=[];
  const elevation=key[6]+(walk?swing*.09:0)+(channel?.12+breath*.12:0);
  const weaponAt=point=>figureRigid(point,-elevation,k===3?-.12:0,key[7]+swing*.035);
  for (let side=0;side<2;side++) {
    const sign=side?1:-1, j=side*3, leg=JOINT.rightThigh+j;
    const foot=walk?figureWalkingFoot(gait,(t+.32+side*.5)%1,k===0&&!side):{x:0,z:0,pitch:0};
    const ankle=[(side?.08:-.08)+foot.x,sign*stepWidth,foot.z+.19];
    p[leg+2]=figureRigid(ankle,foot.pitch,0,sign*.06);
    figureLimb(p,leg,figurePoint(hips,[0,sign*stepWidth,0]),ankle,[1,sign*.17,0],hipHeight*.48);
    const hand=[key[j],key[j+1],key[j+2]];
    if(walk) {
      const reach=foot.x/(gait.stride*gait.stance*.5);
      hand[0]-=reach*gait.arms;
      hand[2]+=bounce*.04-reach*(k===0?.17:.085);
    }
    if(channel) {
      hand[0]+=.19+breath*.10;
      hand[2]+=(side?.65:.50)+breath*.13;
    }
    hands[side]=figurePoint(chest,hand);
    if(k===2&&side)hands[side]=figurePoint(weaponAt(hands[0]),[Math.max(.62,key[3]-key[0]),0,0]);
  }
  const grip=k===3?hands[1]:hands[0];
  p[JOINT.weapon]=weaponAt(grip);
  p[JOINT.pennant]=figureCompose(p[JOINT.weapon],figureRigid([2.58,0,0],0,
    .08+Math.sin(clothWave-.65)*(walk?.30:.17)+clothImpulse*.28));
  p[JOINT.arrow]=p[JOINT.stringTop]=p[JOINT.stringBottom]=p[JOINT.weapon];
  if (k===3) {
    const bow=p[JOINT.weapon], neutral=figurePoint(bow,[-.38,0,0]);
    const pulling=clip==='attack'&&t<FIGURE_IMPACT;
    let draw=pulling?Math.min(1,t/.27):0;
    draw=draw*draw*(3-2*draw);
    const nock=figureAdd(neutral,figureScale(figureSub(hands[0],neutral),draw));
    // Before release the string is always between the drawing fingers. The
    // right arm reaches the resting string first, then draws it to the cheek.
    if(pulling||clip==='idle'||walk)hands[0]=nock;
    if(clip==='attack'&&t>=.82) {
      let returnToString=(t-.82)/.18;returnToString=returnToString*returnToString*(3-2*returnToString);
      hands[0]=figureAdd(hands[0],figureScale(figureSub(nock,hands[0]),returnToString));
    }
    p[JOINT.stringTop]=figureSegment(nock,figurePoint(bow,FIGURE_BOW_TIPS[0]));
    p[JOINT.stringBottom]=figureSegment(nock,figurePoint(bow,FIGURE_BOW_TIPS[1]));
    const forward=figureUnit(figureSub(figurePoint(bow,[.20,0,0]),nock));
    const side=figureUnit(figureCross([0,0,1],forward));
    p[JOINT.arrow]=figureBasis(forward,side,figureCross(forward,side),nock);
    if(clip==='fall'||(clip==='attack'&&t>=FIGURE_IMPACT&&t<.91)) {
      p[JOINT.arrow]=figureBasis([0,0,0],[0,0,0],[0,0,0],nock);
    }
  }
  for(let side=0;side<2;side++) {
    const sign=side?1:-1,arm=JOINT.rightArm+side*3;
    const root=figurePoint(chest,[-.01,sign*shoulder,.94]),bend=[-.50,sign*.70,-.78];
    const grips=(k!==0&&!side)||(k===2&&side)||(k===3&&side);
    if(grips) {
      const axis=figureSub(figurePoint(p[JOINT.weapon],k===3?[0,-.32,.95]:[1,0,0]),grip);
      const hand=figureGrip(hands[side],axis,root,bend,k===4?1.30:1);
      p[arm+2]=hand.matrix;
      figureLimb(p,arm,root,hand.wrist,bend,k===4?.72:.57);
    } else {
      const toward=figureUnit(figureSub(root,hands[side]));
      const wrist=figureAdd(hands[side],figureScale(toward,k===4?.16:.11));
      figureLimb(p,arm,root,wrist,bend,k===4?.72:.57);
      // An open hand continues the forearm rather than rotating in isolation.
      const elbow=figurePoint(p[arm+1],[0,0,0]);
      const x=figureUnit(figureSub(hands[side],elbow));
      let y=figureCross([0,0,1],x);
      if(Math.hypot(...y)<.04)y=[0,1,0];
      y=figureUnit(y);
      p[arm+2]=figureBasis(x,y,figureCross(x,y),hands[side]);
      // A shield has its own steady guard plane; its leather grip still meets
      // the wrist at the same point throughout a sword cut.
      if(k===1&&side)p[arm+2]=figureRigid(hands[side],key[8]-.10,0,.06);
    }
  }
  if(fall) {
    const f=fall*fall*(3-2*fall);
    const root=figureRigid([-.32*f,0,.42*f-Math.max(0,(fall-.70)/.30)*.88],
      -1.47*f,(k%2?1:-1)*.28*f);
    for(let j=0;j<p.length;j++)p[j]=figureCompose(root,p[j]);
  }
  return p;
}
function figurePoseTable(k) {
  const table=[];
  for(const [clip,{intervals}] of Object.entries(FIGURE_CLIPS)) {
    for(let i=0;i<=intervals;i++)table.push(figurePose(k,clip,i/intervals));
  }
  return table;
}

// The simulation still launches and lands at its original coordinates. The
// painted arrow and flame leave the animated bow / crystal tip and converge
// on that trajectory as the projectile approaches its destination.
const FIGURE_RELEASE = [null,...[3,5].map(k=>{
  const grip=figurePose(k,'attack',FIGURE_IMPACT)[JOINT.weapon];
  return figureScale(figurePoint(grip,k===3?[-.38,0,0]:[2.01,0,.02]),TYPES[k].r);
})];
