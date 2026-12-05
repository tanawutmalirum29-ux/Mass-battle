'use strict';

// Bespoke actors for the film. Every silhouette is built in metres, facing +X.
// Animation reads the authored timeline; drawing never mutates story state.
const STORY_ACTOR_PALETTES = Object.freeze({
  king: {cloth:'#314e79',dark:'#1b2e50',trim:'#e8c46c',hair:'#5b3d2b',skin:'#dca47c'},
  queen: {cloth:'#458c85',dark:'#23534f',trim:'#f0d38b',hair:'#382725',skin:'#d9a181'},
  commander: {cloth:'#315d89',dark:'#20384f',trim:'#deb45a',hair:'#493224',skin:'#c48f6b'},
  enemyCommander: {cloth:'#a35342',dark:'#582e30',trim:'#d5af70',hair:'#38302b',skin:'#ba886a'},
  scout: {cloth:'#6d8a65',dark:'#3b5142',trim:'#c8b88b',hair:'#4e3022',skin:'#dfae84'},
  engineer: {cloth:'#bb8757',dark:'#69503c',trim:'#dfc89a',hair:'#493b32',skin:'#bf8b64'},
  healer: {cloth:'#ded8b7',dark:'#808b76',trim:'#5c8a79',hair:'#5c4533',skin:'#ce9774'},
  mother: {cloth:'#9a637b',dark:'#523d52',trim:'#d4b7a0',hair:'#392c29',skin:'#d39a77'},
  child: {cloth:'#d0a34d',dark:'#7c6442',trim:'#eddaab',hair:'#4b3024',skin:'#e0ad87'},
  soldier: {cloth:'#467497',dark:'#2b4052',trim:'#baa97a',hair:'#4a352b',skin:'#cc9977'},
  guard: {cloth:'#315b7b',dark:'#253c4f',trim:'#c7ad72',hair:'#4f3a2a',skin:'#c8946f'},
  civilian: {cloth:'#7e9176',dark:'#495949',trim:'#c9bc92',hair:'#4f3b2a',skin:'#c89675'},
  merchant: {cloth:'#aa734f',dark:'#604738',trim:'#e0c491',hair:'#4b352a',skin:'#c48b65'},
  archer: {cloth:'#5f7b70',dark:'#374c47',trim:'#cab98a',hair:'#49352b',skin:'#d3a17c'}
});

function storyActorHash(value) {
  let hash=2166136261;
  for(const letter of String(value))hash=Math.imul(hash^letter.charCodeAt(0),16777619);
  return (hash>>>0)/4294967296;
}
function storyActorMix(a,b,t){return a.map((v,i)=>v+(b[i]-v)*t);}
function storyActorClamp(v,min,max){return Math.max(min,Math.min(max,v));}
function storyActorEase(v){v=storyActorClamp(v,0,1);return v*v*(3-2*v);}
function storyActorUnit(v){const d=Math.hypot(...v)||1;return v.map(n=>n/d);}
function storyActorCross(a,b){return [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];}
function storyActorAdd(a,b){return a.map((v,i)=>v+b[i]);}
function storyActorScale(a,s){return a.map(v=>v*s);}
function storyActorReach(shoulder,hand,reach=.683){
  const delta=hand.map((v,i)=>v-shoulder[i]),distance=Math.hypot(...delta);
  return distance>reach?storyActorAdd(shoulder,storyActorScale(delta,reach/distance)):hand;
}

// Two-link IK keeps knees and elbows bent between their actual attachment points.
function storyActorJoint(a,b,lengthA,lengthB,bend) {
  const delta=b.map((v,i)=>v-a[i]);
  const measured=Math.hypot(...delta);
  const distance=storyActorClamp(measured,Math.abs(lengthA-lengthB)+.00001,lengthA+lengthB-.00001);
  const direction=measured>.00001?storyActorScale(delta,1/measured):[0,0,-1];
  const projection=direction.reduce((sum,v,i)=>sum+v*bend[i],0);
  let tangent=bend.map((v,i)=>v-direction[i]*projection);
  if(Math.hypot(...tangent)<.0001){
    const reference=Math.abs(direction[2])<.8?[0,0,1]:[1,0,0];
    tangent=storyActorCross(direction,reference);
  }
  tangent=storyActorUnit(tangent);
  const along=(lengthA*lengthA-lengthB*lengthB+distance*distance)/(2*distance);
  const height=Math.sqrt(Math.max(0,lengthA*lengthA-along*along));
  return a.map((v,i)=>v+direction[i]*along+tangent[i]*height);
}

// The contact mark is the palm centre. Solve a forearm plus half a hand,
// then put the wrist on that same axis: the wrist cannot kink independently.
function storyActorArm(shoulder,hand,side) {
  const sign=side?1:-1;
  const lowered=hand[2]<shoulder[2]-.53&&Math.abs(hand[1]-shoulder[1])<.17;
  const elbow=storyActorJoint(shoulder,hand,.32,.37,lowered?[-.36,sign*.13,-.88]:[-.24,sign*.30,-.88]);
  const forward=storyActorUnit(hand.map((v,i)=>v-elbow[i]));
  const wrist=storyActorAdd(hand,storyActorScale(forward,-.055));
  let palm=[0,-sign,.16];
  const projection=palm.reduce((sum,v,i)=>sum+v*forward[i],0);
  palm=palm.map((v,i)=>v-forward[i]*projection);
  if(Math.hypot(...palm)<.001)palm=storyActorCross(forward,[1,0,0]);
  palm=storyActorUnit(palm);
  const thumb=storyActorScale(storyActorUnit(storyActorCross(palm,forward)),sign);
  return {elbow,wrist,forward,palm,thumb};
}

// Stateless secondary motion: all free edges use the film clock, with the
// attachment edge exactly fixed. Scrubbing backwards gives the identical fold.
function storyActorFabric(pose,time,across,drop) {
  const free=drop*drop,phase=pose.phase-drop*1.65;
  const wind=Math.sin(time*.93+pose.offset*.31)*.58+Math.sin(time*1.71+pose.offset)*.27;
  const ripple=Math.sin(time*3.05-drop*4.4+across*2.8+pose.offset);
  return [free*(-.025*wind-.016*ripple-pose.weight*(.065+.031*Math.cos(phase))),
    free*(.035*wind+.014*ripple-pose.weight*.026*Math.sin(phase)),
    free*(.010*ripple+.012*pose.weight*Math.sin(phase+.4))];
}

function storyActorHandSide(actor,partner,localY) {
  if(actor.handSide===0||actor.handSide===1)return actor.handSide;
  if(actor.id==='scout'&&partner.role==='child')return 0;
  if(actor.role==='child'&&partner.id==='scout')return 1;
  if(actor.bandaged&&partner.role==='healer')return 0;
  if(actor.role==='healer'&&partner.bandaged)return 1;
  return localY<0?0:1;
}

