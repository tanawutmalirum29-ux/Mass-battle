'use strict';

// Length is a single step in metres on the unscaled rig. Width is measured
// from the centre line to an ankle. The left leg is the patient's sound leg.
const STORY_GAITS = {
  walk:    {step:.55, width:.121, lift:.087, lean:.024, sway:.026, arms:.177, bob:.017},
  march:   {step:.61, width:.151, lift:.19,  lean:.012, sway:.026, arms:.275, bob:.029},
  run:     {step:.94, width:.112, lift:.23,  lean:.082, sway:.014, bob:.030},
  retreat: {step:.35, width:.181, lift:.083, lean:.059, sway:.044, arms:.09,  bob:.015},
  carry:   {step:.38, width:.177, lift:.079, lean:-.067,sway:.044, arms:.06,  bob:.012},
  child:   {step:.50, width:.127, lift:.16,  lean:.052, sway:.039, arms:.25,  bob:.033},
  escort:  {step:.46, width:.139, lift:.090, lean:.024, sway:.026, arms:.14,  bob:.014},
  limp:    {step:.34, width:.162, lift:.116, lean:.091, sway:.069, arms:.085, bob:.018}
};

function storyGaitStyle(actor) {
  if(actor.injured||actor.bandaged)return 'limp';
  if(actor.heldItem==='sack'||actor.heldItem==='box'||actor.action==='carry')return 'carry';
  if(actor.backpedal||actor.backward)return 'retreat';
  if(actor.role==='child')return 'child';
  if(actor.handWith||actor.handTarget)return 'escort';
  if(actor.action==='run'||actor.speed>2.2||actor.hurrying)return 'run';
  // Wearing a uniform does not make an off-duty walk a parade. Only an
  // authored formation cue uses the deliberate, regular marching stride.
  if(actor.formation===true||actor.action==='march')return 'march';
  return 'walk';
}

function storyRestWidth(role){return role==='child'?.127:.145;}

// Avalanche the identity bits so adjacent cast names do not acquire nearly
// identical phases. This is pure: replaying or seeking never draws a random value.
function storyMotionHash(value) {
  let hash=2166136261;
  for(const letter of String(value))hash=Math.imul(hash^letter.charCodeAt(0),16777619);
  hash=Math.imul(hash^(hash>>>16),0x85ebca6b);
  hash=Math.imul(hash^(hash>>>13),0xc2b2ae35);
  return ((hash^(hash>>>16))>>>0)/4294967296;
}

function storyMotionDrift(identity,time,period,channel) {
  const clock=time/period+storyMotionHash(identity+':'+channel+':phase')*8;
  const index=Math.floor(clock),u=clock-index,blend=u*u*u*(u*(u*6-15)+10);
  const a=storyMotionHash(identity+':'+channel+':'+index)*2-1;
  const b=storyMotionHash(identity+':'+channel+':'+(index+1))*2-1;
  return a+(b-a)*blend;
}

