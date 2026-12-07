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

const STORY_MANTLES = {
  king:           {field:'#395c8e',border:'#e5c17c',drop:.203,bias:0},
  queen:          {field:'#307b79',border:'#f1d594',drop:.208,bias:0},
  enemyCommander: {field:'#865344',border:'#d1b093',drop:.162,bias:.065},
  scout:          {field:'#83906b',border:'#c3b58b',drop:.156,bias:-.083},
  mother:         {field:'#ac7386',border:'#e2b79e',drop:.191,bias:.137},
  child:          {field:'#be603e',border:'#edb568',drop:.150,bias:.038}
};

// Palm marks relative to the waist for an unoccupied hand. A character can
// leave their familiar resting pose to speak, take a prop or reach a partner.
const STORY_REST_HANDS = {
  king: [null,[.21,.26,.19]],
  queen: [[.22,-.055,.15],[.20,.061,.11]],
  scout: [null,[.16,.21,.19]],
  medic: [null,[.11,.29,.10]],
  engineer: [null,[.10,.23,.08]],
  mother: [[.20,-.11,.30],null],
  child: [[.17,-.10,.11],[.20,.06,.09]]
};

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

// A production's wardrobe is independent of the reusable skeleton. Modern
// drama actors used to inherit a medieval tunic, bracers and belt pouch even
// when their cue explicitly requested a suit or hospital gown.
function storyModernCostume(actor){
  if(actor.costume)return actor.costume;
  if(actor.wardrobe!=='modern'&&!actor.facialGeometry)return null;
  if(actor.id==='serm')return 'work-shirt';
  if(actor.id==='somjai')return 'hospital-uniform';
  if(actor.villager?.garment==='shawl')return 'home-shawl';
  if(actor.villager?.garment==='wrap')return 'day-dress';
  return actor.villager?.garment==='vest'?'formal-suit':'day-shirt';
}

