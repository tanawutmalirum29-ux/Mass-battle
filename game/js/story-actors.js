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

// Build the cloth on the same joints used to draw the legs. Each column
// crosses a thigh, turns over the knee and hangs down towards its own ankle.
function storySkirtRings(pose,knees,time,build,restHem,count){
  const {hip,feet}=pose,rings=[[],[],[],[],[]];
  const shinFraction=(restHem-.10)/(.54-.10);
  for(let i=0;i<count;i++){
    const angle=i*2*Math.PI/count,front=Math.cos(angle),side=Math.sin(angle);
    const leg=storyActorEase(.5+side),over=storyActorEase((front+.72)/1.72);
    const knee=storyActorMix(knees[0],knees[1],leg),ankle=storyActorMix(feet[0],feet[1],leg);
    const shin=storyActorMix(ankle,knee,shinFraction);
    const waist=[hip[0]+pose.lean*.15+.175*front,hip[1]+.224*build*side,hip[2]+.085];
    const kneeZ=Math.min(waist[2]-.045,knee[2]+.095);
    const backZ=hip[2]*.55;
    const fold=Math.cos(6*angle+.35);
    const lap=[hip[0]+(knee[0]-hip[0])*over+front*(.172+.016*fold),
      (knees[0][1]+knees[1][1])/2+side*((knees[1][1]-knees[0][1])/2+(.134+.012*fold)*build),
      backZ+(kneeZ-backZ)*over];
    const upper=storyActorMix(waist,lap,.47);
    upper[0]+=.048*front;upper[1]+=.047*build*side;upper[2]+=.010*over;
    const sway=storyActorFabric(pose,time,side,1);
    // The back falls from the hip, even when the forward knee is up.
    // A folded lower leg gathers the hem at the floor instead of lifting it.
    const heel=Math.min(hip[0],shin[0]);
    const hem=[heel+(shin[0]-heel)*over+front*(.197+.018*fold)+sway[0]*.40,
      (feet[0][1]+feet[1][1])*.5+side*((feet[1][1]-feet[0][1])*.5+(.153+.015*fold)*build)+sway[1]*.48,
      storyActorClamp(shin[2]-.30*Math.max(0,.91-hip[2])+sway[2],.045,lap[2]-.046)];
    const band=storyActorMix(hem,lap,Math.min(.42,.034/(lap[2]-hem[2])));
    [waist,upper,lap,band,hem].forEach((p,row)=>rings[row].push(p));
  }
  return rings;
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

function storyActorPose(actor,time) {
  const action=actor.action||'idle',age=Math.max(0,Number(actor.actionTime)||0);
  const resident=actor.villager;
  const identity=String(actor.id||actor.role||'person'),personality=storyMotionHash(identity);
  const offset=personality*Math.PI*2;
  const expression=storyActorExpression(actor,time,personality);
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
  const sway=transfer*gait.sway+(style==='limp'?.034*weight:0)+settling+brace*supportSide*(actor.support?.patient?.077:.035);
  hipHeight-=brace*(actor.support?.patient?.052:.037);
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
    hipHeight-=crouch*.52;lean+=crouch*.26;dip+=crouch*.08;
  }
  if(action==='inspect'){hipHeight-=.19;lean+=.24;dip+=.07;}
  const kneel=actor.wheelKneel||0;
  if(kneel){
    hipHeight+=(.49-hipHeight)*kneel;
    lean+=(.46-lean)*kneel;dip+=(.24-dip)*kneel;
    feet[0]=storyActorMix(feet[0],[-.27,-.185,.13],kneel);
    feet[1]=storyActorMix(feet[1],[.24,.185,.10],kneel);
    footPitch[0]-=.16*kneel;
  }
  if(actor.effort){
    hipHeight=Math.min(hipHeight,.96-actor.effort.crouch);
    lean+=actor.effort.lean;
    if(!movement){feet[0][0]-=.09;feet[1][0]+=.11;}
  }
  lean+=winded*.14;
  dip+=winded*.048;
  const atEase=!movement&&['idle','talk','point'].includes(action);
  if(atEase)lean+=expression.gesture*(actor.performance?.tone==='question'?.052:.034);
  const hip=[0,sway,hipHeight],shoulderZ=hipHeight+(actor.role==='child'?.52:.57)-dip;
  const cargo=[.44,0,.31+lift*(hipHeight+.18-.31)];
  const runDrive=running?storyActorClamp((feet[1][0]-feet[0][0])/gait.step,-1,1):0;
  const twist=(running?runDrive*weight*.042:armsBeat*(style==='carry'?.011:.034))+settling*.12+(atEase?.044*expression.gesture:0);
  const span=resident?.build ? .278*resident.build : actor.role==='child'?.215:actor.role==='scout'||actor.role==='healer'?.256:
    ['soldier','guard','enemy','commander','enemy-commander'].includes(actor.role)?.305:.278;
  const roll=transfer*(style==='limp'?.045:running?.009:.018)+settling*.24;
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
  // On a braced knee the remaining reach comes from folding the torso.
  const kneel=actor.wheelKneel||0;
  pose.lean+=shift[0];pose.hip[1]+=shift[1]*(1-.65*kneel);
  pose.hip[2]+=shift[2]*(1-kneel);pose.shoulderZ+=shift[2];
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
  for(const actor of actors){
    if(actor.visible===false||![actor.x,actor.y].every(Number.isFinite))continue;
    const partner=partners.get(actor.handWith||actor.handhold);
    drawStoryActor(mesh,partner&&partner.visible!==false?{...actor,handTarget:partner}:actor,time);
  }
}

