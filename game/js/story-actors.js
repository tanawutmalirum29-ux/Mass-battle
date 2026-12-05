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

// Two-link IK keeps knees and elbows bent between their actual attachment points.
function storyActorJoint(a,b,lengthA,lengthB,bend) {
  const delta=b.map((v,i)=>v-a[i]);
  const distance=storyActorClamp(Math.hypot(...delta),.001,lengthA+lengthB-.001);
  const direction=storyActorUnit(delta);
  const projection=direction.reduce((sum,v,i)=>sum+v*bend[i],0);
  let tangent=bend.map((v,i)=>v-direction[i]*projection);
  if(Math.hypot(...tangent)<.0001)tangent=storyActorCross(direction,[0,1,0]);
  tangent=storyActorUnit(tangent);
  const along=(lengthA*lengthA-lengthB*lengthB+distance*distance)/(2*distance);
  const height=Math.sqrt(Math.max(0,lengthA*lengthA-along*along));
  return a.map((v,i)=>v+direction[i]*along+tangent[i]*height);
}

function storyActorPose(actor,time) {
  const action=actor.action||'idle',age=Math.max(0,Number(actor.actionTime)||0);
  const offset=storyActorHash(actor.id)*Math.PI*2;
  const movement=actor.moving===true||(Number.isFinite(actor.speed)&&actor.speed>.03)||action==='walk'||action==='run';
  const running=movement&&(action==='run'||Number(actor.speed)>2.2);
  const backward=actor.backpedal===true||actor.backward===true;
  const stride=actor.stride || (running?1.78:1.12);
  const travel=Number.isFinite(actor.travel)?actor.travel:age*(running?3.1:1.28);
  const bodyScale=Number.isFinite(actor.scale)&&actor.scale>0?actor.scale:(actor.role==='child'?.62:1);
  const stagger=['enemy','soldier','guard'].includes(actor.role)?storyActorHash(actor.id)*.75:0;
  const cycle=(Number.isFinite(actor.gaitCycles)?actor.gaitCycles:travel/stride)/bodyScale+stagger;
  const phase=cycle*Math.PI*2;
  const breath=Math.sin(time*1.7+offset)*.008;
  let hipHeight=.96+(movement?-Math.cos(phase*2)*(running?.045:.025)-.015:breath);
  let lean=movement?(running?.14:.035):0, dip=0;
  const feet=[];
  for(let side=0;side<2;side++){
    const p=((cycle+side*.5)%1+1)%1;
    const stance=running?.43:.62;
    let x=0,z=.10;
    if(movement){
      if(p<stance)x=stride*stance*.5-p*stride;
      else {const u=(p-stance)/(1-stance);x=-stride*stance*.5+storyActorEase(u)*stride*stance;z+=Math.sin(u*Math.PI)*(running?.32:.18);}
    }
    feet.push([backward?-x:x,side===0?-.145:.145,z]);
  }
  if(action==='kneel'&&!movement){
    hipHeight=.59;lean=.15;feet[0]=[-.34,-.15,.10];feet[1]=[.30,.17,.10];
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
  const sway=movement?Math.sin(phase)*.035:0;
  const hip=[0,sway,hipHeight],shoulderZ=hipHeight+.57-dip;
  const cargo=[.44,0,.31+lift*(hipHeight+.18-.31)];
  const twist=movement?Math.sin(phase)*.047:0;
  const shoulders=[[lean+twist,-.285+sway,shoulderZ],[lean-twist,.285+sway,shoulderZ]];
  const hands=[[lean-.02,-.34,hipHeight+.05],[lean-.02,.34,hipHeight+.05]];
  let headPitch=action==='bow'?.32:action==='work'?.20:action==='kneel'?.16:0;
  if(movement){
    for(let side=0;side<2;side++){
      const swing=Math.sin(phase+side*Math.PI);
      hands[side]=[lean+swing*(running?.37:.23),side===0?-.33:.33,hipHeight+(running?.38:.12)+Math.max(0,-swing)*.04];
    }
  }
  const gesture=Math.sin(age*2.1+offset);
  if(action==='talk'||actor.speaking){
    hands[0]=[lean+.27+gesture*.06,-.34,hipHeight+.35+Math.sin(age*2.8)*.07];
    headPitch+=Math.sin(age*2.2)*.045;
  }
  if(action==='point'){
    hands[0]=[lean+.83,-.29,shoulderZ+.02];
    hands[1]=[lean+.08,.32,hipHeight+.17];
  }
  if(action==='wave')hands[0]=[lean+.10,-.48+Math.sin(age*5)*.10,shoulderZ+.48];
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
  if(actor.handTarget){
    // Both partners aim at the exact same world-space hand position.
    // This works while walking and never creates a carried prop or lifts a child.
    const partner=actor.handTarget;
    const ownScale=Number.isFinite(actor.scale)?actor.scale:(actor.role==='child'?.62:1);
    const otherScale=Number.isFinite(partner.scale)?partner.scale:(partner.role==='child'?.62:1);
    const dx=(partner.x-actor.x)*.5,dy=(partner.y-actor.y)*.5;
    const direction=Number(actor.heading)||0,c=Math.cos(direction),s=Math.sin(direction);
    const handX=(dx*c+dy*s)/ownScale,handY=(-dx*s+dy*c)/ownScale;
    const handZ=(Math.max(Number(actor.z)||0,Number(partner.z)||0)+1.45*Math.min(ownScale,otherScale)-(Number(actor.z)||0))/ownScale;
    hands[handY<0?0:1]=[handX,handY,handZ];
  }
  const result={hip,feet,lean,shoulderZ,shoulders,hands,cargo,headPitch,movement,running,phase,action,age,offset};
  if(actor.previousAction&&actor.previousAction!==action&&age<.28){
    const previous=storyActorPose({...actor,action:actor.previousAction,
      actionTime:(Number(actor.previousActionTime)||0)+age,previousAction:null},time);
    const blend=storyActorEase(age/.28);
    result.hip=storyActorMix(previous.hip,result.hip,blend);
    for(const key of ['feet','shoulders','hands'])result[key]=result[key].map((p,i)=>storyActorMix(previous[key][i],p,blend));
    for(const key of ['lean','shoulderZ','headPitch'])result[key]=previous[key]+(result[key]-previous[key])*blend;
  }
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
  const featured=actor.featured!==false&&(royal||officer||['scout','engineer','healer','mother','child'].includes(role));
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
      const knee=storyActorJoint(top,ankle,.445,.455,[1,0,0]);
      tube(top,knee,.12,palette.dark,.10,3);tube(knee,ankle,.09,leather,.075,3);
      box([ankle[0]+.055,ankle[1],ankle[2]-.02],[.27,.17,.14],leather);
      const elbow=storyActorJoint(shoulders[side],hands[side],.32,.33,[.18,side===0?-.7:.7,-.5]);
      tube(shoulders[side],elbow,.105,warrior?iron:palette.cloth,.075,3);
      tube(elbow,hands[side],.070,warrior?darkIron:skin,.060,3);
    }
    loft([[hip[2]-.15,.23,.26],[shoulderZ-.06,.19,.29,lean],[shoulderZ+.03,.14,.22,lean]],warrior?iron:palette.cloth,4);
    if(female)loft([[.15,.32,.35],[hip[2]+.04,.17,.23]],palette.cloth,5);
    const head=[lean+.015,0,shoulderZ+.30];
    oval(head,[.18,.18,.24],skin,4);
    oval([head[0]-.025,0,head[2]+.15],[.18,.185,.105],warrior?darkIron:palette.hair,4);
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
    const knee=storyActorJoint(top,ankle,.445,.455,[1,0,0]);
    if(pose.action==='kneel'&&!pose.movement&&side===0)knee[2]=.13;
    tube(top,knee,warrior?.13:.12,palette.dark,.105);
    tube(knee,ankle,.10,warrior?darkIron:palette.dark,.078);
    if(detail&&warrior)oval(knee,[.11,.12,.10],iron,6);
    const foot=[ankle[0]+.055,ankle[1],ankle[2]-.02];
    box(foot,[.29,.18,.15],leather);
    if(detail)box([foot[0]+.025,foot[1],foot[2]-.060],[.27,.19,.025],'#3b302c');
  }

  // Clothing has separate hem, waist, breast and shoulder volumes.
  const bodyFront=warrior?.22:female?.18:.20;
  const width=female?.235:.255;
  const shirtColor=warrior?darkIron:palette.cloth;
  loft([[hip[2]-.10,bodyFront*.92,width,0],[hip[2]+.13,bodyFront*.80,width*.86,lean*.30],
    [shoulderZ-.12,bodyFront,width*1.08,lean*.86],[shoulderZ+.02,.14,width*.90,lean]],shirtColor);
  if(warrior){
    // Convex breastplate, with visible brass edging and cloth skirt.
    panel([[lean+.205,-.21,shoulderZ-.09],[lean+.242,0,shoulderZ-.04],[lean+.205,.21,shoulderZ-.09],
      [.185,.19,hip[2]+.10],[.23,0,hip[2]+.035],[.185,-.19,hip[2]+.10]],iron);
    tube([lean+.218,-.20,shoulderZ-.09],[lean+.218,.20,shoulderZ-.09],.014,gold,.014,4);
    loft([[hip[2]-.32,.22,.29],[hip[2]+.04,.18,.23]],palette.cloth,6);
    if(detail)for(let k=-1;k<=1;k++)panel([[.223,k*.14-.045,hip[2]-.29],[.223,k*.14+.045,hip[2]-.29],[.20,k*.12+.04,hip[2]-.02],[.20,k*.12-.04,hip[2]-.02]],darkIron);
  } else if(female){
    const hem=pose.action==='kneel'&&!pose.movement ? .20 : .16;
    loft([[hem,.33,.36,-.03],[hip[2]-.13,.26,.29],[hip[2]+.06,.17,.23]],
      [palette.dark,palette.cloth,palette.cloth],detail?10:6);
    if(role==='queen'){
      loft([[hem,.338,.368,-.03],[hem+.045,.33,.36,-.03]],gold,10);
      panel([[.19,-.07,hip[2]+.08],[lean+.20,-.10,shoulderZ-.08],[lean+.20,.10,shoulderZ-.08],[.19,.07,hip[2]+.08]],palette.dark);
      tube([lean+.19,-.14,shoulderZ-.03],[lean+.19,.14,shoulderZ-.03],.022,gold);
    }
  } else {
    loft([[hip[2]-.23,.23,.28],[hip[2]+.08,.18,.23]],palette.cloth,6);
    if(detail)panel([[.227,-.08,hip[2]-.21],[.227,.08,hip[2]-.21],[lean+.20,.06,shoulderZ-.07],[lean+.20,-.06,shoulderZ-.07]],palette.dark);
  }
  loft([[hip[2]+.055,.214,.267],[hip[2]+.12,.214,.267]],leather,8);
  box([.224,0,hip[2]+.09],[.035,.11,.10],gold);

  // Cloaks belong to their role and lag the gait; they do not obscure hands.
  if(royal||officer||role==='scout'){
    const length=role==='scout'?.69:role==='queen'?1.05:.98;
    const topZ=shoulderZ+.025,bottomZ=Math.max(.15,topZ-length);
    const back=-.22+lean*.8,flutter=Math.sin(time*2+pose.offset)*.035+(pose.movement?.12:0);
    const widthCape=royal?.38:.34;
    const top=[back,-widthCape,topZ],middle=[back-.10,0,topZ+.03],last=[back,widthCape,topZ];
    const hem=[[-.36-flutter,-widthCape*1.18,bottomZ+.03],[-.48-flutter,-.12,bottomZ],[-.43-flutter,.13,bottomZ+.06],[-.34-flutter,widthCape*1.18,bottomZ+.02]];
    panel([top,middle,hem[1],hem[0]],palette.dark);
    panel([middle,hem[2],hem[1]],palette.cloth);
    panel([middle,last,hem[3],hem[2]],palette.cloth);
    if(royal){
      tube(hem[0],hem[1],.024,gold,.024,4);tube(hem[2],hem[3],.024,gold,.024,4);
      for(const side of [-1,1])oval([lean-.03,side*.26,shoulderZ],[.17,.11,.07],'#ece1c6',6);
    }
  }

  for(let side=0;side<2;side++){
    const shoulder=shoulders[side],hand=hands[side];
    const elbow=storyActorJoint(shoulder,hand,.32,.33,[.18,side===0?-.7:.7,-.5]);
    tube(shoulder,elbow,warrior?.115:.10,warrior?iron:palette.cloth,.08);
    tube(elbow,hand,warrior?.092:.073,warrior?darkIron:skin,.062);
    if(warrior)oval(shoulder,[.17,.145,.12],iron,detail?8:5);
    if(detail)tube(storyActorMix(elbow,hand,.63),storyActorMix(elbow,hand,.91),warrior?.087:.077,leather,warrior?.078:.07,5);
    oval(hand,[.086,.065,.085],skin,detail?6:4);
  }
  if(pose.action==='point')tube(hands[0],[hands[0][0]+.15,hands[0][1],hands[0][2]+.01],.027,skin,.020,4);

  // The head turns independently to a partner and nods only during the proper cue.
  const neck=[lean,0,shoulderZ+.065];
  tube(neck,[lean,0,shoulderZ+.20],.09,skin);
  let headYaw=0;
  if(Array.isArray(actor.lookAt)&&actor.lookAt.length>=2){
    const target=Math.atan2(actor.lookAt[1]-actor.y,actor.lookAt[0]-actor.x)-heading;
    headYaw=storyActorClamp(Math.atan2(Math.sin(target),Math.cos(target)),-.68,.68);
  }
  const headCenter=[lean+.015,0,shoulderZ+.30];
  const hc=Math.cos(headYaw),hs=Math.sin(headYaw),pc=Math.cos(pose.headPitch),ps=Math.sin(pose.headPitch);
  function headPoint(p){
    const px=p[0]*pc+p[2]*ps,pz=-p[0]*ps+p[2]*pc;
    return [headCenter[0]+px*hc-p[1]*hs,headCenter[1]+px*hs+p[1]*hc,headCenter[2]+pz];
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
  headOval([0,0,0],[.18,faceWidth,.24],skin);
  for(const side of [-1,1])headOval([-.01,side*(faceWidth+.005),-.015],[.065,.04,.085],skin,5);
  // Hair cap and locks follow the head orientation, not the torso.
  headOval([-.035,0,.15],[.18,faceWidth+.012,.13],palette.hair);
  if(female){
    for(const side of [-1,1])headOval([-.09,side*.16,-.03],[.10,.06,.22],palette.hair,5);
    headOval([-.17,0,-.02],[.08,.17,.20],palette.hair,6);
    if(role==='queen')headOval([-.18,0,.10],[.10,.12,.10],palette.hair,6);
  }
  // Eyes are on the forward plane; the separate nose makes a readable profile.
  const eyeZ=.04,eyeX=.168;
  for(const side of [-1,1]){
    const y=side*.072;
    headFace([[eyeX,y-.029,eyeZ-.019],[eyeX+.008,y+.029,eyeZ-.019],[eyeX+.008,y+.029,eyeZ+.019],[eyeX,y-.029,eyeZ+.019]],'#eee7d4');
    headFace([[eyeX+.011,y-.012,eyeZ-.016],[eyeX+.015,y+.012,eyeZ-.016],[eyeX+.015,y+.012,eyeZ+.016],[eyeX+.011,y-.012,eyeZ+.016]],'#2d302e');
    if(detail)headFace([[eyeX-.002,y-.036,eyeZ+.045],[eyeX+.003,y+.030,eyeZ+.049],[eyeX+.007,y+.030,eyeZ+.064],[eyeX+.003,y-.036,eyeZ+.061]],palette.hair);
  }
  headFace([[.165,-.037,.055],[.225,0,-.026],[.165,.037,.055]],skin);
  headFace([[.165,-.037,.055],[.160,0,-.052],[.225,0,-.026]],'#bb8569');
  const talking=actor.speaking||pose.action==='talk';
  const opening=talking?.010+(Math.sin(time*13+pose.offset)+1)*.013:.006;
  headFace([[.169,-.050,-.085-opening],[.179,.050,-.085-opening],[.179,.050,-.075+opening],[.169,-.050,-.075+opening]],'#754b43');
  if(role==='king'||role==='enemyCommander'||role==='engineer'){
    headFace([[.17,-.13,-.066],[.195,-.055,-.11],[.17,0,-.13],[.195,.055,-.11],[.17,.13,-.066],[.12,.13,-.17],[.10,0,-.24],[.12,-.13,-.17]],palette.hair);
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
    panel([[lean+.217,-.17,shoulderZ-.12],[lean+.217,.17,shoulderZ-.12],[.25,.23,hip[2]-.28],[.25,-.23,hip[2]-.28]],role==='healer'?'#f0e7cb':leather);
    tube([lean+.22,-.20,shoulderZ-.04],[lean+.22,-.13,shoulderZ-.16],.025,role==='healer'?palette.trim:'#c99c6c',.025,4);
    box([-.04,.30,hip[2]-.03],[.22,.16,.25],role==='healer'?'#a18a62':palette.dark);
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
    const h=hands[1],top=[h[0]+.08,h[1],h[2]+.45],bottom=[h[0]+.08,h[1],h[2]-.45];
    tube(top,[h[0]-.12,h[1],h[2]],.025,'#9d7550',.029,5);
    tube(bottom,[h[0]-.12,h[1],h[2]],.025,'#9d7550',.029,5);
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
    const h=hands[0],elbow=storyActorJoint(shoulders[0],h,.32,.33,[.18,-.7,-.5]);
    tube(storyActorMix(elbow,h,.30),storyActorMix(elbow,h,.76),.091,'#e8dcc1',.084,6);
  }
  if(role==='scout'){
    box([-.21,.24,hip[2]+.04],[.14,.15,.22],leather);
    if(pose.action==='talk'||pose.action==='point'){
      const h=hands[1];tube([h[0],h[1]-.09,h[2]],[h[0],h[1]+.09,h[2]],.045,'#e9d8ab',.045,5);
    }
  }
}