// Reclining keeps the entire rig, facial planes and their normals together.
// x/y is the pelvis; heading points toward the feet. Height is pelvis centre
// above actor.z, normally mattress height + .20 m for a supported back.
function storyReclineTransform(actor){
  const scale=Number.isFinite(actor.scale)&&actor.scale>0?actor.scale:1;
  const angle=storyActorClamp(actor.recline?.angle??Math.PI/2,0,Math.PI/2);
  const height=actor.recline?.height??.75,heading=actor.heading||0;
  const c=Math.cos(heading),s=Math.sin(heading),cp=Math.cos(angle),sp=Math.sin(angle);
  const rotate=([x,y,z])=>{
    const along=x*c+y*s,across=-x*s+y*c,forward=along*cp-z*sp;
    return [forward*c-across*s,forward*s+across*c,along*sp+z*cp];
  };
  return {normal:rotate,point(p){
    const a=rotate([p[0]-actor.x,p[1]-actor.y,p[2]-(actor.z||0)-.96*scale]);
    return [actor.x+a[0],actor.y+a[1],(actor.z||0)+height*scale+a[2]];
  }};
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
function storyActorArm(shoulder,hand,side,running=false) {
  const sign=side?1:-1;
  const lowered=hand[2]<shoulder[2]-.53&&Math.abs(hand[1]-shoulder[1])<.17;
  const bend=running?[-1,sign*.035,-.30]:lowered?[-.36,sign*.13,-.88]:[-.24,sign*.30,-.88];
  const elbow=storyActorJoint(shoulder,hand,.32,.37,bend);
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

// A skirt is a set of descending fabric rings, not a rigid cone. The
// compression comes from the actual blended pelvis height (including IK
// contacts), so inspecting a wheel, sitting, kneeling and rising are continuous.
function storySkirtHem(pose,standingHem){
  return Math.max(.10,Math.min(standingHem,pose.hip[2]-.27));
}
function storySkirtRings(pose,time,standingHem,build=1){
  const {hip,feet}=pose,hem=storySkirtHem(pose,standingHem),waist=hip[2]+.06;
  const bend=storyActorEase(storyActorClamp((.92-hip[2])/.48,0,1));
  const knees=feet.map((ankle,side)=>storyActorJoint(
    [hip[0],hip[1]+(side===0?-.145:.145),hip[2]],ankle,.455,.465,[1,0,0]));
  // Fixed topology at every camera distance and a narrower back/side hem
  // in a crouch. Only the front panels follow the corresponding knee.
  return [0,.34,.68,.88,1].map(drop=>Array.from({length:12},(_,i)=>{
    const angle=i*Math.PI/6,front=Math.cos(angle),across=Math.sin(angle);
    const knee=knees[across<0?0:1];
    const fold=1+drop*.045*Math.cos(angle*6+drop*1.4);
    const rx=.17+drop*(.15-.095*bend),ry=.23+drop*(.12-.06*bend);
    const reach=Math.max(0,knee[0]-.10)*bend*Math.max(0,front)*
      Math.sin(drop*Math.PI*.82);
    const step=feet[across<0?0:1][0]*pose.weight;
    const wind=storyActorFabric(pose,time,across,drop);
    const free=1-.64*bend;
    return [front*rx*fold+reach+step*.18*drop*drop*free+wind[0]*.35*free,
      hip[1]*(1-.65*drop)+across*ry*build*fold+wind[1]*free,
      waist+(hem-waist)*drop+wind[2]*free];
  }));
}
// Render only the exposed part of a shin under an opaque skirt. Otherwise
// the rigid leg mesh can cross a fabric panel and flash as the camera moves.
function storySkirtShin(knee,ankle,hem){
  if(ankle[2]>=hem-.015)return null;
  if(knee[2]<=hem)return knee;
  return storyActorMix(knee,ankle,storyActorClamp((knee[2]-hem)/(knee[2]-ankle[2]),0,1));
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
  if(actor.support)handZ+=.095*actor.support.weight;
  handZ+=.027*(actor.gripPressure||0);
  if(lower<=upper)handZ=storyActorClamp(handZ,lower,upper);
  const target=[(c*(midX-actor.x)+s*(midY-actor.y))/ownScale,handY,(handZ-(Number(actor.z)||0))/ownScale];
  pose.hands[side]=storyActorMix(pose.hands[side],target,weight);
  if(actor.support&&!actor.support.patient){
    // Slide the free palm under the patient's posed forearm. Start near
    // the elbow and work towards the wrist until the second grip can reach.
    const otherPalm=storyActorMix(otherPose.hands[otherSide],storyLocalMark(partner,[midX,midY,handZ]),weight);
    const elbow=storyActorArm(otherPose.shoulders[otherSide],otherPalm,otherSide).elbow;
    const free=1-side;
    for(const fraction of [.34,.50,.68,.82,1]){
      const under=filmActorMark(partner,...storyActorMix(elbow,otherPalm,fraction));
      under[2]-=.048;
      const local=storyLocalMark(actor,under);
      if(fraction<1&&Math.hypot(...local.map((v,i)=>v-pose.shoulders[free][i]))>.675)continue;
      storyActorContact(actor,pose,free,{point:under,weight:actor.support.weight});
      break;
    }
  }
}

// Distances are in head-local metres. Inner and outer brow controls can move
// independently, so concern, resolve and relief also read in a silent shot.
const STORY_EXPRESSIONS = {
  startled: {inner:.035,outer:.022,smile:-.016,lid:.38,tilt:-.08},
  hope:     {inner:.019,outer:.007,smile:.012,lid:.10,tilt:.04},
  question: {inner:.022,outer:.009,smile:.001,lid:.13,tilt:.095},
  concern:  {inner:.025,outer:-.009,smile:-.013,lid:.06,tilt:.055},
  urgent:   {inner:-.009,outer:.012,smile:-.008,lid:.18,tilt:-.035},
  firm:     {inner:-.014,outer:.004,smile:-.002,lid:-.12,tilt:0},
  warm:     {inner:.009,outer:.001,smile:.018,lid:-.12,tilt:.065}
};

function storyActorExpression(actor,time,personality) {
  const cue=actor.performance,tone=STORY_EXPRESSIONS[cue?.tone];
  const weight=tone?cue.weight*(cue.listening?.62:1):0;
  const accent=cue?.accent||0;
  const period=3.1+personality*1.8;
  const blinkTime=((time+personality*7.3)%period+period)%period;
  const blink=blinkTime<.075?storyActorEase(blinkTime/.075):1-storyActorEase((blinkTime-.075)/.135);
  const ambient=actor.performance===undefined&&(actor.speaking||actor.action==='talk');
  const beat=(Number(actor.actionTime)||0)*(2.5+.6*personality)+personality;
  const jaw=cue?.mouth??(ambient?Math.sin(Math.PI*beat)**2*(.42+.24*Math.sin(beat*1.7)):0);
  const silent=STORY_EXPRESSIONS[actor.reaction?.tone],reaction=(actor.reaction?.weight||0)*(1-weight);
  const feature=key=>(tone?.[key]||0)*weight+(silent?.[key]||0)*reaction;
  return {
    jaw,round:cue?.round??jaw*.4,smile:feature('smile'),
    innerBrow:feature('inner'),outerBrow:feature('outer'),
    eyeOpen:(1-blink)*(1+feature('lid')),
    roll:feature('tilt')*(.7+.3*accent),
    nod:accent*(cue?.listening?.065:cue?.tone==='question'?-.055:.035),
    gesture:cue&&!cue.listening?accent:0
  };
}

// Display stances (EP01 round 3). Used when an actor carries display:true,
// such as in the exported character sheets: weight rests on one leg, the free
// foot steps out, shoulders counter-tilt and each cast member holds hands in
// a pose that suits the role. Marks are [forward,side,height] from the hip.
const STORY_DISPLAY_STANCES = {
  king:           {shift:.030,fwd:.10,out:.035,yaw:.10,head:-.045,turn:.10,lean:-.012,hands:[[.13,-.30,.075],null]},
  queen:          {shift:.022,fwd:.07,out:.020,yaw:.08,head:-.030,turn:-.08,lean:-.006,hands:[[.235,-.050,.150],[.215,.060,.115]]},
  commander:      {shift:.020,fwd:.05,out:.075,yaw:.16,head:-.050,turn:.06,lean:-.010,width:.185,hands:[[.045,-.335,.060],[.170,.300,.030]]},
  enemyCommander: {shift:.026,fwd:.06,out:.070,yaw:.14,head:-.035,turn:-.10,lean:-.014,width:.180,hands:[[.255,.115,.205],[.270,-.105,.165]]},
  scout:          {shift:.040,fwd:.12,out:.040,yaw:.12,head:-.020,turn:.16,lean:.030,hands:[[.185,-.135,.335],[.16,.21,.19]]},
  engineer:       {shift:.034,fwd:.09,out:.045,yaw:.12,head:.010,turn:-.14,lean:.012,hands:[[.115,-.245,.070],[.14,.250,.065]]},
  medic:          {shift:.024,fwd:.08,out:.020,yaw:.08,head:.030,turn:.12,lean:.010,hands:[[.215,-.050,.105],[.225,.055,.130]]},
  mother:         {shift:.028,fwd:.08,out:.025,yaw:.08,head:.028,turn:-.12,lean:.008,hands:[[.20,-.11,.30],[.19,.075,.160]]},
  child:          {shift:.020,fwd:.05,out:.030,yaw:.14,head:.075,turn:.20,lean:.020,hands:[[-.10,-.125,.075],[-.10,.125,.075]]},
  trooper:        {shift:.022,fwd:.06,out:.070,yaw:.14,head:-.020,turn:.0,lean:-.006,width:.178}
};
// Casual hand sets for villagers, picked from the identity hash.
const STORY_DISPLAY_HANDS = [
  [[.060,-.305,.050],[.060,.305,.050]],      // both fists on hips
  [[.250,-.105,.200],[.265,.100,.165]],      // arms folded
  [[-.105,-.140,.020],[-.105,.140,.020]],    // hands clasped behind
  [[.190,-.075,.130],[.200,.075,.110]],      // hands clasped in front
  [[.150,-.255,.040],null],                  // one hand on belt
  [null,[.150,.255,.040]],
  [[.060,-.305,.050],null],
  [null,[.060,.305,.050]]
];
function storyDisplayStance(actor,personality){
  const id=String(actor.id||''),role=actor.role;
  const trooper=!actor.featured&&!actor.villager&&(role==='soldier'||role==='guard');
  let base=STORY_DISPLAY_STANCES[id]||(role==='healer'?STORY_DISPLAY_STANCES.medic:role==='child'?STORY_DISPLAY_STANCES.child:null);
  if(!base&&trooper)base=STORY_DISPLAY_STANCES.trooper;
  const variant=storyMotionHash(id+':display');
  const side=variant>.5?1:-1;
  if(!base){
    const hands=STORY_DISPLAY_HANDS[Math.floor(storyMotionHash(id+':hands')*STORY_DISPLAY_HANDS.length)];
    base={shift:.026,fwd:.06+variant*.07,out:.03,yaw:.10,head:(variant-.5)*.06,turn:(storyMotionHash(id+':turn')-.5)*.36,lean:.004,hands};
  }
  const amount=.85+storyMotionHash(id+':amt')*.30;
  const hands=base.hands?base.hands.map(m=>m&&[m[0],m[1],m[2]]):[null,null];
  if(trooper){
    // Rank and file: one hand rests on the belt, the other stays easy at the side.
    hands[0]=side>0?[.055,-.305,.050]:null;hands[1]=side<0?[.055,.305,.050]:[.020,.290,-.020];
  }
  return {side,shift:base.shift*amount,fwd:base.fwd*amount,out:base.out,yaw:base.yaw,head:base.head,turn:base.turn,
    lean:base.lean||0,width:base.width||storyRestWidth(role),hands,roll:-side*.026*amount};
}

function storyActorPose(actor,time) {
  const action=actor.action||'idle',age=Math.max(0,Number(actor.actionTime)||0);
  const resident=actor.villager;
  const identity=String(actor.id||actor.role||'person'),personality=storyMotionHash(identity);
  const offset=personality*Math.PI*2;
  const expression=storyActorExpression(actor,time,personality);
  const movement=action==='lie'||actor.recline?false:actor.moving??(Number(actor.speed)>.03||action==='walk'||action==='run');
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
  const display=actor.display===true&&!movement&&(action==='idle'||action==='shield')?storyDisplayStance(actor,personality):null;
  const guarding=display&&action==='shield';
  const winded=actor.id==='scout'?filmContactWeight(time,34.8,40.6,.7):0;
  const breath=Math.sin(time*(1.30+personality*.37)+offset)*.006+Math.sin(time*5.8)*.033*winded;
  const settling=storyMotionDrift(identity,time,4.4+personality*2.4,'weight')*.026*rest;
  const transfer=Math.sin(phase)*weight;
  // A little lag in the free arms keeps the torso from moving like a single
  // rigid lever. The legs still read their exact world-space contact plan.
  const armPhase=phase+(relaxed?(personality-.5)*.14:0);
  const armsBeat=(Math.cos(armPhase)+(relaxed?.055*Math.sin(armPhase*2+offset):0))*weight;
  const rise=running?Math.cos(phase):Math.sin(phase);
  let hipHeight=.96+breath*(1-weight)+weight*(gait.bob*rise*rise-(style==='carry'||style==='retreat'?.035:.012));
  let lean=gait.lean*weight+rest*storyMotionDrift(identity,time,5.9,'posture')*.012,dip=0;
  if(resident?.age==='elder'){lean+=.055;dip=.025;}
  if(display)hipHeight=(guarding?.925:.985)+breath;
  const feet=track?track.feet.map(p=>p.slice()):[];
  const footPitch=track?track.pitch.slice():[0,0],footYaw=track?track.yaw.slice():[0,0];
  for(let side=0;!track&&side<2;side++){
    const p=((cycle+side*.5)%1+1)%1;
    const stance=style==='limp'?(side?.71:.50):running?.43:.62;
    let x=0,z=.10;
    if(movement){
      if(p<stance)x=stride*stance*.5-p*stride;
      else {
        const swing=storyFootSwing((p-stance)/(1-stance),style);
        x=(swing.progress-.5)*stride*stance;z+=swing.lift*gait.lift;
        footPitch[side]=Math.min(.31,gait.lift/.43)*swing.pitch*(backward?-1:1);
      }
    }
    feet.push([backward?-x:x,(side?1:-1)*(movement?gait.width:storyRestWidth(actor.role)),z]);
  }
  const brace=actor.support?.weight||0;
  const supportSide=actor.handSide===0?-1:1;
  // The patient shifts towards the helper. The helper sinks into the load.
  const stanceShift=display&&!guarding?display.side*display.shift:0;
  const sway=stanceShift+transfer*gait.sway+(style==='limp'?.034*weight:0)+settling+brace*supportSide*(actor.support?.patient?.077:.035);
  hipHeight-=brace*(actor.support?.patient?.052:.037);
  if(display&&!guarding){
    // Support leg stays under the hips; the free foot steps ahead and out.
    const sup=display.side>0?1:0,free=1-sup,sg=side=>side?1:-1;
    feet[sup]=[-.015,sway+sg(sup)*display.width*.86,.10];
    feet[free]=[display.fwd,sg(free)*(display.width+display.out)+sway*.35,.10];
    footYaw[sup]=sg(sup)*display.yaw*.55;footYaw[free]=sg(free)*display.yaw;
  }
  if(guarding){
    // Fighting guard: lead foot forward on the shield side, rear foot braced.
    feet[0]=[-.20,-.175,.10];feet[1]=[.23,.165,.10];
    footYaw[0]=-.22;footYaw[1]=.10;
  }
  if(movement){
    // Let the hips settle into a long contact instead of stretching the shin.
    for(let side=0;side<2;side++){
      const [x,y,z]=feet[side],dy=y-sway-(side?.145:-.145);
      hipHeight=Math.min(hipHeight,z+Math.sqrt(Math.max(0,.912**2-x*x-dy*dy)));
    }
  }
  if(action==='sit'&&!movement){
    hipHeight=.54;lean=.025;
    feet[0]=[.45,-.15,.10];feet[1]=[.48,.15,.12];
  }
  if(action==='kneel'&&!movement){
    hipHeight=.54;lean=.15;feet[0]=[-.34,-.15,.10];feet[1]=[.30,.17,.10];
  }
  const workBeat=(age%1.25)/1.25;
  // Lift, plant the tool on the work, then let the body take its weight.
  const workLift=storyActorEase(workBeat/.50)*(1-storyActorEase((workBeat-.56)/.19));
  if(action==='work'&&!movement){hipHeight=.85+.036*workLift;lean=.21-.072*workLift;feet[0][0]=-.12;feet[1][0]=.20;}
  if(action==='pull'){lean=-.17;if(!movement){feet[0][0]=-.20;feet[1][0]=.24;}}
  if(action==='bow'&&!movement){lean=.26*Math.sin(Math.min(1,age/1.6)*Math.PI/2);dip=.10;}
  let lift=1,reach=0;
  if(action==='pickup'||action==='setdown'){
    const p=storyActorClamp(age/2,0,1),progress=action==='pickup'?p:1-p;
    reach=storyActorEase(progress/.45);
    lift=storyActorEase((progress-.45)/.55);
    const crouch=reach*(1-lift);
    // An elevated worktop is a waist-level transfer, not a floor lift.
    // Preserve the planted soles while reaching forward instead of kneeling
    // into the furniture. Ground pickups retain the original deep bend.
    const elevated=storyActorClamp(((actor.cargoRestHeight??.335*bodyScale)/bodyScale-.335)/.515,0,1);
    hipHeight-=crouch*.52*(1-.90*elevated);lean+=crouch*.26;dip+=crouch*.08;
  }
  if(action==='inspect'){hipHeight-=.19;lean+=.24;dip+=.07;}
  if(actor.effort){
    hipHeight=Math.min(hipHeight,.96-actor.effort.crouch);
    lean+=actor.effort.lean;
    if(!movement){feet[0][0]-=.09;feet[1][0]+=.11;}
  }
  lean+=winded*.14;
  dip+=winded*.048;
  const atEase=!movement&&['idle','talk','point'].includes(action);
  if(display)lean+=display.lean+(guarding?.07:0);
  if(atEase)lean+=expression.gesture*(actor.performance?.tone==='question'?.052:.034);
  const hip=[0,sway,hipHeight],shoulderZ=hipHeight+(actor.role==='child'?.52:.57)-dip;
  const cargo=[.44,0,.31+lift*(hipHeight+.18-.31)];
  const runDrive=running?storyActorClamp((feet[1][0]-feet[0][0])/gait.step,-1,1):0;
  const twist=(running?runDrive*weight*.042:armsBeat*(style==='carry'?.011:.034))+settling*.12+(atEase?.044*expression.gesture:0);
  const span=resident?.build ? .278*resident.build : actor.role==='child'?.215:actor.role==='scout'||actor.role==='healer'?.256:
    ['soldier','guard','enemy','commander','enemy-commander'].includes(actor.role)?.305:.278;
  const roll=transfer*(style==='limp'?.045:running?.009:.018)+settling*.24+(display&&!guarding?display.roll:0);
  const shoulders=[[lean+twist,-span+sway,shoulderZ-roll],[lean-twist,span+sway,shoulderZ+roll]];
  const hands=[[lean+.015,-span-.035+sway,hipHeight-.105],[lean+.015,span+.035+sway,hipHeight-.105]];
  let headPitch=(action==='bow'?.32:action==='work'?.20:action==='kneel'?.16:0)+weight*(style==='limp'?.12:running?-.07:0);
  let headYaw=relaxed?storyMotionDrift(identity,time,3.8+personality*2,'attention')*(movement?.035:.11):0;
  let eyeAim=0;
  const gaze=actor.gazeTarget||actor.lookAt;
  const gazePoint=Array.isArray(gaze)?gaze:gaze&&Number.isFinite(gaze.x)&&Number.isFinite(gaze.y)?[gaze.x,gaze.y,gaze.z]:null;
  if(gazePoint){
    const target=Math.atan2(gazePoint[1]-(Number(actor.y)||0),gazePoint[0]-(Number(actor.x)||0))-(Number(actor.heading)||0);
    const bearing=Math.atan2(Math.sin(target),Math.cos(target)),attention=actor.gazeWeight??1;
    headYaw+=(storyActorClamp(bearing,-.68,.68)-headYaw)*attention;
    eyeAim=storyActorClamp(bearing-headYaw,-.45,.45)*attention;
    if(Number.isFinite(gazePoint[2])){
      const eyeHeight=(Number(actor.z)||0)+(shoulderZ+.34)*bodyScale;
      const distance=Math.hypot(gazePoint[0]-(actor.x||0),gazePoint[1]-(actor.y||0));
      headPitch+=storyActorClamp(Math.atan2(eyeHeight-gazePoint[2],distance),-.42,.40)*.78*attention;
    }
  }
  headPitch+=rest*storyMotionDrift(identity,time,4.8,'nod')*.024;
  if(display){headYaw+=guarding?0:display.turn;headPitch+=display.head;}
  if(movement){
    for(let side=0;side<2;side++){
      if(running){
        // Swing from the shoulder opposite the advancing thigh. Folding the
        // forearm brings the hand up in front and back down beside the hip.
        const drive=(side?-1:1)*runDrive,upper=-.28+.68*drive,fore=upper+1.48+.14*drive;
        const shoulder=shoulders[side];
        const target=[shoulder[0]+.32*Math.sin(upper)+.37*Math.sin(fore),shoulder[1]+(side?.026:-.026),
          shoulder[2]-.32*Math.cos(upper)-.37*Math.cos(fore)];
        hands[side]=storyActorMix(hands[side],target,weight);
        continue;
      }
      const swing=(side?-1:1)*armsBeat*(backward?-1:1);
      const armSize=(relaxed?.91+storyMotionHash(identity+':arm:'+side)*.17:1)*
        (resident?.age==='elder'?.78:resident?.age==='youth'?1.12:1);
      hands[side]=[lean-.02+swing*gait.arms*armSize,sway+(side?1:-1)*(span+.047),hipHeight-.10+weight*(style==='march'?.06:.015)+Math.max(0,swing)*.028];
    }
  }else if(rest){
    for(let side=0;side<2;side++){
      hands[side][0]+=(.015+storyMotionHash(identity+':rest:'+side)*.035)*rest;
      hands[side][2]+=settling*(side?-.35:.35);
    }
  }
  const restingHands=STORY_REST_HANDS[actor.id];
  if(restingHands&&!movement&&(action==='idle'||action==='talk')&&!actor.heldItem&&!actor.handWith&&!actor.handTarget){
    for(let side=0;side<2;side++){
      const mark=restingHands[side];
      if(mark)hands[side]=[lean+mark[0],sway+mark[1],hipHeight+mark[2]+breath];
    }
  }
  if(display&&!guarding&&!actor.heldItem&&!actor.handWith&&!actor.handTarget){
    for(let side=0;side<2;side++){
      const mark=display.hands[side];
      if(mark)hands[side]=[lean+mark[0],sway+mark[1],hipHeight+mark[2]+breath];
    }
  }
  // The injured arm remains protected when a limp comes to rest; otherwise
  // ending the walking cue would make it drop abruptly before the next pose.
  if(winded){
    hands[0]=storyActorMix(hands[0],[lean+.24,-.19,hipHeight-.02],winded);
    hands[1]=storyActorMix(hands[1],[lean+.12,.11,shoulderZ-.17],winded);
  }
  if(style==='limp')hands[0]=[lean+.15,-.17,hipHeight+.31];
  const gesture=Math.sin(age*(1.8+personality*.4)+offset);
  if(action==='talk'||actor.speaking){
    // Short phrases have a gesture, a release and a listening pause. A fixed
    // raised hand with the same sine on every citizen reads as a crowd loop.
    const period=3.5+personality*1.8,beat=((age+personality*period)%period)/period;
    const phrase=actor.performance===undefined?storyActorEase((beat-.06)/.17)*(1-storyActorEase((beat-.60)/.24)):expression.gesture;
    const inviting=actor.performance?.tone==='warm'||actor.performance?.tone==='question';
    const hand=[lean+(inviting?.38:.26)+gesture*.05,inviting?-.22:-.36,hipHeight+(inviting?.22:.38)+Math.sin(age*2.3+offset)*.045];
    hands[0]=storyActorMix(hands[0],hand,phrase);
    headPitch+=Math.sin(age*(1.9+personality*.3)+offset)*.033*phrase;
  }
  if(action==='point'){
    const extend=storyActorEase((age-.10)/.38),settle=storyActorEase((age-.54)/.32);
    hands[0]=storyActorMix([lean+.15,-.30,hipHeight+.31],[lean+.65,-.29,shoulderZ+.07-settle*.06],extend);
    if(Array.isArray(actor.lookAt)){
      const toward=storyLocalMark(actor,actor.lookAt).map((v,i)=>v-shoulders[0][i]);
      const aim=storyActorAdd(shoulders[0],storyActorScale(storyActorUnit(toward),.62));
      hands[0]=storyActorMix(hands[0],aim,extend);
    }
    hands[1]=[lean+.08,.32,hipHeight+.17];
  }
  if(action==='wave'){
    const period=4.1+personality*1.3,beat=((age+personality*.65)%period)/period;
    const greeting=storyActorEase(beat/.13)*(1-storyActorEase((beat-.65)/.24));
    hands[0]=storyActorMix(hands[0],[lean+.10,-.48+Math.sin(age*(4.3+personality*.6)+offset)*.085,shoulderZ+.45],greeting);
  }
  if(action==='kneel'&&!movement){
    hands[0]=[.51,-.20,.54+Math.sin(age*2.1)*.025];hands[1]=[.47,.19,.48];
    if(actor.role==='healer'){
      const pass=.5-.5*Math.cos(age*2.6);
      hands[0]=[.40+.15*pass,-.21+.095*pass,.73-.10*pass];
      hands[1]=[.53,.10,.64];
      headPitch+=.065*(1-pass);
    }
  }
  if(action==='carry'||actor.heldItem==='sack'||actor.heldItem==='box'){
    const contact=action==='pickup'||action==='setdown'?reach:1;
    hands[0]=storyActorMix(hands[0],[cargo[0],-.24,cargo[2]+.02],contact);
    hands[1]=storyActorMix(hands[1],[cargo[0],.24,cargo[2]+.02],contact);
  }
  if(action==='inspect'){hands[0]=[.48,-.12,.64];hands[1]=[.43,.18,.68];headPitch=.32;}
  if(action==='tap') {
    // Work in world space so the knuckle meets the glazed rim at each sound.
    const bowl=FILM_MARKET_BOWL,dx=actor.x-bowl.x,dy=actor.y-bowl.y,length=Math.hypot(dx,dy);
    const x=bowl.x+dx/length*bowl.radius-actor.x,y=bowl.y+dy/length*bowl.radius-actor.y;
    const c=Math.cos(actor.heading),s=Math.sin(actor.heading);
    const contact=Math.max(...FILM_BOWL_KNOCKS.map(at=>storyActorEase(1-Math.abs(time-at)/.21)));
    const reach=storyActorEase(age/.8);
    hands[0]=storyActorMix(hands[0],[(x*c+y*s)/bodyScale,(y*c-x*s)/bodyScale,
      (bowl.base+bowl.height+.018+.105*(1-contact))/bodyScale],reach);
  }
  if(action==='pull'){
    const force=Math.sin(age*3)*.04;
    hands[0]=[.64+force,-.16,hipHeight+.27];hands[1]=[.64+force,.16,hipHeight+.27];
  }
  if(action==='work'){
    const workHeight=movement?hipHeight+.12:.72;
    hands[0]=[.56-.25*workLift,-.18-.055*workLift,workHeight+.49*workLift];hands[1]=[.49,.18,workHeight-.04];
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
  if(resident&&storyVillageHandsFree(actor)){
    storyVillageHands(resident,action,age,hip,lean,hands,movement);
  }
  for(let side=0;side<2;side++)hands[side]=storyActorReach(shoulders[side],hands[side]);
  headPitch+=expression.nod;
  const result={hip,feet,footPitch,footYaw,lean,shoulderZ,shoulders,hands,cargo,headPitch,headYaw,eyeAim,expression,workLift,movement,running,phase,weight,action,age,offset};
  if(actor.previousAction&&actor.previousAction!==action&&age<.28){
    const previous=storyActorPose({...actor,action:actor.previousAction,
      actionTime:(Number(actor.previousActionTime)||0)+age,previousAction:null,handTarget:null,contacts:null,
      moving:actor.previousMoving??movement,handWith:actor.previousHandWith,heldItem:actor.previousHeldItem},time);
    const blend=storyActorEase(age/.28);
    result.hip=storyActorMix(previous.hip,result.hip,blend);
    for(const key of ['feet','shoulders','hands'])result[key]=result[key].map((p,i)=>storyActorMix(previous[key][i],p,blend));
    for(const key of ['lean','shoulderZ','headPitch','headYaw'])result[key]=previous[key]+(result[key]-previous[key])*blend;
  }
  if(actor.contacts)storyReachPosture(actor,result);
  storyActorHoldHands(actor,result,time);
  for(const [side,contact] of (actor.contacts||[]).entries()){
    if(contact)storyActorContact(actor,result,side,contact);
  }
  return result;
}

// The high detail thumb uses this same tip in sculptHand. Solve back from
// the chipped rim to the palm, then limit the reach to the two arm bones.
function storyContactFinger(arm,shape,size=1){
  const [along,across,depth]=shape==='thumb'?[.038,.042,.035]:[0,0,0];
  return arm.forward.map((v,i)=>size*(v*along+arm.thumb[i]*across+arm.palm[i]*depth));
}
function storyLocalMark(actor,point){
  const scale=actor.scale||1,c=Math.cos(actor.heading),s=Math.sin(actor.heading);
  const dx=point[0]-actor.x,dy=point[1]-actor.y;
  return [(dx*c+dy*s)/scale,(-dx*s+dy*c)/scale,(point[2]-(actor.z||0))/scale];
}
// Attach a held object to the same posed head used by drawStoryHead. A
// world-fixed telephone mark otherwise slips behind the neck as the head turns.
function storyActorHeadPoint(actor,pose,mark){
  const child=actor.role==='child',young=actor.villager?.age==='youth';
  const scale=actor.scale||(child?.62:1),size=scale*(child?1.17:young?1.08:1);
  const origin=filmActorMark(actor,pose.lean+.015,pose.hip[1]*.72,pose.shoulderZ+.30);
  const turn=(actor.heading||0)+pose.headYaw,cp=Math.cos(pose.headPitch),sp=Math.sin(pose.headPitch);
  const roll=pose.expression.roll,cr=Math.cos(roll),sr=Math.sin(roll);
  const [x,y,h]=mark,z=h*(actor.facialGeometry?.height??1);
  const across=y*cr-z*sr,up=y*sr+z*cr,along=x*cp+up*sp;
  return [origin[0]+size*(along*Math.cos(turn)-across*Math.sin(turn)),
    origin[1]+size*(along*Math.sin(turn)+across*Math.cos(turn)),origin[2]+size*(up*cp-x*sp)];
}
// Bend at the knees and lean from the waist before extending an arm. The
// largest reach dictates a shared torso shift, leaving both soles planted.
function storyReachPosture(actor,pose){
  const targets=actor.contacts.map(contact=>contact&&storyLocalMark(actor,contact.point));
  let shift=[0,0,0];
  for(let pass=0;pass<3;pass++){
    let largest=0,adjust=null;
    for(let side=0;side<2;side++){
      if(!targets[side])continue;
      const delta=targets[side].map((v,i)=>v-pose.shoulders[side][i]-shift[i]);
      const length=Math.hypot(...delta),excess=(length-.653)*actor.contacts[side].weight;
      if(excess<=largest)continue;
      largest=excess;adjust=storyActorScale(delta,excess/length);
    }
    if(!adjust)break;
    shift=storyActorAdd(shift,adjust);
    shift[0]=storyActorClamp(shift[0],-.14,.31);
    shift[1]=storyActorClamp(shift[1],-.23,.23);
    shift[2]=storyActorClamp(shift[2],-.32,.08);
  }
  pose.lean+=shift[0];pose.hip[1]+=shift[1];pose.hip[2]+=shift[2];pose.shoulderZ+=shift[2];
  for(let side=0;side<2;side++){
    pose.shoulders[side]=storyActorAdd(pose.shoulders[side],shift);
    pose.hands[side]=storyActorAdd(pose.hands[side],shift);
  }
}
function storyActorContact(actor,pose,side,{point,weight,shape}){
  const mark=storyLocalMark(actor,point);
  let palm=mark;
  if(shape==='thumb'){
    for(let pass=0;pass<3;pass++){
      const arm=storyActorArm(pose.shoulders[side],palm,side);
      const tip=storyContactFinger(arm,shape,actor.role==='child'?.86:1);
      palm=mark.map((v,i)=>v-tip[i]);
    }
  }
  const contact=storyActorReach(pose.shoulders[side],palm);
  pose.hands[side]=storyActorMix(pose.hands[side],contact,weight);
}

// The same bag sits on the ground and in the actor's hands across each handoff.
function drawStorySupplyBag(mesh,center,scale=1,open=0) {
  const [x,y,z]=center,at=h=>[x,y,z+h*scale];
  const sections=[[-.30,.13],[-.22,.25],[.01,.29],[.22,.21],[.27,.075+.082*open],[.34,.10+.084*open]];
  for(let i=1;i<sections.length;i++){
    const [a,r]=sections[i-1],[b,s]=sections[i];
    mesh.cylinder(at(a),at(b),r*scale,i===4?'#94704c':'#cdb183',7,s*scale);
  }
  if(open>.02)mesh.cylinder(at(.342),at(.347),.159*open*scale,'#dfc38a',7);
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

// Bind the roll to the actual posed forearm once, before camera culling.
function storyTreatmentFrame(frame){
  if(!frame.props||frame.time<227.6||frame.time>=237.4)return frame;
  const patient=frame.actors.find(a=>a.id==='woundedEnemy');
  const original=frame.actors.find(a=>a.treating);
  if(!patient||!original)return frame;
  const medic={...original,contacts:[null,null]},time=frame.time;
  const pose=storyActorPose(patient,time),arm=storyActorArm(pose.shoulders[0],pose.hands[0],0);
  const progress=patient.wrap,angle=progress*Math.PI*5;
  const onArm=(along,radius,turn)=>{
    const axis=storyActorMix(arm.elbow,arm.wrist,along);
    const local=axis.map((v,i)=>v+radius*(arm.palm[i]*Math.cos(turn)+arm.thumb[i]*Math.sin(turn)));
    return filmActorMark(patient,...local);
  };
  const roll={...frame.props.find(p=>p.id==='bandage-roll')};
  const wound=onArm(.27+.52*progress,.083+.088*roll.remaining,angle);
  const lift=filmPhase(time,230.95,FILM_WRAP_START)*(1-filmPhase(time,236.45,237.16));
  roll.point=filmVector(roll.point,wound,lift);
  filmHand(medic,1,onArm(.83,.071,Math.PI),filmContactWeight(time,227.8,237.1));
  filmHand(medic,0,onArm(.47,.08,0),filmContactWeight(time,228.1,230.5),'touch');
  filmHand(medic,0,filmOffset(roll.point,[0,-.052,.019]),filmContactWeight(time,230.35,237.29));
  return {...frame,actors:frame.actors.map(a=>a===original?medic:a),props:frame.props.map(p=>p.id===roll.id?roll:p)};
}
function drawStoryActors(mesh,actors,time=0,cast=actors) {
  if(!mesh||!Array.isArray(actors))return;
  const partners=new Map(cast.map(actor=>[actor.id,actor]));
  const modern=cast.some(actor=>actor.wardrobe==='modern'||actor.costume||actor.facialGeometry);
  for(const actor of actors){
    if(actor.visible===false||![actor.x,actor.y].every(Number.isFinite))continue;
    const partner=partners.get(actor.handWith||actor.handhold);
    const wardrobe=modern&&actor.wardrobe===undefined?'modern':actor.wardrobe;
    drawStoryActor(mesh,{...actor,wardrobe,...(partner&&partner.visible!==false?{handTarget:partner}:{})},time);
  }
}

function drawStoryActor(mesh,actor,time) {
  if(actor.action==='lie'||actor.recline){
    const target=mesh,transform=storyReclineTransform(actor),p=transform.point,n=transform.normal;
    mesh={
      tri:(a,b,c,colour)=>target.tri(p(a),p(b),p(c),colour),
      quad:(a,b,c,d,colour)=>target.quad(p(a),p(b),p(c),p(d),colour),
      cylinder:(a,b,r,colour,segments,end)=>target.cylinder(p(a),p(b),r,colour,segments,end)
    };
    if(target.surfaceQuad)mesh.surfaceQuad=(points,normals,colour)=>target.surfaceQuad(points.map(p),normals.map(n),colour);
  }
  const rawRole=actor.role||'civilian';
  const role=rawRole==='enemy-commander'?'enemyCommander':rawRole==='enemy'?'soldier':actor.id==='mother'?'mother':rawRole;
  const child=role==='child',royal=role==='king'||role==='queen';
  const officer=role==='commander'||role==='enemyCommander';
  const warrior=officer||role==='soldier'||role==='guard'||role==='archer';
  const female=role==='queen'||role==='mother'||role==='healer';
  const resident=actor.villager;
  const modernCostume=storyModernCostume(actor);
  let build=resident?.build??1;
  const skirted=female||resident?.garment==='wrap'||resident?.garment==='shawl';
  const featured=actor.featured!==false&&(actor.featured===true||royal||officer||['scout','engineer','healer','mother','child'].includes(role)||actor.id==='store-guard'||actor.id==='woundedEnemy');
  // Stable detail by cast identity, not a per-frame projected-size threshold.
  const detail=actor.detail!==0&&featured;
  const sides=detail?12:6;
  const palette={...(resident?.palette||STORY_ACTOR_PALETTES[role]||STORY_ACTOR_PALETTES.civilian)};
  if(rawRole==='enemy'){palette.cloth='#a45b48';palette.dark='#633b34';palette.trim='#c7a579';}
  if(typeof actor.color==='string')palette.cloth=actor.color;
  const variation=storyActorHash(actor.id);
  // Rank-and-file soldiers and guards each get their own face, helm, build and
  // tabard trim so a line of them no longer reads as one copied model.
  const trooper=!featured&&!resident&&(role==='soldier'||role==='guard');
  if(trooper){
    const roll=k=>storyActorHash(actor.id+':'+k);
    palette.skin=['#e1b18b','#cc9977','#b98061','#a06b4d','#8a5a40'][Math.floor(roll('skin')*5)];
    palette.hair=['#2f241d','#4a352b','#5b4030','#7a6850'][Math.floor(roll('hair')*4)];
    palette.helm=Math.floor(roll('helm')*4);
    palette.facial=roll('facial')>.78?2:roll('facial')>.5?1:0;
    palette.hem=roll('hem')>.5;
    build=.95+roll('build')*.10;
  }
  if(!featured&&!resident&&!trooper){
    if(variation>.66)palette.skin='#b98061';
    else if(variation<.25)palette.skin='#e1b18b';
  }
  const skin=palette.skin,leather='#654639',iron='#758491',darkIron='#435465',gold=palette.trim;
  const scale=Number.isFinite(actor.scale)?actor.scale:(child?.62:1);
  const heading=Number.isFinite(actor.heading)?actor.heading:0,c=Math.cos(heading),s=Math.sin(heading);
  const root=[actor.x,actor.y,Number(actor.z)||0];
  const pose=storyActorPose(actor,time),{hip,feet,lean,shoulderZ,shoulders,hands}=pose;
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
  function loft(rows,color,count=sides,rotation=Math.PI/4,bind){
    const soft=detail&&mesh.surfaceQuad&&!Array.isArray(color)&&[skin,palette.cloth,palette.dark].includes(color);
    const rings=rows.map(([z,rx,ry,x=0,y=0])=>Array.from({length:count},(_,i)=>{
      const t=rotation+i*Math.PI*2/count,p=[x+Math.cos(t)*rx,y+Math.sin(t)*ry,z];
      return bind?bind(p):p;
    }));
    const normal=soft?rings.map((ring,row)=>ring.map((p,i)=>{
      const before=ring[(i+count-1)%count],after=ring[(i+1)%count];
      const lower=rings[Math.max(0,row-1)][i],upper=rings[Math.min(rings.length-1,row+1)][i];
      const local=storyActorUnit(storyActorCross(after.map((v,j)=>v-before[j]),upper.map((v,j)=>v-lower[j])));
      return [local[0]*c-local[1]*s,local[0]*s+local[1]*c,local[2]];
    })):null;
    let previous;
    for(let j=0;j<rows.length;j++){
      const ring=rings[j];
      if(previous)for(let i=0;i<count;i++){
        const next=(i+1)%count,vertices=[previous[i],previous[next],ring[next],ring[i]];
        if(soft)mesh.surfaceQuad(vertices.map(point),[normal[j-1][i],normal[j-1][next],normal[j][next],normal[j][i]],color);
        else face(vertices,Array.isArray(color)?color[(i+j)%color.length]:color);
      }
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

  if(actor.distantSilhouette){
    // Preserve the pose, stride and palette without subpixel face, seams
    // or accessories in the distant establishing view.
    const span=child?.78:1,top=[lean,hip[1],shoulderZ],head=[lean,hip[1],shoulderZ+.27];
    tube(hip,top,.17*span,palette.cloth,.23*span,4);
    tube([lean,hip[1],shoulderZ+.12],head,.115*span,skin,.122*span,4);
    tube(head,[lean,hip[1],shoulderZ+.33],.123*span,palette.hair||palette.dark,.075*span,4);
    for(let i=0;i<2;i++){
      tube([hip[0],hip[1]+(i?1:-1)*.095,hip[2]],feet[i],.082*span,palette.dark,.064*span,4);
      tube(shoulders[i],hands[i],.066*span,palette.cloth,.054*span,4);
    }
    return;
  }

  const standingHem=role==='healer'||resident?.garment==='wrap'?.35:.23;
  const skirtHem=storySkirtHem(pose,standingHem);
  const gear=warrior&&role!=='archer'?storyGearPose(actor,pose):null;

  const shoulderSpan=shoulders[1][1]-shoulders[0][1];
  function chestPoint([x,y,z]){
    const influence=storyActorClamp((z-hip[2]-.04)/(shoulderZ-hip[2]-.04),0,1);
    const side=(y-hip[1])*influence/shoulderSpan;
    return [x+side*(shoulders[1][0]-shoulders[0][0]),y,z+side*(shoulders[1][2]-shoulders[0][2])];
  }

  function mantle(simple){
    const cloth=resident?.garment==='shawl'?{field:palette.dark,border:palette.trim,drop:.205,bias:.085}:STORY_MANTLES[role];
    if(!cloth)return;
    const {field,border,drop,bias}=cloth;
    const n=simple?8:16;
    let previous;
    for(const [row,rx,ry] of [[0,.119,.138],[.33,.195,.295],[.91,.242,.345],[1,.245,.343]]){
      const ring=[];
      for(let i=0;i<n;i++){
        const a=i*2*Math.PI/n,forward=Math.cos(a),side=Math.sin(a);
        const length=drop*(.33+.67*forward*forward)+bias*side;
        const ridge=row*.012*Math.cos(a*6);
        const lag=simple?[0,0,0]:storyActorFabric(pose,time,side,row);
        ring.push(chestPoint([lean+(rx+ridge+(warrior?.050*row:0))*forward+lag[0]*.18,
          hip[1]+(ry+ridge)*(child?.78:1.05)*side*build+lag[1]*.22,shoulderZ+.088-row*(.09+length)+lag[2]*.4]));
      }
      if(previous)for(let i=0;i<n;i++){
        const j=(i+1)%n;
        const colour=row===1?border:role==='king'&&row===.33?'#dac8a1':field;
        panel([previous[i],previous[j],ring[j],ring[i]],colour);
        if(royal&&!simple&&row===.91){
          const a=storyActorMix(previous[i],ring[i],.80),b=storyActorMix(previous[j],ring[j],.80);
          const c=storyActorMix(previous[i],ring[i],.89),d=storyActorMix(previous[j],ring[j],.89);
          const lift=p=>[p[0]+.004*Math.cos((i+.5)*2*Math.PI/n),p[1]+.004*Math.sin((i+.5)*2*Math.PI/n),p[2]+.002];
          panel([a,b,d,c].map(lift),border);
        }
      }
      previous=ring;
    }
    if(!simple&&(royal||role==='scout')){
      const centre=chestPoint([lean+.24,hip[1],shoulderZ-drop*.75]);
      const radius=royal?.061:.038;
      const edge=Array.from({length:8},(_,i)=>{
        const a=i*Math.PI/4;
        return [centre[0]+.010,centre[1]+Math.cos(a)*radius,centre[2]+Math.sin(a)*radius*1.2];
      });
      const peak=[centre[0]+.035,centre[1],centre[2]];
      for(let i=0;i<8;i++)face([edge[i],edge[(i+1)%8],peak],i%4<2?gold:'#a67949');
      oval(peak,[.016,.022,.027],role==='queen'?'#53aca0':role==='king'?'#ae5747':palette.dark,6);
    }
  }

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
    if(!detail||!mesh.surfaceQuad){
      const widest=storyActorMix(a,b,bulge);
      tube(a,widest,startRadius,color,fullRadius);
      tube(widest,b,fullRadius,color,endRadius);
      return;
    }
    // One rounded muscle/sleeve surface replaces two sharply joined cones.
    // Smooth only around its circumference; cuffs and metal stay separate.
    const along=storyActorUnit(b.map((v,i)=>v-a[i]));
    const side=storyActorUnit(storyActorCross(along,Math.abs(along[2])<.9?[0,0,1]:[0,1,0]));
    const up=storyActorCross(along,side),n=8;
    const rows=[[0,startRadius],[bulge,fullRadius],[.72,fullRadius*.60+endRadius*.40],[1,endRadius]];
    const rings=rows.map(([t,r])=>Array.from({length:n},(_,i)=>{
      const angle=i*2*Math.PI/n,normal=side.map((v,j)=>v*Math.cos(angle)+up[j]*Math.sin(angle));
      const centre=storyActorMix(a,b,t);
      return {p:point(centre.map((v,j)=>v+r*normal[j])),n:[normal[0]*c-normal[1]*s,normal[0]*s+normal[1]*c,normal[2]]};
    }));
    for(let row=1;row<rings.length;row++)for(let i=0;i<n;i++){
      const j=(i+1)%n,vertices=[rings[row-1][i],rings[row-1][j],rings[row][j],rings[row][i]];
      mesh.surfaceQuad(vertices.map(v=>v.p),vertices.map(v=>v.n),color);
    }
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
    const touch=actor.contacts?.[side],tapping=pose.action==='tap'&&side===0;
    const gripping=touch||actor.heldItem||actor.handTarget||['pull','carry','work','attack','shield'].includes(pose.action)||
      (side===1&&role==='king')||(side===1&&role==='archer');
    const tapWeight=tapping?Math.max(...FILM_BOWL_KNOCKS.map(at=>storyActorEase(1-Math.abs(time-at)/.24))):0;
    const curl=tapping?.88+.48*tapWeight:gripping?.90+.34*(actor.gripPressure||0):.34;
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
    const base=at(-.018,.031,.002),knuckle=at(.006,.058,.009);
    const tip=gripping?storyActorAdd(hand,storyContactFinger(arm,'thumb',size)):at(.032,.061,.022);
    tube(base,knuckle,.016*size,skin,.014*size,4);
    tube(knuckle,tip,.014*size,skin,.010*size,4);
  }

  function drapedSkirt(){
    const rings=storySkirtRings(pose,time,standingHem,build);
    for(let row=1;row<rings.length;row++){
      const previous=rings[row-1],ring=rings[row];
      for(let i=0;i<ring.length;i++){
        const j=(i+1)%ring.length;
        panel([previous[i],previous[j],ring[j],ring[i]],
          row===rings.length-1?palette.trim:i%6===3?palette.dark:palette.cloth);
      }
    }
  }

  function drawModernWardrobe(){
    const gown=modernCostume==='hospital-gown',uniform=modernCostume==='hospital-uniform';
    const dress=gown||/dress|shawl/.test(modernCostume)||resident?.garment==='wrap'||resident?.garment==='shawl';
    const tailored=!gown&&!uniform&&(/suit|business/.test(modernCostume)||resident?.garment==='vest');
    const work=modernCostume==='work-shirt',simple=actor.detail===0;
    const width=(dress?.238:.263)*build,front=(gown?.202:tailored?.207:.194)*Math.sqrt(build);
    const cloth=palette.cloth,lining=palette.dark,shirt=tailored?'#e6e4dc':uniform?'#d6e6e2':palette.trim;
    const hem=storySkirtHem(pose,gown?.32:.39);
    const shoe=work?'#4b443e':'#33343b';

    // Low shoes have a thin sole, a heel and a shaped vamp. Keeping the same
    // ankle transform as the gait preserves the authored foot plants.
    function shoeAt(side){
      const ankle=feet[side],pitch=pose.footPitch[side],yaw=pose.footYaw[side];
      const cp=Math.cos(pitch),sp=Math.sin(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw);
      const contour=[[-.10,-.055],[-.065,-.078],[.125,-.083],[.203,-.045],[.203,.045],[.125,.083],[-.065,.078],[-.10,.055]];
      let previous;
      for(const [row,[z,w,dx]] of [[-.098,1,0],[-.077,1,0],[-.020,.88,-.008],[.049,.48,-.045]].entries()){
        const ring=contour.map(([x,y])=>{
          const along=x*w+dx,across=y*w,horizontal=along*cp-z*sp;
          return [ankle[0]+horizontal*cy-across*sy,ankle[1]+horizontal*sy+across*cy,ankle[2]+along*sp+z*cp];
        });
        if(previous)for(let i=0;i<ring.length;i++)face([previous[i],previous[(i+1)%ring.length],ring[(i+1)%ring.length],ring[i]],row===1?'#22252b':shoe);
        if(row===3)face(ring,shoe);
        previous=ring;
      }
    }
    for(let side=0;side<2;side++){
      const ankle=feet[side],top=[hip[0],hip[1]+(side?.145:-.145),hip[2]];
      const knee=storyActorJoint(top,ankle,.455,.465,[1,0,0]);
      if(!dress){
        shapedLimb(top,knee,.27,.112*build,.127*build,.087*build,lining);
        shapedLimb(knee,ankle,.25,.086*build,.099*build,.073*build,lining);
        // A sewn trouser hem sits above the shoe instead of a leather greave.
        tube(storyActorMix(knee,ankle,.88),storyActorMix(knee,ankle,.985),.075*build,lining,.075*build,simple?5:8);
      }else{
        const visible=storySkirtShin(knee,ankle,hem);
        if(visible)shapedLimb(visible,ankle,.30,.066*build,.073*build,.046*build,skin);
      }
      shoeAt(side);
    }

    loft([[hip[2]-.075,front*.96,width*.95,0,hip[1]],[hip[2]+.14,front*.80,width*.83,lean*.30,hip[1]],
      [shoulderZ-.18,front*1.02,width*1.02,lean*.81,hip[1]],[shoulderZ-.048,front*.95,width*1.08,lean*.96,hip[1]],
      [shoulderZ+.036,.105,width*.57,lean+.005,hip[1]]],cloth,simple?6:12,Math.PI/12,chestPoint);
    if(dress){
      const rings=storySkirtRings(pose,time,gown?.32:.39,build*.94).map(ring=>ring.map(p=>
        actor.action==='lie'||actor.recline?[Math.max(-.25,p[0]),p[1],p[2]]:p));
      for(let row=1;row<rings.length;row++)for(let i=0;i<rings[row].length;i++){
        const j=(i+1)%rings[row].length;
        face([rings[row-1][i],rings[row-1][j],rings[row][j],rings[row][i]],cloth);
      }
      if(!gown)loft([[hip[2]+.035,front*.98,width*.93,lean*.10,hip[1]],
        [hip[2]+.067,front*.98,width*.93,lean*.10,hip[1]]],lining,simple?6:12,Math.PI/12);
    }else if(tailored){
      // Jacket skirts cover the waistband, with an open centre and two vents.
      for(const sign of [-1,1]){
        const from=[.177,hip[1]+sign*.044,hip[2]+.085],to=[.215,hip[1]+sign*.047,hip[2]-.19];
        face([from,[.075,hip[1]+sign*width,hip[2]+.085],[.09,hip[1]+sign*width*1.02,hip[2]-.16],to],cloth);
      }
    }

    const chest=(x,y,z)=>chestPoint([x,hip[1]+y,z]);
    if(tailored){
      // A pale shirt and notched lapels follow the breast and torso lean.
      face([chest(lean+.115,-.085,shoulderZ+.02),chest(lean+.115,.085,shoulderZ+.02),
        chest(lean*.48+.178,.046,hip[2]+.16),chest(lean*.48+.178,-.046,hip[2]+.16)],shirt);
      for(const sign of [-1,1]){
        face([chest(lean+.122,sign*.078,shoulderZ+.027),chest(lean+.144,sign*.174,shoulderZ-.039),
          chest(lean*.82+.188,sign*.112,shoulderZ-.18),chest(lean*.39+.195,sign*.025,hip[2]+.17)],lining);
        face([chest(lean+.128,sign*.070,shoulderZ+.024),chest(lean+.151,sign*.127,shoulderZ-.022),
          chest(lean+.164,sign*.057,shoulderZ-.077)],shirt);
      }
      if(!dress){
        face([chest(lean+.154,0,shoulderZ-.021),chest(lean+.166,.023,shoulderZ-.053),
          chest(lean*.46+.188,.027,hip[2]+.21),chest(lean*.39+.196,0,hip[2]+.155),
          chest(lean*.46+.188,-.027,hip[2]+.21),chest(lean+.166,-.023,shoulderZ-.053)],palette.trim);
      }
      if(!simple){
        oval(chest(lean*.25+.204,.028,hip[2]+.104),[.008,.014,.014],lining,6);
        face([chest(lean*.80+.169,-.19,shoulderZ-.17),chest(lean*.80+.194,-.107,shoulderZ-.17),
          chest(lean*.77+.191,-.107,shoulderZ-.185),chest(lean*.77+.166,-.19,shoulderZ-.185)],lining);
      }
    }else{
      // Bound neckline; no medieval lace, diagonal sash or belt buckle.
      loft([[shoulderZ+.008,.111,.143,lean+.009,hip[1]],
        [shoulderZ+.041,.101,.121,lean+.009,hip[1]]],gown?'#d4dfda':lining,simple?6:10,Math.PI/10);
      if(!gown&&!dress){
        const a=chest(lean+.127,0,shoulderZ+.016),b=chest(lean*.15+front+.009,0,hip[2]+.015);
        face([[a[0],a[1]-.010,a[2]],[a[0],a[1]+.010,a[2]],[b[0],b[1]+.010,b[2]],[b[0],b[1]-.010,b[2]]],lining);
        if(!simple)for(const f of [.25,.49,.72])oval(storyActorMix(a,b,f),[.009,.007,.007],shirt,5);
      }
      if(uniform&&!simple){
        // Small unlettered clipped badge, attached to the actual uniform.
        const p=chest(lean*.87+.176,-.133,shoulderZ-.14);
        box(p,[.014,.072,.092],'#eaf0e8');
        box([p[0]+.009,p[1],p[2]+.022],[.008,.054,.013],'#6d8e97');
      }
      if(modernCostume==='home-shawl'){
        for(const sign of [-1,1])face([chest(lean+.084,sign*.104,shoulderZ+.044),
          chest(lean+.068,sign*.285,shoulderZ-.032),chest(lean*.34+.185,sign*.153,hip[2]+.10),
          chest(lean*.45+.202,sign*.077,hip[2]+.16)],lining);
      }
    }

    for(let side=0;side<2;side++){
      const shoulder=shoulders[side],arm=storyActorArm(shoulder,hands[side],side,pose.running),{elbow,wrist}=arm;
      const radius=(dress?.082:.094)*build;
      shapedLimb(shoulder,elbow,.30,radius*.96,radius*1.07,radius*.78,cloth);
      oval(shoulder,[radius*.98,radius*1.03,radius*.88],cloth,simple?6:8);
      shapedLimb(elbow,wrist,.31,radius*.70,radius*.78,radius*.44,skin);
      const sleeve=gown?.16:uniform?.22:work?.48:.91;
      if(!simple||sleeve>.5){
        shapedLimb(elbow,storyActorMix(elbow,wrist,sleeve),.23,radius*.83,radius*.87,radius*(sleeve>.5?.59:.77),cloth);
        const end=storyActorMix(elbow,wrist,sleeve);
        tube(storyActorMix(elbow,wrist,sleeve-.055),end,radius*(sleeve>.5?.62:.80),tailored?shirt:lining,radius*(sleeve>.5?.62:.80),simple?5:8);
      }
      if(gown&&side===0)tube(storyActorMix(elbow,wrist,.90),storyActorMix(elbow,wrist,.965),.052,'#e1eae2',.050,6);
      sculptHand(side,arm);
    }
    tube([lean,hip[1],shoulderZ+.025],[lean+.012,hip[1]*.72,shoulderZ+.20],.085,skin,.082,simple?6:10);
    drawStoryHead(mesh,actor,pose,role,palette,simple?0:detail?2:1,point,time);
    if(actor.bandaged)drawBandage(simple);
    drawCargo();
  }

  if(modernCostume){drawModernWardrobe();return;}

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
      if(!skirted)tube(top,knee,.12,palette.dark,.10,3);
      const shin=skirted?storySkirtShin(knee,ankle,skirtHem):knee;
      if(shin)tube(shin,ankle,.09,leather,.075,3);
      boot(side,true);
      const {elbow,wrist}=storyActorArm(shoulders[side],hands[side],side,pose.running);
      tube(shoulders[side],elbow,.105,warrior?iron:palette.cloth,.075,3);
      tube(elbow,wrist,.070,warrior?darkIron:skin,.045,3);
      tube(wrist,hands[side],.045,skin,.040,3);
    }
    const breadth=(shoulders[1][1]-shoulders[0][1])/2;
    loft([[hip[2]-.15,.21,breadth*.90,0,hip[1]],[hip[2]+.14,.16,breadth*.77,lean*.3,hip[1]],
      [shoulderZ-.06,.20,breadth*1.06,lean,hip[1]],[shoulderZ+.04,.12,breadth*.68,lean,hip[1]]],warrior?iron:palette.cloth,5);
    if(skirted)drapedSkirt();
    mantle(true);
    if(resident)drawStoryVillageClothes(actor,pose,true,{face,loft,tube,oval,box,chestPoint});
    drawStoryHead(mesh,actor,pose,role,palette,0,point,time);
    if(royal){
      panel([[lean-.19,-.31,shoulderZ],[lean-.19,.31,shoulderZ],[-.38,.38,.37],[-.38,-.38,.37]],palette.dark);
    }else if(officer)panel([[lean-.19,-.30,shoulderZ],[lean-.19,.30,shoulderZ],[-.38,.34,.44],[-.38,-.34,.44]],palette.cloth);
    if(gear)drawKit(true);
    if(actor.bandaged)drawBandage(true);
    drawCargo();
    return;
  }

  // Soft, faceted contact shadow; no transparent depth sorting or random jitter.
  const shadowRadius=(warrior?.42:.34)*scale;
  const shadowCenter=[root[0]+.08*scale,root[1]-.03*scale,root[2]+.055];
  for(let k=0;k<12&&actor.action!=='lie'&&!actor.recline;k++){
    const a=k*Math.PI/6,b=(k+1)*Math.PI/6;
    mesh.tri(shadowCenter,[shadowCenter[0]+Math.cos(a)*shadowRadius,shadowCenter[1]+Math.sin(a)*shadowRadius*.65,shadowCenter[2]],
      [shadowCenter[0]+Math.cos(b)*shadowRadius,shadowCenter[1]+Math.sin(b)*shadowRadius*.65,shadowCenter[2]],'#4d5946');
  }

  // Feet remain tied to gait contacts. Knees bend rather than pivoting whole legs.
  for(let side=0;side<2;side++){
    const lateral=side===0?-.145:.145;
    const top=[hip[0],hip[1]+lateral,hip[2]],ankle=feet[side];
    const knee=storyActorJoint(top,ankle,.455,.465,[1,0,0]);
    const thigh=(child?.107:warrior?.136:.121)*build;
    if(!skirted)shapedLimb(top,knee,.28,thigh*.90,thigh,thigh*.70,palette.dark);
    const shin=skirted?storySkirtShin(knee,ankle,skirtHem):knee;
    if(shin)shapedLimb(shin,ankle,.33,thigh*.71,thigh*.86,thigh*.54,warrior?darkIron:palette.dark);
    if(warrior)oval([knee[0]+.04,knee[1],knee[2]],[.087,.094,.095],iron,detail?6:5);
    if(detail&&!skirted)tube(storyActorMix(knee,ankle,.61),storyActorMix(knee,ankle,.76),thigh*.76,leather,thigh*.69);
    if(!skirted&&!warrior){
      // Trousers blouse slightly over a folded boot cuff.
      tube(storyActorMix(knee,ankle,.50),storyActorMix(knee,ankle,.66),thigh*.80,palette.dark,thigh*.76,6);
      tube(storyActorMix(knee,ankle,.66),storyActorMix(knee,ankle,.80),thigh*.78,'#4c392f',thigh*.70,6);
      tube(storyActorMix(knee,ankle,.655),storyActorMix(knee,ankle,.685),thigh*.82,'#7b5a45',thigh*.80,6);
    }
    if(warrior){
      // Riveted greaves with a hinged knee cop and a turned leather boot top.
      tube(storyActorMix(knee,ankle,.10),storyActorMix(knee,ankle,.62),thigh*.80,iron,thigh*.66,6);
      tube(storyActorMix(knee,ankle,.62),storyActorMix(knee,ankle,.80),thigh*.76,'#4c392f',thigh*.68,6);
      tube(storyActorMix(knee,ankle,.60),storyActorMix(knee,ankle,.64),thigh*.84,gold,thigh*.84,6);
    }
    boot(side,false);
  }

  // Clothing has separate hem, waist, breast and shoulder volumes.
  const bodyFront=(warrior?.22:female?.18:.20)*Math.sqrt(build);
  const width=(child?.199:warrior?.286:role==='scout'?.228:female?.242:.256)*build;
  const shirtColor=warrior?darkIron:palette.cloth;
  loft([[hip[2]-.10,bodyFront*.92,width,0,hip[1]],[hip[2]+.13,bodyFront*.76,width*.82,lean*.30,hip[1]],
    [shoulderZ-.18,bodyFront*1.05,width*1.05,lean*.81,hip[1]],[shoulderZ-.055,bodyFront*.99,width*1.12,lean*.94,hip[1]],
    [shoulderZ+.042,.12,width*.58,lean,hip[1]]],shirtColor,sides,Math.PI/4,chestPoint);
  if(warrior){
    // Both halves of the cuirass meet at a raised ridge on the sternum.
    for(const side of [-1,1]){
      const plate=([x,y,z])=>chestPoint([x,hip[1]+side*y,z]);
      const collar=[lean+.187,.218,shoulderZ-.065],sternum=[lean+.259,0,shoulderZ-.16];
      const flank=[lean*.65+.174,.222,shoulderZ-.265],waist=[.185,.153,hip[2]+.09],keel=[.227,0,hip[2]+.052];
      face([collar,[lean+.202,.052,shoulderZ-.035],sternum,flank].map(plate),iron);
      face([flank,sternum,keel,waist].map(plate),rawRole.startsWith('enemy')?'#686e77':'#647989');
      if(role!=='enemyCommander')tube(plate(collar),plate([lean+.202,.052,shoulderZ-.035]),.012,gold,.012,4);
      if(detail){
        const top=[lean*.44+.221,0,hip[2]+.217],corner=[lean*.44+.190,.171,hip[2]+.248];
        face([top,corner,[corner[0],corner[1],corner[2]-.019],[top[0],0,top[2]-.019]].map(plate),gold);
      }
    }
    loft([[hip[2]-.32,.22,.29],[hip[2]+.04,.18,.23]],palette.cloth,6);
    if(palette.hem)loft([[hip[2]-.32,.222,.292],[hip[2]-.265,.214,.282]],gold,6);
    if(detail)for(let k=-1;k<=1;k++)panel([[.223,k*.14-.045,hip[2]-.29],[.223,k*.14+.045,hip[2]-.29],[.20,k*.12+.04,hip[2]-.02],[.20,k*.12-.04,hip[2]-.02]],darkIron);
  } else if(skirted){
    drapedSkirt();
    if(role==='queen'){
      panel([[.19,-.07,hip[2]+.08],[lean+.20,-.10,shoulderZ-.08],[lean+.20,.10,shoulderZ-.08],[.19,.07,hip[2]+.08]],palette.dark);
    }
  } else {
    // Tunic skirt: a flared hem with soft folds, side vents and a trim band.
    const fold=(amp,seed)=>p=>{
      const a=Math.atan2(p[1]-hip[1],p[0]),k=1+amp*Math.sin(a*5+seed);
      return [p[0]*k,hip[1]+(p[1]-hip[1])*k,p[2]];
    };
    const seed=storyActorHash(actor.id)*6.28;
    const hemZ=hip[2]-.255;
    loft([[hemZ,.255,.315],[hemZ+.07,.236,.292],[hip[2]-.06,.205,.255],[hip[2]+.08,.18,.23]],palette.cloth,12,Math.PI/12,fold(.040,seed));
    loft([[hemZ,.256,.316],[hemZ+.038,.246,.304]],palette.dark,12,Math.PI/12,fold(.040,seed));
    if(detail)panel([[.227,-.08,hip[2]-.21],[.227,.08,hip[2]-.21],[lean+.20,.06,shoulderZ-.07],[lean+.20,-.06,shoulderZ-.07]],palette.dark);
  }
  if(royal){
    // Each brocade panel hangs from one side of the sash. The leading knee
    // lifts its own hem, leaving the space between the two legs open.
    for(const sign of [-1,1]){
      const foot=feet[sign<0?0:1],lag=storyActorFabric(pose,time,sign,1);
      const high=[.208,hip[1]+sign*.11,hip[2]+.10];
      const low=[(role==='queen'?.327:.269)+Math.max(0,foot[0])*.18+lag[0]*.19,
        sign*.12+lag[1]*.50,Math.max(.14,hip[2]-(role==='queen'?.60:.43))+lag[2]];
      const clothPoint=(u,v)=>{
        const p=storyActorMix(high,low,v);
        return [p[0]+.014*(1-u*u),p[1]+u*(.071+.021*v),p[2]+v*.047*Math.abs(u)];
      };
      for(const [a,b,colour] of [[-1,-.80,gold],[-.80,.80,palette.dark],[.80,1,gold]])
        panel([clothPoint(a,0),clothPoint(b,0),clothPoint(b,1),clothPoint(a,1)],colour);
      const mark=(u,v)=>{const p=clothPoint(u,v);p[0]+=.006;return p;};
      panel([mark(0,.54),mark(.40,.67),mark(0,.82),mark(-.40,.67)],gold);
    }
  }
  if(role==='healer'){
    const collar=palette.trim;
    loft([[shoulderZ-.079,.193,width*.99,lean,hip[1]],[shoulderZ-.023,.184,width*1.01,lean,hip[1]],
      [shoulderZ+.059,.107,.122,lean+.018,hip[1]]],collar,8);
    const end=.16;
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
      // A narrow woven border follows the last free row as the cloak settles.
      for(let i=0;i<6;i+=2){
        const a=previous[i],b=previous[i+1],mid=storyActorMix(a,b,.5);
        panel([[a[0]-.008,a[1],a[2]+.05],[mid[0]-.012,mid[1],mid[2]+.095],
          [b[0]-.008,b[1],b[2]+.05],[mid[0]-.012,mid[1],mid[2]+.023]],gold);
      }
    }
  }
  mantle(!detail);
  if(resident)drawStoryVillageClothes(actor,pose,false,{face,loft,tube,oval,box,chestPoint});

  // ---- Round 3 clothing detail -------------------------------------------
  if(!warrior&&!child){
    // Open collar with a lace-up placket, so the neck reads as a garment edge.
    loft([[shoulderZ-.012,.128,width*.52,lean,hip[1]],[shoulderZ+.040,.112,.150,lean+.006,hip[1]],
      [shoulderZ+.078,.100,.118,lean+.010,hip[1]]],royal?gold:palette.dark,8,Math.PI/8);
    if(!female){
      panel([[lean+.192,hip[1]-.052,shoulderZ+.010],[lean+.192,hip[1]+.052,shoulderZ+.010],[lean+.214,hip[1],shoulderZ-.150]],skin);
      for(let k=0;k<3;k++){
        const z=shoulderZ-.02-k*.045,w=.040-k*.008;
        tube([lean+.206-k*.003,hip[1]-w,z],[lean+.206-k*.003,hip[1]+w,z-.03],.007,palette.trim,.007,3);
        tube([lean+.206-k*.003,hip[1]+w,z],[lean+.206-k*.003,hip[1]-w,z-.03],.007,palette.trim,.007,3);
      }
    }
  }
  if(warrior){
    // Gorget and a turned-down collar of the tabard, plus a belt tail.
    loft([[shoulderZ-.045,.150,width*.60,lean,hip[1]],[shoulderZ+.040,.118,.158,lean+.008,hip[1]]],iron,8,Math.PI/8);
    loft([[shoulderZ+.034,.121,.161,lean+.008,hip[1]],[shoulderZ+.052,.116,.152,lean+.010,hip[1]]],gold,8,Math.PI/8);
    panel([[bodyFront+lean*.15+.016,hip[1]+.018,hip[2]+.085],[bodyFront+lean*.15+.016,hip[1]+.060,hip[2]+.085],
      [bodyFront+lean*.15+.030,hip[1]+.062,hip[2]-.115],[bodyFront+lean*.15+.030,hip[1]+.020,hip[2]-.115]],leather);
    if(trooper||role==='soldier'||role==='guard'){
      // Quartered badge on the tabard in the unit colour.
      const rx=.22-(hip[2]-.12-(hip[2]-.32))/.36*.04,xf=rx*.866+.006,ym=hip[1];
      panel([[xf,ym,hip[2]-.045],[xf,ym+.058,hip[2]-.125],[xf,ym,hip[2]-.205],[xf,ym-.058,hip[2]-.125]],gold);
      panel([[xf+.003,ym,hip[2]-.075],[xf+.003,ym+.032,hip[2]-.125],[xf+.003,ym,hip[2]-.175],[xf+.003,ym-.032,hip[2]-.125]],palette.dark);
    }
  }
  if(!warrior){
    // Belt tail and a side pouch, shifted to alternate sides between people.
    const pouchSide=storyActorHash(actor.id+':pouch')>.5?1:-1;
    if(role!=='healer'&&role!=='engineer'){
      panel([[bodyFront+lean*.15+.020,hip[1]-.020,hip[2]+.085],[bodyFront+lean*.15+.020,hip[1]+.020,hip[2]+.085],
        [bodyFront+lean*.15+.034,hip[1]+.026,hip[2]-.080],[bodyFront+lean*.15+.034,hip[1]-.026,hip[2]-.080]],leather);
      if(!female&&role!=='scout'&&!resident&&!royal)
        box([.010,hip[1]+pouchSide*(width*.98),hip[2]+.000],[.105,.065,.125],'#5b4033');
    }
  }
  if(royal){
    // Jewelled chain across the chest with a pendant.
    const left=[lean+.205,hip[1]-.140,shoulderZ-.040],right=[lean+.205,hip[1]+.140,shoulderZ-.040];
    let prev=left;
    for(let k=1;k<=6;k++){
      const u=k/6,pt=[lean+.208+.020*Math.sin(u*Math.PI),hip[1]+(u-.5)*.28,shoulderZ-.040-.115*Math.sin(u*Math.PI)];
      tube(prev,pt,.0085,gold,.0085,4);prev=pt;
    }
    oval([lean+.230,hip[1],shoulderZ-.162],[.017,.021,.027],role==='queen'?'#53aca0':'#b04e47',6);
    if(role==='king'){
      // Ermine collar over the shoulders.
      loft([[shoulderZ-.070,.150,.285,lean,hip[1]],[shoulderZ-.010,.135,.250,lean+.004,hip[1]],[shoulderZ+.040,.118,.170,lean+.008,hip[1]]],'#eee7d6',12,Math.PI/12);
      for(let k=0;k<6;k++){const a=Math.PI*(.25+.5*k/5)*(k%2?1:-1)*0+(-.9+k*.36);
        panel([[lean+.150*Math.cos(a)+.012,hip[1]+.285*Math.sin(a),shoulderZ-.055],[lean+.150*Math.cos(a)+.012,hip[1]+.285*Math.sin(a)+.018,shoulderZ-.085],
          [lean+.150*Math.cos(a)+.012,hip[1]+.285*Math.sin(a)-.018,shoulderZ-.085]],'#2d2926');}
    }
  }

  for(let side=0;side<2;side++){
    const shoulder=shoulders[side],hand=hands[side];
    const limb=storyActorArm(shoulder,hand,side,pose.running),{elbow,wrist}=limb;
    const arm=(child?.076:warrior?.104:.091)*build;
    shapedLimb(shoulder,elbow,.26,arm*.90,arm*1.06,arm*.74,warrior?iron:palette.cloth);
    shapedLimb(elbow,wrist,.32,arm*.72,arm*.85,arm*.43,warrior?darkIron:skin);
    if(warrior){
      oval(shoulder,[.141,.135,.108],iron,detail?9:6);
      if(officer)tube(storyActorMix(shoulder,elbow,.20),storyActorMix(shoulder,elbow,.29),.120,gold,.111,8);
    }else{
      oval(shoulder,[arm,arm*1.05,arm*.82],palette.cloth,detail?8:6);
      if(detail)tube(storyActorMix(shoulder,elbow,.68),storyActorMix(shoulder,elbow,.76),arm*.89,
        royal?gold:palette.dark,arm*.85,6);
    }
    if(detail)tube(storyActorMix(elbow,wrist,.64),storyActorMix(elbow,wrist,.92),warrior?.072:.060,leather,warrior?.053:.048,5);
    if(actor.costume==='hospital-gown'&&side===0)
      tube(storyActorMix(elbow,wrist,.90),storyActorMix(elbow,wrist,.965),.058,'#dae6df',.055,6);
    if(!warrior){
      // Sleeve continues past the elbow: rolled to mid-forearm for workers,
      // long to the wrist with a banded cuff for royalty.
      const long=royal||role==='healer'||role==='mother';
      const end=long?.90:.40;
      tube(elbow,storyActorMix(elbow,wrist,end),arm*.93,palette.cloth,arm*(long?.70:.80),detail?8:6);
      const cuffA=storyActorMix(elbow,wrist,end-.06),cuffB=storyActorMix(elbow,wrist,end+.02);
      tube(cuffA,cuffB,arm*(long?.76:.86),royal?gold:long?palette.trim:palette.dark,arm*(long?.76:.86),detail?8:6);
    }else{
      // Vambrace with a gold edge and a quilted arming sleeve at the elbow.
      tube(storyActorMix(elbow,wrist,.04),storyActorMix(elbow,wrist,.32),arm*.92,'#3b4a5a',arm*.84,6);
      tube(storyActorMix(elbow,wrist,.58),storyActorMix(elbow,wrist,.64),arm*.62,gold,arm*.60,6);
    }
    sculptHand(side,limb);
  }

  // The head turns independently to a partner and nods only during the proper cue.
  const neck=[lean,hip[1],shoulderZ+.025];
  tube(neck,[lean+.012,hip[1]*.72,shoulderZ+.20],child?.079:.092,skin,.085);
  drawStoryHead(mesh,actor,pose,role,palette,detail?2:1,point,time);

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
      const hand=hands[0],angle=.56-pose.workLift*1.54;
      const end=[hand[0]+.31*Math.sin(angle),hand[1],hand[2]-.31*Math.cos(angle)];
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
    if(actor.stagedShield)return;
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
    if(actor.cargoProp)return;
    if(actor.heldItem==='sack')drawStorySupplyBag(mesh,point(pose.cargo),scale);
    if(actor.heldItem==='box')box(pose.cargo,[.44,.53,.44],'#ab8559');
  }
  function drawBandage(simple){
    const {elbow,wrist,thumb,palm}=storyActorArm(shoulders[0],hands[0],0,pose.running);
    const wrap=t=>storyActorMix(elbow,wrist,t);
    const progress=actor.wrap??1;
    if(progress<=0)return;
    const edge=.27+.52*progress;
    tube(wrap(.27),wrap(edge),.085,'#f4e5c8',.085-.011*progress,simple?4:8);
    if(simple)return;
    for(const t of [.35,.51,.67])if(t<edge)tube(wrap(t),wrap(Math.min(t+.053,edge)),.088-t*.013,'#cbbba1',.087-t*.013,8);
    if(progress<.985)return;
    const knot=storyActorAdd(wrap(.53),storyActorScale(thumb,.078));
    const end=storyActorAdd(knot,storyActorScale(palm,.055));end[2]-=.065;
    panel([knot,storyActorAdd(knot,storyActorScale(palm,.032)),end],'#e8d8b9');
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
  if(actor.bandaged)drawBandage(false);
  if(role==='scout'){
    box([-.21,.24,hip[2]+.04],[.14,.15,.22],leather);
    if(pose.action==='talk'||pose.action==='point'){
      const h=hands[1];tube([h[0],h[1]-.09,h[2]],[h[0],h[1]+.09,h[2]],.045,'#e9d8ab',.045,5);
    }
  }
}