function drawStoryActor(mesh,actor,time) {
  const rawRole=actor.role||'civilian';
  const role=rawRole==='enemy-commander'?'enemyCommander':rawRole==='enemy'?'soldier':actor.id==='mother'?'mother':rawRole;
  const child=role==='child',royal=role==='king'||role==='queen';
  const officer=role==='commander'||role==='enemyCommander';
  const warrior=officer||role==='soldier'||role==='guard'||role==='archer';
  const female=role==='queen'||role==='mother'||role==='healer';
  const resident=actor.villager,build=resident?.build??1;
  const skirted=female||resident?.garment==='wrap'||resident?.garment==='shawl';
  const featured=actor.featured!==false&&(actor.featured===true||royal||officer||['scout','engineer','healer','mother','child'].includes(role)||actor.id==='store-guard'||actor.id==='woundedEnemy');
  const detail=actor.detail!==0&&featured&&(actor.screenHeight??Infinity)>=110;
  const sides=detail?8:6;
  const palette={...(resident?.palette||STORY_ACTOR_PALETTES[role]||STORY_ACTOR_PALETTES.civilian)};
  if(rawRole==='enemy'){palette.cloth='#a45b48';palette.dark='#633b34';palette.trim='#c7a579';}
  if(typeof actor.color==='string')palette.cloth=actor.color;
  const variation=storyActorHash(actor.id);
  if(!featured&&!resident){
    if(variation>.66)palette.skin='#b98061';
    else if(variation<.25)palette.skin='#e1b18b';
  }
  const skin=palette.skin,leather='#654639',iron='#758491',darkIron='#435465',gold=palette.trim;
  const scale=Number.isFinite(actor.scale)?actor.scale:(child?.62:1);
  const heading=Number.isFinite(actor.heading)?actor.heading:0,c=Math.cos(heading),s=Math.sin(heading);
  const root=[actor.x,actor.y,Number(actor.z)||0];
  const pose=storyActorPose(actor,time),{hip,feet,lean,shoulderZ,shoulders,hands}=pose;
  const legTops=feet.map((_,side)=>[hip[0],hip[1]+(side?.145:-.145),hip[2]]);
  const knees=feet.map((ankle,side)=>storyActorJoint(legTops[side],ankle,.455,.465,[1,0,0]));
  const gear=warrior&&role!=='archer'?storyGearPose(actor,pose):null;
  function point(p){return [root[0]+(p[0]*c-p[1]*s)*scale,root[1]+(p[0]*s+p[1]*c)*scale,root[2]+p[2]*scale];}
  function face(points,color){
    const p=points.map(point);
    if(p.length===3)mesh.tri(p[0],p[1],p[2],color);
    else if(p.length===4)mesh.quad(p[0],p[1],p[2],p[3],color);
    else for(let k=1;k<p.length-1;k++)mesh.tri(p[0],p[k],p[k+1],color);
  }
  function tube(a,b,r,color,end=r,count=detail?6:5){mesh.cylinder(point(a),point(b),r*scale,color,count,end*scale);}
  function box(center,dimensions,color,bind){
    const [x,y,z]=center,[a,b,d]=dimensions.map(v=>v/2);
    const p=[[-a,-b,-d],[a,-b,-d],[a,b,-d],[-a,b,-d],[-a,-b,d],[a,-b,d],[a,b,d],[-a,b,d]].map(v=>[v[0]+x,v[1]+y,v[2]+z]);
    for(const f of [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]])face(f.map(i=>bind?bind(p[i]):p[i]),color);
  }
  function loft(rows,color,count=sides,rotation=Math.PI/4,bind){
    let previous;
    for(let j=0;j<rows.length;j++){
      const [z,rx,ry,x=0,y=0]=rows[j];
      const ring=Array.from({length:count},(_,i)=>{
        const t=rotation+i*Math.PI*2/count,p=[x+Math.cos(t)*rx,y+Math.sin(t)*ry,z];
        return bind?bind(p,j):p;
      });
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

  const shoulderSpan=shoulders[1][1]-shoulders[0][1];
  function chestPoint([x,y,z]){
    const influence=storyActorClamp((z-hip[2]-.04)/(shoulderZ-hip[2]-.04),0,1);
    const side=(y-hip[1])*influence/shoulderSpan;
    return [x+side*(shoulders[1][0]-shoulders[0][0]),y,z+side*(shoulders[1][2]-shoulders[0][2])];
  }
  // Rotate ribcage cross-sections about the bent spine. Horizontal slices
  // would pass through one another as the shoulders approach waist height.
  function fittedBodice(p,height,centreX){
    const rise=shoulderZ-hip[2],angle=Math.atan2(lean,rise);
    const radius=p[0]-centreX;
    const bent=[lean*height+radius*Math.cos(angle),
      p[1]+height*((shoulders[0][1]+shoulders[1][1])/2-hip[1]),
      hip[2]+height*rise-radius*Math.sin(angle)];
    return storyActorMix(chestPoint(p),bent,actor.wheelKneel);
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
    const count=detail?16:8,restHem=role==='healer'||resident?.garment==='wrap'?.35:.23;
    const rings=storySkirtRings(pose,knees,time,build,restHem,count);
    for(let row=1;row<rings.length;row++)for(let i=0;i<count;i++){
      const j=(i+1)%count;
      const colour=row===rings.length-1?palette.trim:i===count*3/4?palette.dark:palette.cloth;
      panel([rings[row-1][i],rings[row-1][j],rings[row][j],rings[row][i]],colour);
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
      const top=legTops[side],knee=knees[side],ankle=feet[side];
      tube(top,knee,.12,palette.dark,.10,3);tube(knee,ankle,.09,leather,.075,3);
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
    if(resident)drawStoryVillageClothes(actor,pose,time,knees,true,{face,loft,tube,oval,box,chestPoint});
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
  for(let k=0;k<12;k++){
    const a=k*Math.PI/6,b=(k+1)*Math.PI/6;
    mesh.tri(shadowCenter,[shadowCenter[0]+Math.cos(a)*shadowRadius,shadowCenter[1]+Math.sin(a)*shadowRadius*.65,shadowCenter[2]],
      [shadowCenter[0]+Math.cos(b)*shadowRadius,shadowCenter[1]+Math.sin(b)*shadowRadius*.65,shadowCenter[2]],'#4d5946');
  }

  // Feet remain tied to gait contacts. Knees bend rather than pivoting whole legs.
  for(let side=0;side<2;side++){
    const top=legTops[side],knee=knees[side],ankle=feet[side];
    const thigh=(child?.107:warrior?.136:.121)*build;
    shapedLimb(top,knee,.28,thigh*.90,thigh,thigh*.70,palette.dark);
    shapedLimb(knee,ankle,.33,thigh*.71,thigh*.86,thigh*.54,warrior?darkIron:palette.dark);
    if(warrior)oval([knee[0]+.04,knee[1],knee[2]],[.087,.094,.095],iron,detail?6:5);
    if(detail)tube(storyActorMix(knee,ankle,.61),storyActorMix(knee,ankle,.76),thigh*.76,leather,thigh*.69);
    boot(side,false);
  }

  // Clothing has separate hem, waist, breast and shoulder volumes.
  const bodyFront=(warrior?.22:female?.18:.20)*Math.sqrt(build);
  const width=(child?.199:warrior?.286:role==='scout'?.228:female?.242:.256)*build;
  const shirtColor=warrior?darkIron:palette.cloth;
  const torsoBind=actor.wheelKneel?(p,row)=>fittedBodice(p,[-.14,.23,.68,.91,1.07][row],lean*[0,.30,.81,.94,1][row]):chestPoint;
  loft([[hip[2]-.10,bodyFront*.92,width,0,hip[1]],[hip[2]+.13,bodyFront*.76,width*.82,lean*.30,hip[1]],
    [shoulderZ-.18,bodyFront*1.05,width*1.05,lean*.81,hip[1]],[shoulderZ-.055,bodyFront*.99,width*1.12,lean*.94,hip[1]],
    [shoulderZ+.042,.12,width*.58,lean,hip[1]]],shirtColor,sides,Math.PI/4,torsoBind);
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
    if(detail)for(let k=-1;k<=1;k++)panel([[.223,k*.14-.045,hip[2]-.29],[.223,k*.14+.045,hip[2]-.29],[.20,k*.12+.04,hip[2]-.02],[.20,k*.12-.04,hip[2]-.02]],darkIron);
  } else if(skirted){
    drapedSkirt();
    if(role==='queen'){
      panel([[.19,-.07,hip[2]+.08],[lean+.20,-.10,shoulderZ-.08],[lean+.20,.10,shoulderZ-.08],[.19,.07,hip[2]+.08]],palette.dark);
    }
  } else {
    loft([[hip[2]-.23,.23,.28],[hip[2]+.08,.18,.23]],palette.cloth,6);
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
  const beltBind=actor.wheelKneel?p=>fittedBodice(p,(p[2]-hip[2])/.57,lean*.15):undefined;
  loft([[hip[2]+.055,bodyFront*.96,width*.93,lean*.15,hip[1]],[hip[2]+.12,bodyFront*.96,width*.93,lean*.15,hip[1]]],leather,8,Math.PI/4,beltBind);
  box([bodyFront+lean*.15+.013,hip[1],hip[2]+.09],[.035,.095,.080],gold,beltBind);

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
  if(resident)drawStoryVillageClothes(actor,pose,time,knees,false,{face,loft,tube,oval,box,chestPoint});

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