function storyActorHoldHands(actor,pose,time) {
  const partner=actor.handTarget;
  const weight=storyActorClamp(Number.isFinite(actor.handholdWeight)?actor.handholdWeight:1,0,1);
  if(!partner||weight===0)return;
  const size=person=>Number.isFinite(person.scale)&&person.scale>0?person.scale:person.role==='child'?.62:1;
  const ownScale=size(actor),otherScale=size(partner),direction=Number(actor.heading)||0,c=Math.cos(direction),s=Math.sin(direction);
  const midX=(actor.x+partner.x)*.5,midY=(actor.y+partner.y)*.5;
  const handY=(-s*(midX-actor.x)+c*(midY-actor.y))/ownScale;
  const side=storyActorHandSide(actor,partner,handY);
  const otherHeading=Number(partner.heading)||0,oc=Math.cos(otherHeading),os=Math.sin(otherHeading);
  const otherY=(-os*(midX-partner.x)+oc*(midY-partner.y))/otherScale;
  const otherSide=storyActorHandSide(partner,actor,otherY);
  // The other ungripped pose contains the same posture blend used by its own
  // draw call. Removing handTarget prevents recursive contact resolution.
  const otherPose=storyActorPose({...partner,handTarget:null},time);
  const worldShoulder=(person,local,scale,co,si)=>[person.x+(local[0]*co-local[1]*si)*scale,
    person.y+(local[0]*si+local[1]*co)*scale,(Number(person.z)||0)+local[2]*scale];
  const shoulders=[worldShoulder(actor,pose.shoulders[side],ownScale,c,s),worldShoulder(partner,otherPose.shoulders[otherSide],otherScale,oc,os)];
  let lower=-Infinity,upper=Infinity;
  for(let i=0;i<2;i++){
    const shoulder=shoulders[i],reach=.683*(i?otherScale:ownScale);
    const square=reach*reach-(midX-shoulder[0])**2-(midY-shoulder[1])**2;
    if(square<0){lower=Infinity;break;}
    const rise=Math.sqrt(square);lower=Math.max(lower,shoulder[2]-rise);upper=Math.min(upper,shoulder[2]+rise);
  }
  let handZ=Math.max(Number(actor.z)||0,Number(partner.z)||0)+1.45*Math.min(ownScale,otherScale);
  // A small shared lift during a turn lets the adult reach without stretching
  // and keeps the child's hand inside its own arm span. Both solve one point.
  if(lower<=upper)handZ=storyActorClamp(handZ,lower,upper);
  const target=[(c*(midX-actor.x)+s*(midY-actor.y))/ownScale,handY,(handZ-(Number(actor.z)||0))/ownScale];
  pose.hands[side]=storyActorMix(pose.hands[side],target,weight);
}

function storyActorPose(actor,time) {
  const action=actor.action||'idle',age=Math.max(0,Number(actor.actionTime)||0);
  const identity=String(actor.id||actor.role||'person'),personality=storyMotionHash(identity);
  const offset=personality*Math.PI*2;
  const movement=actor.moving??(Number(actor.speed)>.03||action==='walk'||action==='run');
  const track=movement?actor.footwork:null,style=track?.style||storyGaitStyle(actor),gait=STORY_GAITS[style];
  const running=movement&&style==='run',weight=movement?(track?.weight??1):0;
  const backward=actor.backpedal===true||actor.backward===true;
  const stride=actor.stride||gait.step*2;
  const travel=Number.isFinite(actor.travel)?actor.travel:age*(running?3.1:1.28);
  const bodyScale=Number.isFinite(actor.scale)&&actor.scale>0?actor.scale:(actor.role==='child'?.62:1);
  const cycle=(actor.gaitCycles??travel/stride)/bodyScale;
  const phase=track?.phase??cycle*Math.PI*2;
  const relaxed=style==='walk'||style==='child'||style==='escort';
  const rest=(1-weight)*(['idle','walk','talk','wave'].includes(action)&&relaxed?1:0);
  const breath=Math.sin(time*(1.30+personality*.37)+offset)*.006;
  const settling=storyMotionDrift(identity,time,4.4+personality*2.4,'weight')*.026*rest;
  const transfer=Math.sin(phase)*weight;
  // A little lag in the free arms keeps the torso from moving like a single
  // rigid lever. The legs still read their exact world-space contact plan.
  const armPhase=phase+(relaxed?(personality-.5)*.14:0);
  const armsBeat=(Math.cos(armPhase)+(relaxed?.055*Math.sin(armPhase*2+offset):0))*weight;
  let hipHeight=.96+breath*(1-weight)+weight*(gait.bob*Math.sin(phase)**2-(style==='carry'||style==='retreat'?.035:.012));
  let lean=gait.lean*weight+rest*storyMotionDrift(identity,time,5.9,'posture')*.012,dip=0;
  const feet=track?track.feet.map(p=>p.slice()):[];
  const footPitch=track?track.pitch.slice():[0,0],footYaw=track?track.yaw.slice():[0,0];
  for(let side=0;!track&&side<2;side++){
    const p=((cycle+side*.5)%1+1)%1;
    const stance=style==='limp'?(side?.71:.50):running?.43:.62;
    let x=0,z=.10;
    if(movement){
      if(p<stance)x=stride*stance*.5-p*stride;
      else {
        const u=(p-stance)/(1-stance),arc=Math.sin(u*Math.PI);
        x=(storyActorEase(u)-.5)*stride*stance;z+=arc*arc*gait.lift;
        footPitch[side]=-Math.min(.31,gait.lift/.43)*Math.sin(u*2*Math.PI)*arc*(backward?-1:1);
      }
    }
    feet.push([backward?-x:x,(side?1:-1)*(movement?gait.width:storyRestWidth(actor.role)),z]);
  }
  const sway=transfer*gait.sway+(style==='limp'?.034*weight:0)+settling;
  if(movement){
    // Let the hips settle into a long contact instead of stretching the shin.
    for(let side=0;side<2;side++){
      const [x,y,z]=feet[side],dy=y-sway-(side?.145:-.145);
      hipHeight=Math.min(hipHeight,z+Math.sqrt(Math.max(0,.912**2-x*x-dy*dy)));
    }
  }
  if(action==='kneel'&&!movement){
    hipHeight=.54;lean=.15;feet[0]=[-.34,-.15,.10];feet[1]=[.30,.17,.10];
  }
  if(action==='work'&&!movement){hipHeight=.86;lean=.20;feet[0][0]=-.12;feet[1][0]=.20;}
  if(action==='pull'){lean=-.17;if(!movement){feet[0][0]=-.20;feet[1][0]=.24;}}
  if(action==='bow'&&!movement){lean=.26*Math.sin(Math.min(1,age/1.6)*Math.PI/2);dip=.10;}
  let lift=1,reach=0;
  if(action==='pickup'||action==='setdown'){
    const p=storyActorClamp(age/2,0,1),progress=action==='pickup'?p:1-p;
    reach=storyActorEase(progress/.45);
    lift=storyActorEase((progress-.45)/.55);
    const crouch=reach*(1-lift);
    hipHeight-=crouch*.52;lean+=crouch*.26;dip+=crouch*.08;
  }
  if(action==='inspect'){hipHeight-=.19;lean+=.24;dip+=.07;}
  const hip=[0,sway,hipHeight],shoulderZ=hipHeight+(actor.role==='child'?.52:.57)-dip;
  const cargo=[.44,0,.31+lift*(hipHeight+.18-.31)];
  const twist=armsBeat*(style==='carry'?.011:running?.083:.034)+settling*.12;
  const span=actor.role==='child'?.215:actor.role==='scout'||actor.role==='healer'?.256:
    ['soldier','guard','enemy','commander','enemy-commander'].includes(actor.role)?.305:.278;
  const roll=transfer*(style==='limp'?.045:.018)+settling*.24;
  const shoulders=[[lean+twist,-span+sway,shoulderZ-roll],[lean-twist,span+sway,shoulderZ+roll]];
  const hands=[[lean+.015,-span-.035+sway,hipHeight-.105],[lean+.015,span+.035+sway,hipHeight-.105]];
  let headPitch=(action==='bow'?.32:action==='work'?.20:action==='kneel'?.16:0)+weight*(style==='limp'?.12:running?-.07:0);
  let headYaw=relaxed?storyMotionDrift(identity,time,3.8+personality*2,'attention')*(movement?.035:.11):0;
  const gaze=actor.gazeTarget||actor.lookAt;
  const gazePoint=Array.isArray(gaze)?gaze:gaze&&Number.isFinite(gaze.x)&&Number.isFinite(gaze.y)?[gaze.x,gaze.y,gaze.z]:null;
  if(gazePoint){
    const target=Math.atan2(gazePoint[1]-(Number(actor.y)||0),gazePoint[0]-(Number(actor.x)||0))-(Number(actor.heading)||0);
    headYaw=storyActorClamp(Math.atan2(Math.sin(target),Math.cos(target)),-.68,.68);
  }
  headPitch+=rest*storyMotionDrift(identity,time,4.8,'nod')*.024;
  if(movement){
    for(let side=0;side<2;side++){
      const swing=(side?-1:1)*armsBeat*(backward?-1:1);
      const armSize=relaxed?.91+storyMotionHash(identity+':arm:'+side)*.17:1;
      hands[side]=[lean-.02+swing*gait.arms*armSize,sway+(side?1:-1)*(span+.047),hipHeight-.10+weight*(running?.365:style==='march'?.06:.015)+Math.max(0,swing)*.028];
    }
  }else if(rest){
    for(let side=0;side<2;side++){
      hands[side][0]+=(.015+storyMotionHash(identity+':rest:'+side)*.035)*rest;
      hands[side][2]+=settling*(side?-.35:.35);
    }
  }
  // The injured arm remains protected when a limp comes to rest; otherwise
  // ending the walking cue would make it drop abruptly before the next pose.
  if(style==='limp')hands[0]=[lean+.15,-.17,hipHeight+.31];
  const gesture=Math.sin(age*(1.8+personality*.4)+offset);
  if(action==='talk'||actor.speaking){
    // Short phrases have a gesture, a release and a listening pause. A fixed
    // raised hand with the same sine on every citizen reads as a crowd loop.
    const period=3.5+personality*1.8,beat=((age+personality*period)%period)/period;
    const phrase=storyActorEase((beat-.06)/.17)*(1-storyActorEase((beat-.60)/.24));
    const hand=[lean+.27+gesture*.05,-.34,hipHeight+.30+Math.sin(age*2.3+offset)*.045];
    hands[0]=storyActorMix(hands[0],hand,phrase);
    headPitch+=Math.sin(age*(1.9+personality*.3)+offset)*.033*phrase;
  }
  if(action==='point'){
    hands[0]=[lean+.65,-.29,shoulderZ+.02];
    hands[1]=[lean+.08,.32,hipHeight+.17];
  }
  if(action==='wave'){
    const period=4.1+personality*1.3,beat=((age+personality*.65)%period)/period;
    const greeting=storyActorEase(beat/.13)*(1-storyActorEase((beat-.65)/.24));
    hands[0]=storyActorMix(hands[0],[lean+.10,-.48+Math.sin(age*(4.3+personality*.6)+offset)*.085,shoulderZ+.45],greeting);
  }
  if(action==='kneel'&&!movement){
    hands[0]=[.51,-.20,.54+Math.sin(age*2.1)*.025];hands[1]=[.47,.19,.48];
  }
  if(action==='carry'||actor.heldItem==='sack'||actor.heldItem==='box'){
    const contact=action==='pickup'||action==='setdown'?reach:1;
    hands[0]=storyActorMix(hands[0],[cargo[0],-.24,cargo[2]+.02],contact);
    hands[1]=storyActorMix(hands[1],[cargo[0],.24,cargo[2]+.02],contact);
  }
  if(action==='inspect'){hands[0]=[.48,-.12,.64];hands[1]=[.43,.18,.68];headPitch=.32;}
  if(action==='pull'){
    const force=Math.sin(age*3)*.04;
    hands[0]=[.64+force,-.16,hipHeight+.27];hands[1]=[.64+force,.16,hipHeight+.27];
  }
  if(action==='work'){
    const stroke=(Math.sin(age*5)+1)/2;
    const workHeight=movement?hipHeight+.12:.72;
    hands[0]=[.42,-.18,workHeight+stroke*.30];hands[1]=[.49,.18,workHeight-.04];
  }
  if(action==='shield'){
    hands[1]=storyActorMix(hands[1],[lean+.50,.28,hipHeight+.33],actor.gear?.shield??1);
    hands[0]=storyActorMix(hands[0],[lean+.13,-.36,hipHeight+.37],actor.gear?.sword??1);
  }
  if(action==='attack'){
    // Anticipation -> contact -> recovery: weight transfer accompanies the arm.
    const p=(age%1.25)/1.25;
    const swing=p<.4?storyActorEase(p/.4):p<.61?1-storyActorEase((p-.4)/.21):storyActorEase((p-.61)/.39)*.15;
    hands[0]=[lean+.19+(1-swing)*.68,-.33,hipHeight+.33+swing*.85];
    hands[1]=[lean+.36,.36,hipHeight+.28];
    headPitch=-.04;if(!movement){feet[0][0]=-.20;feet[1][0]=.23;}
  }
  for(let side=0;side<2;side++)hands[side]=storyActorReach(shoulders[side],hands[side]);
  const result={hip,feet,footPitch,footYaw,lean,shoulderZ,shoulders,hands,cargo,headPitch,headYaw,movement,running,phase,weight,action,age,offset};
  if(actor.previousAction&&actor.previousAction!==action&&age<.28){
    const previous=storyActorPose({...actor,action:actor.previousAction,
      actionTime:(Number(actor.previousActionTime)||0)+age,previousAction:null,handTarget:null},time);
    const blend=storyActorEase(age/.28);
    result.hip=storyActorMix(previous.hip,result.hip,blend);
    for(const key of ['feet','shoulders','hands'])result[key]=result[key].map((p,i)=>storyActorMix(previous[key][i],p,blend));
    for(const key of ['lean','shoulderZ','headPitch','headYaw'])result[key]=previous[key]+(result[key]-previous[key])*blend;
  }
  storyActorHoldHands(actor,result,time);
  return result;
}