// Plan each moving stretch once. The path clock is kept by the film, so a
// reverse seek or a different render rate picks the same two footprints.
function storyPlanSteps(path,role,scale,firstFoot,sample,identity=role) {
  const bouts=[];
  const personality={stride:.90+storyMotionHash(identity+':stride')*.20,
    width:.94+storyMotionHash(identity+':width')*.12,
    lift:.88+storyMotionHash(identity+':lift')*.23,
    swing:.405+storyMotionHash(identity+':swing')*.045};
  let segments=[];
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],length=Math.hypot(b[1]-a[1],b[2]-a[2]);
    if(length>.001){
      const start=segments.length?segments[segments.length-1].end:0;
      segments.push({a,b,start,end:start+length});
    }
    if(segments.length&&(length<=.001||i===path.length-1)){
      bouts.push(planBout(segments));
      segments=[];
    }
  }
  return bouts;

  function planBout(legs) {
    const length=legs[legs.length-1].end;
    function timeAt(distance) {
      const leg=legs.find(part=>distance<=part.end)||legs[legs.length-1];
      const progress=Math.min(1,Math.max(0,(distance-leg.start)/(leg.end-leg.start)));
      const elapsed=leg.b[4]==='stop'?1-Math.sqrt(1-progress):progress;
      return leg.a[0]+elapsed*(leg.b[0]-leg.a[0]);
    }
    const start=timeAt(0),end=timeAt(length),marks=[0];
    const inside=t=>Math.max(start+.000001,Math.min(end-.000001,t));
    const opening=sample(inside(start)),regular=opening.style==='march';
    const leadFoot=firstFoot^(regular?0:Number(storyMotionHash(identity+':lead:'+start)>.5));
    const styles=[];
    let distance=0;
    while(distance<length){
      const state=sample(inside(timeAt(distance))),style=state.style,gait=STORY_GAITS[style];
      const side=(leadFoot+styles.length)%2;
      const support=style==='limp'?(side===0?1.22:.73):1;
      const variation=style==='march'||style==='limp'?1:personality.stride*
        (1+(storyMotionHash(identity+':step:'+start+':'+styles.length)-.5)*.07);
      const stepSeconds=style==='run'?.37:.54;
      const step=Math.min(gait.step*scale,Math.max(.14*scale,state.speed*stepSeconds))*support*variation;
      const remaining=length-distance;
      let next=distance+step;
      if(!styles.length)next=Math.min(distance+.48*step,length/2);
      else if(remaining<=.34*step)next=length;
      // Split the final stride into a braking step and a short gathering step.
      else if(remaining<=1.33*step)next=length-Math.min(.30*step,remaining*.40);
      marks.push(next);styles.push(style);distance=next;
    }
    function plant(at,side,width) {
      const state=sample(inside(timeAt(at))),lateral=(side?1:-1)*width*scale;
      return [state.x-Math.sin(state.heading)*lateral,state.y+Math.cos(state.heading)*lateral,state.z,state.heading];
    }
    const rest=storyRestWidth(role);
    const initial=[plant(0,0,rest),plant(0,1,rest)],last=initial.slice();
    const swings=[[],[]],beats=[];
    for(let i=0;i<styles.length;i++){
      const side=(leadFoot+i)%2,style=styles[i],gait=STORY_GAITS[style];
      const t0=timeAt(marks[i]),t1=timeAt(marks[i+1]),duration=t1-t0;
      const final=i+2>=styles.length;
      const target=final?length:(marks[i+1]+marks[i+2])/2;
      const natural=style!=='march'&&style!=='limp';
      const to=plant(target,side,final?rest:gait.width*(natural?personality.width:1));
      const flight=style==='run'&&i>0&&!final;
      const mid=(t0+t1)/2,half=Math.min(duration*(flight?.61:natural?personality.swing:.43),style==='limp'?.32:.37);
      const advance=Math.hypot(to[0]-last[side][0],to[1]-last[side][1]);
      const lift=gait.lift*scale*Math.min(1,advance/(gait.step*scale))*(style==='limp'&&side===0?.46:1)*(natural?personality.lift:1);
      swings[side].push({start:mid-half,end:mid+half,from:last[side],to,lift,style});
      last[side]=to;
      beats.push({start:t0,end:t1,style});
    }
    return {start,end,firstFoot:leadFoot,initial,swings,beats};
  }
}

function storyGaitIndex(events,time) {
  let low=0,high=events.length;
  while(low<high){
    const mid=(low+high)>>>1;
    if(events[mid].start<=time)low=mid+1;else high=mid;
  }
  return low-1;
}

function storyFootSwing(u,style) {
  // After push-off the heel folds up behind the hip, then the lower leg
  // unfolds for contact. Both ends still meet the exact planted footprint.
  const recovery=style==='run'?u*(1-u):0;
  const reach=u-.42*recovery,arc=Math.sin(Math.PI*(u+.52*recovery));
  return {progress:reach*reach*(3-2*reach),lift:arc*arc,pitch:-Math.sin(2*Math.PI*u)*arc};
}

function storyStepsAt(bouts,time,pos,heading,scale) {
  const bout=bouts[storyGaitIndex(bouts,time)];
  if(!bout||time>=bout.end)return null;
  const index=Math.max(0,storyGaitIndex(bout.beats,time)),beat=bout.beats[index];
  const fraction=(time-beat.start)/(beat.end-beat.start);
  const c=Math.cos(heading),s=Math.sin(heading),feet=[],pitch=[],yaw=[];
  for(let side=0;side<2;side++){
    const events=bout.swings[side],step=events[storyGaitIndex(events,time)];
    let point=bout.initial[side],angle=0;
    if(step){
      const u=Math.min(1,(time-step.start)/(step.end-step.start));
      const swing=storyFootSwing(u,step.style),blend=swing.progress;
      point=step.from.slice(0,3).map((v,i)=>v+(step.to[i]-v)*blend);
      const turn=step.to[3]-step.from[3];
      point[3]=step.from[3]+Math.atan2(Math.sin(turn),Math.cos(turn))*blend;
      point[2]+=step.lift*swing.lift;
      const flex=Math.min(.31,step.lift/(.43*scale));
      angle=(step.style==='retreat'?-1:1)*flex*swing.pitch;
    }
    const dx=point[0]-pos.x,dy=point[1]-pos.y;
    feet.push([(c*dx+s*dy)/scale,(-s*dx+c*dy)/scale,.10+(point[2]-pos.z)/scale]);
    pitch.push(angle);yaw.push(point[3]-heading);
  }
  const ramp=Math.min(1,(time-bout.start)/.23,(bout.end-time)/.27);
  const weight=ramp*ramp*(3-2*ramp)*Math.min(1,pos.speed/(.65*scale));
  return {feet,pitch,yaw,style:beat.style,phase:(index+fraction+bout.firstFoot)*Math.PI,weight};
}