// The same bag sits on the ground and in the actor's hands across each handoff.
function drawStorySupplyBag(mesh,center,scale=1) {
  const [x,y,z]=center,at=h=>[x,y,z+h*scale];
  const sections=[[-.30,.13],[-.22,.25],[.01,.29],[.22,.21],[.27,.075],[.34,.10]];
  for(let i=1;i<sections.length;i++){
    const [a,r]=sections[i-1],[b,s]=sections[i];
    mesh.cylinder(at(a),at(b),r*scale,i===4?'#94704c':'#cdb183',7,s*scale);
  }
}

function storyGearPose(actor,pose) {
  const drawn=pose.action==='shield'||pose.action==='attack'?1:0;
  const {sword,shield}=actor.gear || {sword:drawn,shield:drawn};
  const mouth=[.02,-.31,pose.hip[2]+.10],end=[-.31,-.35,pose.hip[2]-.53];
  const axis=storyActorUnit(end.map((v,i)=>v-mouth[i]));
  const extraction=storyActorEase((sword-.18)/.49),swing=storyActorEase((sword-.67)/.33);
  const handle=storyActorMix(storyActorAdd(mouth,storyActorScale(axis,-(.04+.68*extraction))),pose.hands[0],swing);
  const bladeDirection=storyActorUnit(storyActorMix(axis,pose.action==='attack'?[.8,0,.6]:[.25,0,-.97],swing));
  pose.hands[0]=storyActorMix(pose.hands[0],handle,storyActorEase(sword/.18));

  const angle=(1-shield)*Math.PI,arc=Math.sin(angle),normal=[Math.cos(angle),arc,0];
  const cloak=actor.role==='commander'||actor.role==='enemy-commander';
  const parked=[pose.lean*.75-(cloak?.32:.15),0,pose.shoulderZ-.25];
  const grip=storyActorMix(parked,pose.hands[1],shield);
  grip[1]+=.52*arc;grip[2]+=.21*arc;
  pose.hands[1]=storyActorMix(pose.hands[1],grip,storyActorEase(shield/.20));
  return {mouth,end,handle,axis:bladeDirection,length:.72*extraction,shield,
    center:storyActorAdd(grip,storyActorScale(normal,.065+.055*shield)),normal};
}

function drawStoryActors(mesh,actors,time=0) {
  if(!mesh||!Array.isArray(actors))return;
  const partners=new Map(actors.map(actor=>[actor.id,actor]));
  for(const actor of actors){
    if(actor.visible===false||![actor.x,actor.y].every(Number.isFinite))continue;
    const partner=partners.get(actor.handWith||actor.handhold);
    drawStoryActor(mesh,partner?{...actor,handTarget:partner}:actor,time);
  }
}

function drawStoryActor(mesh,actor,time) {
  const rawRole=actor.role||'civilian';
  const role=rawRole==='enemy-commander'?'enemyCommander':rawRole==='enemy'?'soldier':actor.id==='mother'?'mother':rawRole;
  const child=role==='child',royal=role==='king'||role==='queen';
  const officer=role==='commander'||role==='enemyCommander';
  const warrior=officer||role==='soldier'||role==='guard'||role==='archer';
  const female=role==='queen'||role==='mother'||role==='healer';
  const featured=actor.featured!==false&&(royal||officer||['scout','engineer','healer','mother','child'].includes(role)||actor.id==='store-guard'||actor.id==='woundedEnemy');
  const detail=actor.detail===0?false:featured;
  const sides=detail?8:6;
  const palette={...(STORY_ACTOR_PALETTES[role]||STORY_ACTOR_PALETTES.civilian)};
  if(rawRole==='enemy'){palette.cloth='#a45b48';palette.dark='#633b34';palette.trim='#c7a579';}
  if(typeof actor.color==='string')palette.cloth=actor.color;
  const variation=storyActorHash(actor.id);
  if(!featured){
    if(variation>.66)palette.skin='#b98061';
    else if(variation<.25)palette.skin='#e1b18b';
  }
  const skin=palette.skin,leather='#654639',iron='#758491',darkIron='#435465',gold=palette.trim;
  const scale=Number.isFinite(actor.scale)?actor.scale:(child?.62:1);
  const heading=Number.isFinite(actor.heading)?actor.heading:0,c=Math.cos(heading),s=Math.sin(heading);
  const root=[actor.x,actor.y,Number(actor.z)||0];
  const pose=storyActorPose(actor,time),{hip,feet,lean,shoulderZ,shoulders,hands}=pose;
  const gear=warrior&&role!=='archer'?storyGearPose(actor,pose):null;
  function point(p){return [root[0]+(p[0]*c-p[1]*s)*scale,root[1]+(p[0]*s+p[1]*c)*scale,root[2]+p[2]*scale];}
  function face(points,color){
    const p=points.map(point);
    if(p.length===3)mesh.tri(p[0],p[1],p[2],color);
    else if(p.length===4)mesh.quad(p[0],p[1],p[2],p[3],color);
    else for(let k=1;k<p.length-1;k++)mesh.tri(p[0],p[k],p[k+1],color);
  }
  function tube(a,b,r,color,end=r,count=detail?6:5){mesh.cylinder(point(a),point(b),r*scale,color,count,end*scale);}
  function box(center,dimensions,color){
    const [x,y,z]=center,[a,b,d]=dimensions.map(v=>v/2);
    const p=[[-a,-b,-d],[a,-b,-d],[a,b,-d],[-a,b,-d],[-a,-b,d],[a,-b,d],[a,b,d],[-a,b,d]].map(v=>[v[0]+x,v[1]+y,v[2]+z]);
    for(const f of [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])face(f.map(i=>p[i]),color);
  }
  function loft(rows,color,count=sides,rotation=Math.PI/4){
    let previous;
    for(let j=0;j<rows.length;j++){
      const [z,rx,ry,x=0,y=0]=rows[j];
      const ring=Array.from({length:count},(_,i)=>{const t=rotation+i*Math.PI*2/count;return [x+Math.cos(t)*rx,y+Math.sin(t)*ry,z];});
      if(previous)for(let i=0;i<count;i++)face([previous[i],previous[(i+1)%count],ring[(i+1)%count],ring[i]],Array.isArray(color)?color[(i+j)%color.length]:color);
      if(!j)face([...ring].reverse(),Array.isArray(color)?color[0]:color);
      if(j===rows.length-1)face(ring,Array.isArray(color)?color[0]:color);
      previous=ring;
    }
  }
  function oval(p,r,color,count=sides){
    const [x,y,z]=p,[rx,ry,rz]=r;
    loft([[z-rz,rx*.35,ry*.35,x,y],[z-rz*.35,rx*.90,ry*.90,x,y],[z+rz*.3,rx,ry,x,y],[z+rz,rx*.40,ry*.40,x,y]],color,count);
  }
  function panel(points,color){face(points,color);}

  // The sole, ball and instep share the foot's planted heading, even while
  // the hips turn a corner. The underside sits two millimetres above the set.
  function boot(side,simple){
    const ankle=feet[side],pitch=pose.footPitch[side],yaw=pose.footYaw[side];
    const cp=Math.cos(pitch),sp=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw);
    const outline=[[-.10,-.058],[-.055,-.086],[.128,-.094],[.203,-.054],[.203,.054],[.128,.094],[-.055,.086],[-.10,.058]];
    const bands=simple?[[-.098,1,0],[-.034,.99,0],[.088,.56,-.034]]:
      [[-.098,.97,0],[-.065,1,0],[-.031,.99,0],[.04,.75,-.017],[.105,.52,-.040]];
    let previous;
    for(let row=0;row<bands.length;row++){
      const [z,size,shift]=bands[row];
      const ring=outline.map(([x,y])=>{
        const along=x*size+shift,across=y*size*(child?.89:1);
        const horizontal=along*cp-z*sp;
        return [ankle[0]+horizontal*cy-across*sy,ankle[1]+horizontal*sy+across*cy,ankle[2]+along*sp+z*cp];
      });
      if(previous)for(let j=0;j<ring.length;j++){
        const k=(j+1)%ring.length;
        face([previous[j],previous[k],ring[k],ring[j]],row===1?'#3f3430':leather);
      }
      if(row===bands.length-1)face(ring,leather);
      previous=ring;
    }
  }
  function shapedLimb(a,b,bulge,startRadius,fullRadius,endRadius,color){
    const widest=storyActorMix(a,b,bulge);
    tube(a,widest,startRadius,color,fullRadius);
    tube(widest,b,fullRadius,color,endRadius);
  }
  function sculptHand(side,arm){
    const hand=hands[side],size=child?.86:1;
    const at=(along,across,depth)=>hand.map((v,i)=>v+size*(arm.forward[i]*along+arm.thumb[i]*across+arm.palm[i]*depth));
    const contour=[[-1,-.5],[-.7,-1],[.7,-1],[1,-.5],[1,.5],[.7,1],[-.7,1],[-1,.5]];
    let previous;
    for(const [along,width,depth]of [[-.055,.023,.017],[-.012,.035,.021],[.025,.038,.019]]){
      const ring=contour.map(([y,z])=>at(along,width*y,depth*z));
      if(previous)for(let i=0;i<8;i++)face([previous[i],previous[(i+1)%8],ring[(i+1)%8],ring[i]],skin);
      previous=ring;
    }
    face(previous,skin);
    const pointing=pose.action==='point'&&side===0;
    const gripping=actor.heldItem||actor.handTarget||['pull','carry','work','attack','shield'].includes(pose.action)||
      (side===1&&role==='king')||(side===1&&role==='archer');
    const curl=gripping?.90:.34;
    for(let finger=0;finger<(detail?4:3);finger++){
      const across=detail?-.028+finger*.018:-.026+finger*.026;
      const index=finger===(detail?3:2),extended=pointing&&index;
      const length=extended?.112:finger===0?.052:index?.071:.079;
      const bend=extended?.035:pointing?1.17:curl;
      const first=at(.023,across,0);
      const middle=at(.023+length*.57*Math.cos(bend*.38),across,length*.57*Math.sin(bend*.38));
      const end=at(.023+length*(.57*Math.cos(bend*.38)+.43*Math.cos(bend*1.8)),across,
        length*(.57*Math.sin(bend*.38)+.43*Math.sin(bend*1.8)));
      tube(first,middle,.0105*size,skin,.0095*size,3);
      tube(middle,end,.0095*size,skin,.0073*size,3);
    }
    // The thumb starts on the side of the palm and folds towards the fingers.
    // Its joints never turn back through the wrist or point out of the hand.
    const base=at(-.018,.031,.002),knuckle=at(.006,.058,.009),tip=at(gripping?.038:.032,gripping?.042:.061,gripping?.035:.022);
    tube(base,knuckle,.016*size,skin,.014*size,4);
    tube(knuckle,tip,.014*size,skin,.010*size,4);
  }

  function drapedSkirt(hem,spread){
    const count=detail?10:6,rows=[
      [hip[2]+.06,.17,.23,0,hip[1],0],
      [hip[2]-.23,.27,.30,0,hip[1]*.5,.48],
      [hem,.32+spread,.35,-.03,-hip[1]*.6,1]
    ];
    let previous;
    for(const [z,rx,ry,x,y,drop]of rows){
      const ring=Array.from({length:count},(_,i)=>{
        const angle=i*Math.PI*2/count,fold=1+drop*.035*Math.cos(angle*5);
        const sway=storyActorFabric(pose,time,Math.sin(angle),drop);
        return [x+Math.cos(angle)*rx*fold+sway[0]*.35,y+Math.sin(angle)*ry*fold+sway[1],z+sway[2]];
      });
      if(previous)for(let i=0;i<count;i++){
        const j=(i+1)%count;
        panel([previous[i],previous[j],ring[j],ring[i]],i%5===2?palette.dark:palette.cloth);
      }
      if(drop===1&&role==='queen')for(let i=0;i<count;i++)tube(ring[i],ring[(i+1)%count],.016,gold,.016,4);
      previous=ring;
    }
  }

  if(actor.heldItem==='flag'){
    const hand=hands[0],bottom=[hand[0],hand[1],hand[2]-.36],top=[hand[0],hand[1],hand[2]+1.42];
    tube(bottom,top,.027,'#a78c60',.023,5);
    const wave=u=>Math.sin(time*3.1+u*5.5)*.08*u;
    for(let k=0;k<6;k++){
      const u=k/6,v=(k+1)/6;
      panel([[top[0]-.88*u,top[1]+wave(u),top[2]-.07-.06*u],
        [top[0]-.88*v,top[1]+wave(v),top[2]-.07-.06*v],
        [top[0]-.88*v,top[1]+wave(v),top[2]-.61-.04*v],
        [top[0]-.88*u,top[1]+wave(u),top[2]-.61-.04*u]],k%2?'#f0ead5':'#fff6de');
    }
  }

  // Distance LOD retains the same skeleton, clothing silhouette and action.
  // It is explicitly chosen by the camera renderer and does not alter the cast.
  if(actor.detail===0){
    for(let side=0;side<2;side++){
      const top=[0,hip[1]+(side===0?-.145:.145),hip[2]],ankle=feet[side];
      const knee=storyActorJoint(top,ankle,.455,.465,[1,0,0]);
      tube(top,knee,.12,palette.dark,.10,3);tube(knee,ankle,.09,leather,.075,3);
      boot(side,true);
      const {elbow,wrist}=storyActorArm(shoulders[side],hands[side],side);
      tube(shoulders[side],elbow,.105,warrior?iron:palette.cloth,.075,3);
      tube(elbow,wrist,.070,warrior?darkIron:skin,.045,3);
      tube(wrist,hands[side],.045,skin,.040,3);
    }
    const breadth=(shoulders[1][1]-shoulders[0][1])/2;
    loft([[hip[2]-.15,.21,breadth*.90,0,hip[1]],[hip[2]+.14,.16,breadth*.77,lean*.3,hip[1]],
      [shoulderZ-.06,.20,breadth*1.06,lean,hip[1]],[shoulderZ+.04,.12,breadth*.68,lean,hip[1]]],warrior?iron:palette.cloth,5);
    if(female)loft([[.15,.32,.35],[hip[2]+.04,.17,.23]],palette.cloth,5);
    const head=[lean+.025,hip[1]*.72,shoulderZ+.30],size=child?1.16:1;
    const hy=Math.cos(pose.headYaw),hs=Math.sin(pose.headYaw),hp=Math.cos(pose.headPitch),ps=Math.sin(pose.headPitch);
    const headAt=([x,y,z])=>{
      const along=x*hp+z*ps;
      return [head[0]+along*hy-y*hs,head[1]+along*hs+y*hy,head[2]-x*ps+z*hp];
    };
    oval(head,[.178*size,.18*size,.232*size],skin,5);
    oval(headAt([.17*size,0,-.012]),[.049,.043,.07],skin,4);
    const cap=warrior?darkIron:role==='healer'?'#eee6ce':role==='scout'?palette.dark:palette.hair;
    oval(headAt([-.025,0,.15*size]),[.18*size,.188*size,.105*size],cap,5);
    if(royal){
      loft([[head[2]+.18,.19,.19,head[0]],[head[2]+.31,.19,.19,head[0]]],gold,5);
      panel([[lean-.19,-.31,shoulderZ],[lean-.19,.31,shoulderZ],[-.38,.38,.37],[-.38,-.38,.37]],palette.dark);
    }else if(officer)panel([[lean-.19,-.30,shoulderZ],[lean-.19,.30,shoulderZ],[-.38,.34,.44],[-.38,-.34,.44]],palette.cloth);
    if(gear)drawKit(true);
    drawCargo();
    return;
  }

  // Soft, faceted contact shadow; no transparent depth sorting or random jitter.
  const shadowRadius=(warrior?.42:.34)*scale;
  const shadowCenter=[root[0]+.08*scale,root[1]-.03*scale,root[2]+.055];
  for(let k=0;k<12;k++){
    const a=k*Math.PI/6,b=(k+1)*Math.PI/6;
    mesh.tri(shadowCenter,[shadowCenter[0]+Math.cos(a)*shadowRadius,shadowCenter[1]+Math.sin(a)*shadowRadius*.65,shadowCenter[2]],
      [shadowCenter[0]+Math.cos(b)*shadowRadius,shadowCenter[1]+Math.sin(b)*shadowRadius*.65,shadowCenter[2]],'#4d5946');
  }

  // Feet remain tied to gait contacts. Knees bend rather than pivoting whole legs.
  for(let side=0;side<2;side++){
    const lateral=side===0?-.145:.145;
    const top=[hip[0],hip[1]+lateral,hip[2]],ankle=feet[side];
    const knee=storyActorJoint(top,ankle,.455,.465,[1,0,0]);
    const thigh=child?.107:warrior?.136:.121;
    shapedLimb(top,knee,.28,thigh*.90,thigh,thigh*.70,palette.dark);
    shapedLimb(knee,ankle,.33,thigh*.71,thigh*.86,thigh*.54,warrior?darkIron:palette.dark);
    if(warrior)oval([knee[0]+.04,knee[1],knee[2]],[.087,.094,.095],iron,detail?6:5);
    if(detail)tube(storyActorMix(knee,ankle,.61),storyActorMix(knee,ankle,.76),thigh*.76,leather,thigh*.69);
    boot(side,false);
  }

  // Clothing has separate hem, waist, breast and shoulder volumes.
  const bodyFront=warrior?.22:female?.18:.20;
  const width=child?.199:warrior?.286:role==='scout'?.228:female?.242:.256;
  const shirtColor=warrior?darkIron:palette.cloth;
  loft([[hip[2]-.10,bodyFront*.92,width,0,hip[1]],[hip[2]+.13,bodyFront*.76,width*.82,lean*.30,hip[1]],
    [shoulderZ-.18,bodyFront*1.05,width*1.05,lean*.81,hip[1]],[shoulderZ-.055,bodyFront*.99,width*1.12,lean*.94,hip[1]],
    [shoulderZ+.042,.12,width*.58,lean,hip[1]]],shirtColor);
  if(warrior){
    // Convex breastplate, with visible brass edging and cloth skirt.
    panel([[lean+.205,-.21,shoulderZ-.09],[lean+.242,0,shoulderZ-.04],[lean+.205,.21,shoulderZ-.09],
      [.185,.19,hip[2]+.10],[.23,0,hip[2]+.035],[.185,-.19,hip[2]+.10]],iron);
    tube([lean+.218,-.20,shoulderZ-.09],[lean+.218,.20,shoulderZ-.09],.014,gold,.014,4);
    loft([[hip[2]-.32,.22,.29],[hip[2]+.04,.18,.23]],palette.cloth,6);
    if(detail)for(let k=-1;k<=1;k++)panel([[.223,k*.14-.045,hip[2]-.29],[.223,k*.14+.045,hip[2]-.29],[.20,k*.12+.04,hip[2]-.02],[.20,k*.12-.04,hip[2]-.02]],darkIron);
  } else if(female){
    const hem=pose.action==='kneel'&&!pose.movement?.20:role==='healer'?.35:.23;
    const spread=.12*Math.abs(feet[0][0]-feet[1][0]);
    drapedSkirt(hem,spread);
    if(role==='queen'){
      panel([[.19,-.07,hip[2]+.08],[lean+.20,-.10,shoulderZ-.08],[lean+.20,.10,shoulderZ-.08],[.19,.07,hip[2]+.08]],palette.dark);
      tube([lean+.19,-.14,shoulderZ-.03],[lean+.19,.14,shoulderZ-.03],.022,gold);
    }
  } else {
    loft([[hip[2]-.23,.23,.28],[hip[2]+.08,.18,.23]],palette.cloth,6);
    if(detail)panel([[.227,-.08,hip[2]-.21],[.227,.08,hip[2]-.21],[lean+.20,.06,shoulderZ-.07],[lean+.20,-.06,shoulderZ-.07]],palette.dark);
  }
  if(role==='scout'||child||role==='healer'){
    const collar=child?'#bc6b43':role==='scout'?'#88956c':palette.trim;
    loft([[shoulderZ-.079,.193,width*.99,lean,hip[1]],[shoulderZ-.023,.184,width*1.01,lean,hip[1]],
      [shoulderZ+.059,.107,.122,lean+.018,hip[1]]],collar,8);
    const end=role==='scout'?.26:.16;
    const flutter=storyActorFabric(pose,time,.3,1);
    panel([[lean+.168,-.095+hip[1],shoulderZ+.006],[lean+.196,.088+hip[1],shoulderZ-.033],
      [lean+.219+flutter[0]*.3,.033+hip[1]+flutter[1]*.6,shoulderZ-end+flutter[2]],
      [lean+.215+flutter[0]*.3,-.050+hip[1]+flutter[1]*.6,shoulderZ-end+.036+flutter[2]]],collar);
  }
  loft([[hip[2]+.055,bodyFront*.96,width*.93,lean*.15,hip[1]],[hip[2]+.12,bodyFront*.96,width*.93,lean*.15,hip[1]]],leather,8);
  box([bodyFront+lean*.15+.013,hip[1],hip[2]+.09],[.035,.095,.080],gold);

  // Cloaks belong to their role and lag the gait; they do not obscure hands.
  if(royal||officer||role==='scout'){
    const length=role==='scout'?.69:role==='queen'?1.05:.98;
    const topZ=shoulderZ+.025,bottomZ=Math.max(.15,topZ-length);
    const back=-.22+lean*.8;
    const widthCape=royal?.38:.34;
    let previous;
    for(let row=0;row<=4;row++){
      const drop=row/4,ring=[];
      for(let i=0;i<=6;i++){
        const across=(i-3)/3,ridge=i%2,flutter=storyActorFabric(pose,time,across,drop);
        ring.push([back+(1-drop)*.12*Math.abs(across)-drop*(.13+.085*ridge)+flutter[0],
          across*widthCape*(.78+drop*.34)+hip[1]*(1-drop*1.25)+flutter[1],
          topZ+(bottomZ-topZ)*drop+Math.abs(across)*(-.045+drop*.087)+.023*ridge*drop+flutter[2]]);
      }
      if(previous)for(let i=0;i<6;i++)panel([previous[i],previous[i+1],ring[i+1],ring[i]],i%3===1?palette.dark:palette.cloth);
      if(row===4&&royal)for(let i=0;i<6;i++)tube(ring[i],ring[i+1],.017,gold,.017,4);
      previous=ring;
    }
    if(royal){
      for(const side of [-1,1])oval([lean-.03,side*.26,shoulderZ],[.17,.11,.07],'#ece1c6',6);
      if(detail)for(const side of [-1,1])oval([lean+.13,hip[1]+side*.205,shoulderZ-.035],[.026,.041,.041],gold,5);
    }
  }

  for(let side=0;side<2;side++){
    const shoulder=shoulders[side],hand=hands[side];
    const limb=storyActorArm(shoulder,hand,side),{elbow,wrist}=limb;
    const arm=child?.076:warrior?.104:.091;
    shapedLimb(shoulder,elbow,.26,arm*.90,arm*1.06,arm*.74,warrior?iron:palette.cloth);
    shapedLimb(elbow,wrist,.32,arm*.72,arm*.85,arm*.43,warrior?darkIron:skin);
    oval(shoulder,warrior?[.126,.118,.102]:[arm,arm*1.05,arm*.97],warrior?iron:palette.cloth,detail?9:6);
    if(detail)tube(storyActorMix(elbow,wrist,.64),storyActorMix(elbow,wrist,.92),warrior?.072:.060,leather,warrior?.053:.048,5);
    sculptHand(side,limb);
  }

  // The head turns independently to a partner and nods only during the proper cue.
  const neck=[lean,hip[1],shoulderZ+.025];
  tube(neck,[lean+.012,hip[1]*.72,shoulderZ+.20],child?.079:.092,skin,.085);
  const headYaw=pose.headYaw;
  const headCenter=[lean+.015,hip[1]*.72,shoulderZ+.30],headScale=child?1.17:1;
  const hc=Math.cos(headYaw),hs=Math.sin(headYaw),pc=Math.cos(pose.headPitch),ps=Math.sin(pose.headPitch);
  function headPoint(p){
    const px=p[0]*pc+p[2]*ps,pz=-p[0]*ps+p[2]*pc;
    return [headCenter[0]+(px*hc-p[1]*hs)*headScale,headCenter[1]+(px*hs+p[1]*hc)*headScale,headCenter[2]+pz*headScale];
  }
  function headFace(points,color){face(points.map(headPoint),color);}
  function headOval(center,r,color,count=detail?8:5){
    const [x,y,z]=center,[rx,ry,rz]=r;
    const rows=[[-1,.32],[-.38,.9],[.30,1],[1,.40]],rings=rows.map(([h,rad])=>Array.from({length:count},(_,i)=>{
      const a=i*Math.PI*2/count;return [x+Math.cos(a)*rx*rad,y+Math.sin(a)*ry*rad,z+h*rz];
    }));
    for(let j=1;j<rings.length;j++)for(let k=0;k<count;k++)headFace([rings[j-1][k],rings[j-1][(k+1)%count],rings[j][(k+1)%count],rings[j][k]],color);
    headFace([...rings[0]].reverse(),color);headFace(rings[rings.length-1],color);
  }
  const faceWidth=child?.185:female?.178:.19;
  const jaw=child?.61:officer?.96:female?.74:.84;
  const profile=[[-.207,.067,faceWidth*jaw*.48,.042],[-.173,.103,faceWidth*jaw*.78,.037],
    [-.105,.145,faceWidth*jaw,.020],[-.018,.171,faceWidth,.002],
    [.065,.178,faceWidth,-.007],[.132,.166,faceWidth*.94,-.018],
    [.193,.128,faceWidth*.82,-.025],[.230,.071,faceWidth*.52,-.025]];
  let previousRing;
  const cheeks=detail?12:6;
  for(const [z,depth,width,x] of profile){
    const ring=Array.from({length:cheeks},(_,i)=>[x+depth*Math.cos(i*2*Math.PI/cheeks),width*Math.sin(i*2*Math.PI/cheeks),z]);
    if(previousRing)for(let i=0;i<cheeks;i++){
      const j=(i+1)%cheeks;headFace([previousRing[i],previousRing[j],ring[j],ring[i]],skin);
    }
    else headFace([...ring].reverse(),skin);
    previousRing=ring;
  }
  headFace(previousRing,skin);
  for(const side of [-1,1]){
    headOval([-.013,side*faceWidth,-.010],[.045,.032,.064],skin,6);
    if(detail)headOval([-.009,side*(faceWidth+.025),-.010],[.022,.011,.035],'#b88069',5);
  }
  // Hair cap and locks follow the head orientation, not the torso.
  headOval([-.035,0,.15],[.18,faceWidth+.012,.13],palette.hair);
  if(female){
    for(const side of [-1,1]){
      let previous;
      for(let row=0;row<4;row++){
        const drop=row/3,lag=storyActorFabric(pose,time,side,drop);
        const rx=.07*(1-drop*.38),ry=.057*(1-drop*.25);
        const ring=Array.from({length:6},(_,i)=>{
          const a=i*Math.PI/3;
          return [-.08-.035*drop+Math.cos(a)*rx+lag[0]*.27,side*.16+Math.sin(a)*ry+lag[1]*.40,.17-drop*.43];
        });
        if(previous)for(let i=0;i<6;i++)headFace([previous[i],previous[(i+1)%6],ring[(i+1)%6],ring[i]],palette.hair);
        previous=ring;
      }
      headFace(previous,palette.hair);
    }
    headOval([-.17,0,-.02],[.08,.17,.20],palette.hair,6);
    if(role==='queen')headOval([-.18,0,.10],[.10,.12,.10],palette.hair,6);
  }
  if(child){
    for(const side of [-1,1])headFace([[.127,side*.089,.197],[.170,side*.046,.141],
      [.164,side*.104,.083],[.109,side*.148,.134]],palette.hair);
  }
  // Wrap the eyelids and brows around the cheek planes so they read in profile.
  const blinkClock=((time+variation*4.7)%4.7+4.7)%4.7;
  const blink=blinkClock<.19?Math.sin(Math.PI*blinkClock/.19)**2:0;
  for(const side of [-1,1]){
    const eye=(y,z,depth=0)=>[.194-y*.35+depth,side*y,.042+(z-.042)*(1-blink*.96)];
    headFace([eye(.035,.039),eye(.069,.059),eye(.115,.051),eye(.081,.026),eye(.049,.027)],'#f2e5ce');
    headFace(Array.from({length:6},(_,i)=>eye(.072+Math.cos(i*Math.PI/3)*.014,.043+Math.sin(i*Math.PI/3)*.013,.004)),'#35342f');
    if(detail)headFace([eye(.062,.046,.005),eye(.068,.050,.005),eye(.074,.046,.005),eye(.067,.042,.005)],'#fff4da');
    const brow=(y,z)=>[.194-y*.35,side*y,z];
    headFace([brow(.034,.077),brow(.076,.092),brow(.118,.082),brow(.113,.073),brow(.074,.081),brow(.038,.069)],palette.hair);
  }
  const bridge=[.170,0,.070],tip=[child?.206:.227,0,-.022],nostrils=[[.166,-.037,-.040],[.166,.037,-.040]];
  headFace([bridge,nostrils[0],tip],skin);headFace([bridge,tip,nostrils[1]],skin);
  headFace([tip,nostrils[0],nostrils[1]],'#b67e64');
  const talking=actor.speaking||pose.action==='talk';
  const opening=talking?.010+(Math.sin(time*13+pose.offset)+1)*.013:.006;
  headFace([[.164,-.049,-.082],[.181,-.020,-.078+opening],[.184,0,-.080+opening],
    [.181,.020,-.078+opening],[.164,.049,-.082],[.178,.025,-.085-opening],[.181,0,-.089-opening],[.178,-.025,-.085-opening]],'#754b43');
  if(detail)headFace([[.164,-.045,-.085],[.178,-.022,-.087-opening],[.181,0,-.091-opening],
    [.178,.022,-.087-opening],[.164,.045,-.085],[.176,.023,-.099-opening],[.177,0,-.102-opening],[.176,-.023,-.099-opening]],'#c68a75');
  if(role==='king'||role==='enemyCommander'||role==='engineer'){
    headFace([[.17,-.13,-.066],[.195,-.055,-.11],[.17,0,-.13],[.195,.055,-.11],[.17,.13,-.066],[.12,.115,-.17],[.11,0,-.215],[.12,-.115,-.17]],palette.hair);
    headFace([[.185,-.10,-.057],[.190,0,-.064],[.185,.10,-.057],[.189,.10,-.086],[.195,0,-.076],[.189,-.10,-.086]],palette.hair);
  }
  if(royal){
    // Raised gold band, individual points and an inset front jewel.
    const count=8,r=.19;
    for(let k=0;k<count;k++){
      const a=k*Math.PI*2/count,b=(k+1)*Math.PI*2/count,mid=(a+b)/2;
      headFace([[Math.cos(a)*r,Math.sin(a)*r,.18],[Math.cos(b)*r,Math.sin(b)*r,.18],
        [Math.cos(b)*r,Math.sin(b)*r,.25],[Math.cos(a)*r,Math.sin(a)*r,.25]],gold);
      headFace([[Math.cos(a)*r,Math.sin(a)*r,.245],[Math.cos(mid)*(r+.005),Math.sin(mid)*(r+.005),role==='king'?.37:.33],[Math.cos(b)*r,Math.sin(b)*r,.245]],gold);
    }
    headOval([.195,0,.24],[.025,.044,.045],role==='queen'?'#60b5ab':'#ad5d45',6);
  } else if(warrior&&role!=='archer'){
    headOval([-.02,0,.14],[.205,.205,.15],darkIron,detail?8:6);
    headFace([[.18,-.20,.085],[.19,.20,.085],[.17,.20,.14],[.17,-.20,.14]],iron);
    for(const side of [-1,1])headFace([[.05,side*.20,.12],[.11,side*.20,-.12],[-.08,side*.20,-.12],[-.13,side*.20,.15]],iron);
    if(officer){
      headFace([[-.18,-.02,.23],[.18,-.02,.25],[.13,-.02,.43],[-.16,-.02,.40]],palette.cloth);
      headFace([[-.18,.02,.23],[.18,.02,.25],[.13,.02,.43],[-.16,.02,.40]],palette.cloth);
    }
  } else if(role==='healer'){
    headOval([-.01,0,.18],[.20,.205,.105],'#eee6ce',7);
    headFace([[.17,-.18,.12],[.17,.18,.12],[.15,.18,.19],[.15,-.18,.19]],palette.trim);
  } else if(role==='engineer'){
    headOval([-.02,0,.18],[.20,.205,.09],palette.dark,7);
    headFace([[.17,-.22,.12],[.24,-.22,.12],[.24,.22,.12],[.17,.22,.12]],palette.dark);
  } else if(role==='scout'||role==='archer'){
    headOval([-.075,0,.14],[.18,.22,.17],palette.dark,6);
    headFace([[.10,-.22,.14],[.13,-.22,-.12],[-.19,-.22,-.17],[-.22,-.22,.14]],palette.dark);
    headFace([[.10,.22,.14],[.13,.22,-.12],[-.19,.22,-.17],[-.22,.22,.14]],palette.dark);
  }

  if(role==='healer'||role==='engineer'||role==='merchant'){
    // Aprons and shoulder satchels identify work, rather than army uniforms.
    const flutter=storyActorFabric(pose,time,0,1),apronColor=role==='healer'?'#f0e7cb':leather;
    const apronTop=[[lean+.217,-.17+hip[1],shoulderZ-.12],[lean+.217,.17+hip[1],shoulderZ-.12]];
    const apronWaist=[[.229,-.18+hip[1],hip[2]+.06],[.229,.18+hip[1],hip[2]+.06]];
    const apronHem=[[.25+flutter[0]*.22,-.23+hip[1]*.5+flutter[1]*.6,hip[2]-.28+flutter[2]],
      [.25+flutter[0]*.22,.23+hip[1]*.5+flutter[1]*.6,hip[2]-.28+flutter[2]]];
    panel([apronTop[0],apronTop[1],apronWaist[1],apronWaist[0]],apronColor);
    panel([apronWaist[0],apronWaist[1],apronHem[1],apronHem[0]],apronColor);
    tube([lean+.22,-.20,shoulderZ-.04],[lean+.22,-.13,shoulderZ-.16],.025,role==='healer'?palette.trim:'#c99c6c',.025,4);
    const bag=[-.04,.30+hip[1],hip[2]-.03];
    box(bag,[.22,.16,.25],role==='healer'?'#a18a62':palette.dark);
    if(detail){
      tube([lean+.15,-.17+hip[1],shoulderZ-.03],[.06,bag[1],bag[2]+.08],.022,leather,.022,4);
      box([bag[0]+.115,bag[1],bag[2]+.02],[.014,.13,.08],leather);
      box([bag[0]+.126,bag[1],bag[2]+.02],[.013,.031,.038],gold);
    }
    if(role==='healer'){
      panel([[.255,-.035,hip[2]+.08],[.255,.035,hip[2]+.08],[lean+.225,.035,shoulderZ-.21],[lean+.225,-.035,shoulderZ-.21]],palette.trim);
      box([lean+.228,0,shoulderZ-.25],[.015,.20,.06],palette.trim);
    }
    if(role==='engineer'&&pose.action==='work'){
      const hand=hands[0],end=[hand[0]+.04,hand[1],hand[2]-.31];
      tube(hand,end,.026,'#82603e',.026,5);box(end,[.16,.09,.09],darkIron);
    }
  }

  function drawKit(simple){
    const {mouth,end,handle,axis,length,center,normal}=gear;
    const count=simple?4:6;
    tube(mouth,end,.059,leather,.035,count);
    tube(mouth,storyActorMix(mouth,end,.10),.064,gold,.058,count);
    const pommel=storyActorAdd(handle,storyActorScale(axis,-.15));
    tube(pommel,handle,.04,leather,.04,count);
    tube([handle[0],handle[1]-.11,handle[2]],[handle[0],handle[1]+.11,handle[2]],.025,gold,.025,count);
    if(length>.002){
      const tip=storyActorAdd(handle,storyActorScale(axis,length));
      const middle=storyActorMix(handle,tip,.40),edge=[0,.043,0];
      face([handle,storyActorAdd(middle,edge),tip],'#e0e4db');
      face([handle,tip,storyActorAdd(middle,storyActorScale(edge,-1))],iron);
    }
    const pointOnShield=(side,up,depth=0)=>[center[0]-side*normal[1]+depth*normal[0],
      center[1]+side*normal[0]+depth*normal[1],center[2]+up];
    const outline=[[-.25,.27],[0,.35],[.25,.27],[.22,-.12],[0,-.38],[-.22,-.12]];
    const rear=outline.map(([x,y])=>pointOnShield(x,y,-.045));
    const rim=outline.map(([x,y])=>pointOnShield(x,y));
    face(rear,leather);
    for(let i=0;i<rim.length;i++){
      const j=(i+1)%rim.length;
      face([rear[i],rear[j],rim[j],rim[i]],gold);
    }
    face(rim,gold);
    face(outline.map(([x,y])=>pointOnShield(.88*x,.88*y,.018)),palette.cloth);
    tube(pointOnShield(0,-.17,.028),pointOnShield(0,.23,.028),.019,gold,.019,count);
    if(!simple){
      tube(pointOnShield(-.17,.07,.03),pointOnShield(.17,.07,.03),.018,gold,.018,5);
      tube(pointOnShield(0,.065,.03),pointOnShield(0,.065,.09),.062,iron,.043,6);
    }
    if(gear.shield<1){
      tube([pose.lean+.15,-.19,shoulderZ-.03],[.22,.20,hip[2]+.10],.03,leather,.03,count);
      const shoulder=[pose.lean-.12,-.18,shoulderZ+.025];
      tube(shoulder,[pose.lean+.15,-.19,shoulderZ-.03],.03,leather,.03,count);
      if(gear.shield<.05)tube(shoulder,pointOnShield(-.15,.18,-.05),.035,leather,.035,count);
    }
  }
  function drawCargo(){
    if(actor.heldItem==='sack')drawStorySupplyBag(mesh,point(pose.cargo),scale);
    if(actor.heldItem==='box')box(pose.cargo,[.44,.53,.44],'#ab8559');
  }
  if(gear)drawKit(false);
  if(role==='archer'){
    const h=hands[1],top=[h[0]-.12,h[1],h[2]+.45],bottom=[h[0]-.12,h[1],h[2]-.45];
    tube(top,[h[0],h[1],h[2]+.055],.025,'#9d7550',.029,5);
    tube(bottom,[h[0],h[1],h[2]-.055],.025,'#9d7550',.029,5);
    tube([h[0],h[1],h[2]-.065],[h[0],h[1],h[2]+.065],.032,leather,.032,5);
    tube(top,bottom,.007,'#e3d5ae',.007,3);
    tube([-.24,.20,hip[2]+.02],[-.28,.20,shoulderZ+.15],.105,leather,.10,5);
    if(detail)for(let k=0;k<3;k++)tube([-.28+k*.03,.20,shoulderZ+.10],[-.30+k*.03,.20,shoulderZ+.32],.012,'#d6bd8b',.012,3);
  }
  drawCargo();
  if(role==='king'){
    const hand=hands[1];
    const low=[hand[0]-.03,hand[1],Math.max(.12,hand[2]-.72)];
    const high=[hand[0]+.04,hand[1],hand[2]+.30];
    tube(low,high,.035,'#bc9750',.03,6);
    oval(high,[.09,.09,.10],gold,8);
    oval([high[0],high[1],high[2]+.08],[.045,.045,.05],'#9d5648',6);
  }
  if(actor.bandaged){
    const {elbow,wrist}=storyActorArm(shoulders[0],hands[0],0);
    tube(storyActorMix(elbow,wrist,.30),storyActorMix(elbow,wrist,.76),.083,'#e8dcc1',.073,6);
  }
  if(role==='scout'){
    box([-.21,.24,hip[2]+.04],[.14,.15,.22],leather);
    if(pose.action==='talk'||pose.action==='point'){
      const h=hands[1];tube([h[0],h[1]-.09,h[2]],[h[0],h[1]+.09,h[2]],.045,'#e9d8ab',.045,5);
    }
  }
}
