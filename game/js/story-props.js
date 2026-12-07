'use strict';

// World marks are in metres. A mark with a named anchor follows that person
// (forward, left, up) or an earlier prop (world offset). A resting prop has
// a fixed mark, including before its first pickup and after its last release.
const FILM_MARKET_BOWL={x:-22.94,y:-4.47,base:.77,radius:.225,height:.165};
const FILM_CHIP_ANGLE=-Math.PI/4;
const FILM_CHIP_LIP=.66;
const FILM_CHIP_OFFSET=[Math.cos(FILM_CHIP_ANGLE)*FILM_MARKET_BOWL.radius,
  Math.sin(FILM_CHIP_ANGLE)*FILM_MARKET_BOWL.radius,FILM_CHIP_LIP*FILM_MARKET_BOWL.height];
const FILM_BOWL_HOME=[FILM_MARKET_BOWL.x,FILM_MARKET_BOWL.y,FILM_MARKET_BOWL.base];
const FILM_BOWL_CHIP=filmOffset(FILM_BOWL_HOME,FILM_CHIP_OFFSET);
// The family cart faces north at rest. The front seat stands on its plank deck.
const FILM_CART_STOP=[0,-63],FILM_CART_SEAT={forward:1.69,side:-.28,deck:.87,top:1.15};
const FILM_CHILD_SEAT=[FILM_CART_STOP[0]-FILM_CART_SEAT.side-.22,FILM_CART_STOP[1]+FILM_CART_SEAT.forward,FILM_CART_SEAT.deck];
// East of the bridge, on the outer (south) shore. The workshop is the
// direction of the answer, not a reveal of who knocks.
const FILM_DYER_YARD=Object.freeze({x:25,y:-48,pierX:22.7,boatX:26,boatY:-40.35});
// Physical kitchen furniture and reserve platform share the same marks with
// the authored walking routes, cargo score and stage mesh.
const FILM_KITCHEN_SHIFT=-4.45;
const filmKitchenY=y=>y+FILM_KITCHEN_SHIFT;
const filmKitchenMark=([x,y,z])=>[x,filmKitchenY(y),z];
const FILM_KITCHEN={bench:{x:-15,y:filmKitchenY(12.96),z:.44,width:.86,depth:.76,height:.11},
  pot:{x:-14.12,y:filmKitchenY(12.12),z:.04,width:.75,depth:.62,height:.48},
  reserve:{x:-11.7,y:filmKitchenY(11.5),z:.04,width:2.5,depth:.60,height:.16},
  guardY:filmKitchenY(13.82),cookX:-14.23,cookY:filmKitchenY(12.77)};
const FILM_WHEEL_SINK=.54;
// The near bed sits beside the south entrance, not in the patient aisle.
const FILM_WARD_NEAR={bed:[23.95,4.95],pim:[23.45,6.47],orderlyStart:[22.93,5.76],
  orderlyEnd:[22.15,6.52],water:[22.92,6.56,.77]};
const FILM_WRAP_START=232.4,FILM_WRAP_END=236.4;
const FILM_GATE_LATCH=224;
const FILM_WINCH={x:-4.95,y:-24.1,z:1.31,drumRadius:.30,pegRadius:.34,drop:7.3};
const FILM_WINCH_STROKES=[[211.8,214,.9],[214,217.3,2.15],[217.3,220.6,2.35],[220.6,223.4,1.9]];
const filmPhase=(time,start,end)=>filmEase(filmClamp((time-start)/(end-start),0,1));
function filmContactWeight(time,start,end,fade=.38){
  return filmPhase(time,start,start+fade)*(1-filmPhase(time,end-fade,end));
}
function filmTimberAt(time){
  const fall=filmPhase(time,193.45,195.05),pry=filmPhase(time,209.8,211.4),drop=filmPhase(time,211.4,212.15);
  const rail=filmVector([-3.89,-27.98,4.41],[-4.30,-25.30,.79],fall);
  rail[0]+=.14*pry;rail[2]+=.13*pry;
  return {point:filmVector(rail,[-6.08,-23.82,.05],drop),angle:.61*fall+.19*pry+.49*drop};
}
function filmTimberGrip(timber,distance){
  const [x,y,z]=timber.point;
  return [x+Math.cos(timber.angle)*distance,y+Math.sin(timber.angle)*distance,z+.14];
}
function filmWinchAt(time){
  let rope=0;
  for(const [start,end,length] of FILM_WINCH_STROKES)rope+=length*filmPhase(time,start,end);
  const angle=rope/FILM_WINCH.drumRadius;
  return {rope,angle,timber:filmTimberAt(time),open:filmClamp(1-rope/FILM_WINCH.drop,0,1),latch:filmPhase(time,223.4,FILM_GATE_LATCH)};
}
function filmWinchPeg(angle){
  const w=FILM_WINCH;
  return [w.x+.22,w.y+w.pegRadius*Math.cos(angle),w.z+w.pegRadius*Math.sin(angle)];
}
function filmWheelSink(time){
  const strain=filmContactWeight(time,136,144.5,1.2);
  return (1-filmPhase(time,143.1,145.65))*(FILM_WHEEL_SINK-strain*(.025+.024*Math.sin((time-136)*2.7)));
}
function filmOffset(point,offset){return point.map((value,i)=>value+offset[i]);}
function filmTiltOffset([x,y,z],tilt=0){
  const c=Math.cos(tilt),s=Math.sin(tilt);
  return [x*c+z*s,y,z*c-x*s];
}
function filmActorMark(actor,forward,side,height){
  const c=Math.cos(actor.heading),s=Math.sin(actor.heading),scale=actor.scale||1;
  return [actor.x+(forward*c-side*s)*scale,actor.y+(forward*s+side*c)*scale,(actor.z||0)+height*scale];
}
function filmMark(mark,cast,props){
  if(typeof mark[0]!=='string')return mark.slice();
  const [id,x,y,z]=mark;
  return cast[id]?filmActorMark(cast[id],x,y,z):filmOffset(props[id].point,[x,y,z]);
}
function filmTrackPoint(keys,time,cast,props){
  let i=0;
  while(i+1<keys.length&&keys[i+1][0]<=time)i++;
  const [at,mark]=keys[i],next=keys[i+1],from=filmMark(mark,cast,props);
  if(!next||time<=at||mark===next[1])return from;
  return filmVector(from,filmMark(next[1],cast,props),filmPhase(time,at,next[0]));
}
function filmHand(actor,side,point,weight,shape='grip'){
  if(weight<=0)return;
  (actor.contacts??=[null,null])[side]={point,weight,shape};
}

// Grip windows overlap at a handoff. The two people reach for opposite edges
// of the one object as it passes between them.
const FILM_KITCHEN_TRACKS=[
  // Finish scooping, visibly tip the ladle and leave the rice in the pot
  // before Pim speaks in the ward at 61 seconds.
  {id:'kitchen-ladle',kind:'ladle',name:'ทัพพีครัวตลาด',keys:[[0,filmKitchenMark([-14.13,12.22,.72])],[59.66,filmKitchenMark([-14.13,12.22,.72])],
    [59.86,filmKitchenMark([-14.57,12.54,1.27])],[60.04,['store-guard-cargo',.06,-.04,.27]],[60.13,['store-guard-cargo',.06,-.04,.27]],
    [60.28,filmKitchenMark([-14.12,12.12,1.25])],[60.61,filmKitchenMark([-14.12,12.12,1.25])],[60.92,filmKitchenMark([-14.13,12.22,.72])]],
    grips:[['market-cook',0,59.62,61.34,[.08,-.08,.19]]]},
  {id:'kitchen-grain',kind:'grain',name:'ข้าวลงหม้อครัวตลาด',keys:[[0,['store-guard-cargo',0,0,0]],
    [60.05,['store-guard-cargo',0,0,.12]],[60.15,['kitchen-ladle',0,0,.04]],[60.35,['kitchen-ladle',.06,0,.04]],
    [60.60,filmKitchenMark([-14.12,12.12,.68])]]}
];
const FILM_BOWL_SHOW=[-22.84,-4.80,1.16];
const FILM_DRESSING_TABLE=[17.24,5.55,.82];
const FILM_CAMP_POT=[.46,-83.39,.83];
// Shared physical layout for the ration station, lid marks and route checks.
const FILM_CAMP_RATION=Object.freeze({
  tub:Object.freeze({x:-3.6,y:-86.25,radius:.555,height:.54}),
  crate:Object.freeze({x:-4.77,y:-86.65,z:.035,width:.95,depth:.85,height:.46}),
  lidRadius:.54,
  stance:Object.freeze([-3.85,-87.42])
});
const FILM_CAMP_LID_REST=Object.freeze([FILM_CAMP_RATION.crate.x,FILM_CAMP_RATION.crate.y,
  FILM_CAMP_RATION.crate.z+FILM_CAMP_RATION.crate.height+.025]);
const FILM_PROP_TRACKS=[
  {id:'saved-bowl',kind:'bowl',name:'ชามใบบิ่น',keys:[[0,FILM_BOWL_HOME],[16.3,FILM_BOWL_HOME],[17.72,FILM_BOWL_SHOW],
    [20.75,FILM_BOWL_SHOW],[22.35,FILM_BOWL_HOME]],grips:[
    ['town-0',0,15.85,22.9,[-.07,.09,-.047]]]},
  {id:'market-coin',kind:'coin',name:'เหรียญค่าถ้วย',keys:[[0,['town-1',.23,-.16,1.04]],[7.25,['town-1',.23,-.16,1.04]],
    [8.55,[-22.06,-3.16,1.21]],[8.95,[-22.06,-3.16,1.21]],[10.3,['town-0',.16,.17,.99]]],
    grips:[['town-1',0,5.8,9,[.024,0,0]],['town-0',1,8,10.8,[-.024,0,0]]]},
  {id:'market-cup',kind:'cup',name:'ถ้วยดินเผา',keys:[[0,['town-0',.19,-.19,1.09]],[9,['town-0',.19,-.19,1.09]],
    [9.95,[-22.15,-3.25,1.11]],[10.25,[-22.15,-3.25,1.11]],[11.3,['town-1',.16,.20,1.02]]],
    grips:[['town-0',0,5.3,10.35,[-.065,0,.055]],['town-1',1,9.45,12,[.065,0,.055]]]},
  {id:'store-hatch',kind:'shutter',name:'บานเปิดคลัง',keys:[[0,[-22.55,20.06,1.35]],[46.45,[-22.55,20.06,1.35]],
    [48.22,[-22.55,20.06,2.16]]],grips:[['queen',0,45.85,48.72,[.64,-.11,-.37]]]},
  {id:'ward-linen',kind:'linen',name:'ผ้ารองเตียง',keys:[[0,[23.83,5.70,.80]],[61,[23.83,5.70,.80]],
    [62.1,[23.78,5.80,1.01]],[63.8,[23.87,5.88,.80]]],grips:[
    ['medic',0,60.8,64.3,[-.15,-.14,.03]],['medic',1,60.8,64.3,[-.15,.14,.03]]]},
  {id:'water-jug',kind:'jug',name:'เหยือน้ำล้างแผล',keys:[[0,[23.53,5.72,.77]],[62.15,[23.53,5.72,.77]],
    [63.5,['ward-orderly',.29,-.13,1.14]],[65.15,['ward-orderly',.29,-.13,1.14]],[66.45,FILM_WARD_NEAR.water]],
    grips:[['ward-orderly',0,61.5,66.95,[0,0,.19]]]},
  {id:'tub-lid',kind:'lid',name:'ฝาถังข้าว',keys:[[0,[-3.6,-86.25,.56]],[70.5,[-3.6,-86.25,.56]],
    [71.22,[-3.75,-86.43,.86]],[71.72,[FILM_CAMP_LID_REST[0],FILM_CAMP_LID_REST[1],.86]],[72.05,FILM_CAMP_LID_REST]],
    grips:[['woundedEnemy',1,69.95,72.4,[.16,-.23,.045]]]},
  {id:'camp-measure',kind:'measure',name:'กระบวยตวงข้าว',keys:[[0,[-3.75,-86.75,.55]],[71.7,[-3.75,-86.75,.55]],
    [72.55,[-3.63,-86.40,.14]],[73,[-3.63,-86.40,.14]],[74.6,['woundedEnemy',.31,-.15,1.19]],
    [78.9,['woundedEnemy',.31,-.15,1.19]],[80,[-.55,-83.1,1.29]],[81.15,[-.55,-83.1,1.29]],
    [82.9,[-.26,-83.46,.89]]],grips:[['woundedEnemy',0,71.35,81.25,[0,-.075,.31]],['enemyCommander',0,79.5,83.4,[0,.07,.23]]]},
  {id:'last-grain',kind:'grain',name:'ข้าวที่ก้นถัง',keys:[[0,[-3.63,-86.40,.137]],[72.68,[-3.63,-86.40,.137]],
    [73,['camp-measure',0,0,.05]]]},
  {id:'officer-ration',kind:'cup',name:'ถ้วยข้าวของคราม',keys:[[0,[-.01,-83.53,.89]],[83.5,[-.01,-83.53,.89]],
    [84.75,[.12,-83.46,1.23]],[85.8,[.41,-83.39,1.22]],[86.9,[.41,-83.39,1.22]],[88,[-.01,-83.53,.89]]],
    grips:[['enemyCommander',0,82.95,88.4,[-.075,0,.05]]]},
  {id:'officer-grain',kind:'grain',name:'ส่วนแบ่งของแม่ทัพ',keys:[[0,['officer-ration',0,0,.085]],[85.85,['officer-ration',0,0,.085]],
    [86.55,FILM_CAMP_POT]]},
  {id:'reserved-first',kind:'bread',name:'ขนมปังที่กันไว้ชิ้นแรก',keys:[[0,[-13.53,-5.87,1.08]],[89.3,[-13.53,-5.87,1.08]],
    [90,[-13.28,-5.63,1.28]],[90.6,[-12.99,-5.85,1.08]]],grips:[['town-2',0,88.85,91,[0,.07,.05]]]},
  {id:'reserved-second',kind:'bread',name:'ขนมปังที่กันไว้ชิ้นที่สอง',keys:[[0,[-13.17,-5.90,1.08]],[90.98,[-13.17,-5.90,1.08]],
    [91.52,[-12.93,-5.62,1.29]],[92.23,[-12.60,-5.87,1.08]]],grips:[['town-2',0,90.65,92.57,[0,.09,.05]]]},
  {id:'courier-loaf',kind:'bread',name:'ขนมปังส่วนคนส่งสาร',keys:[[0,[-13.81,-5.89,1.08]],[92.8,[-13.81,-5.89,1.08]],
    [93.6,[-13.64,-5.54,1.22]],[94.32,[-13.82,-5.34,1.17]],[94.72,[-13.82,-5.34,1.17]],[95.65,['town-5',.28,.11,1.21]],
    [115,['town-5',.28,.11,1.21]],[116.5,[-18.15,-3.26,.73]]],
    grips:[['town-2',1,92.35,94.85,[.15,0,.015]],['town-5',0,93.85,116.95,[-.13,0,.015]]]},
  {id:'bandage-roll',kind:'bandage',name:'ม้วนผ้าพันแผล',keys:[[0,FILM_DRESSING_TABLE]]}
];

// Existing porters and households keep their own cargo, even when the carrier
// is out of shot. Bake the ground marks from the path at pickup and setdown.
function filmPlanCargo(def){
  const clips=def.actions.filter(c=>c.heldItem==='sack'||c.heldItem==='box').sort((a,b)=>a.start-b.start);
  if(!clips.length)return [];
  const kind=clips[0].heldItem,held=[def.id,.417,0,1.105];
  const keys=[];
  let rest;
  function floorAt(at){
    const pos=filmPathSample(def.path,at,def.heading),pose=filmActionAt(def,at,pos);
    const heading=filmFacing(def,at,pos,pose,filmTargetAt(pose.clip?.lookAt,at));
    return filmActorMark({...pos,heading,scale:def.scale},.44,0,kind==='sack'?.335:.26);
  }
  for(const clip of clips){
    if(clip.action==='pickup'){
      rest??=floorAt(clip.start+.85);
      keys.push([clip.start,rest],[clip.start+.86,rest],[clip.end,held]);
    }else if(clip.action==='setdown'){
      rest=clip.restPoint??(def.id==='store-guard'&&clip.start<100?filmKitchenMark([-15,12.96,.85]):floorAt(clip.start+1.2));
      keys.push([clip.start,held],[clip.start+1.18,rest],[clip.end,rest]);
    }else if(!keys.length)keys.push([clip.start,held]);
  }
  return [{id:def.id+'-cargo',kind,carrier:def.id,name:kind==='sack'?'ถุงเสบียง':'ลังสินค้า',keys}];
}

const FILM_REACTIONS={
  scout:[[34.6,39.8,'urgent','king'],[111.8,118,'concern','child'],[150.8,155,'concern','mother'],[166.8,174,'warm','child']],
  commander:[[40,44.3,'firm','king'],[142,146,'firm','mother'],[187,195,'concern','woundedEnemy']],
  child:[[27.3,34.8,'concern','mother'],[130,137.5,'concern','scout'],[149.6,155.8,'concern','mother'],
    [166,174,'warm','scout'],[253.6,260.6,'warm','citizen-7'],[281,282.75,'concern',FILM_BOWL_CHIP],
    [282.75,286.1,'concern','town-0'],[286.1,290,'concern',FILM_BOWL_CHIP],
    [290,295,'question','mother'],[295,300,'concern',FILM_BOWL_CHIP],[308.7,315,'firm',FILM_BOWL_CHIP],
    [319.1,324,'startled',[0,-28,3]],[324,329,'hope','mother'],[329,336.5,'question',[0,-28,3]]],
  mother:[[26.7,34,'concern',[-1.28,-61.85,.37]],[254,259.4,'warm','citizen-7'],
    [319.5,324.4,'startled',[0,-28,3]],[324.4,332,'warm','child'],[332,337,'concern',[0,-28,3]]],
  'town-0':[[16.4,21.5,'warm',FILM_BOWL_SHOW],[271.10,279,'warm','child'],[279,281,'concern','child']],
  'citizen-7':[[253,260,'warm','mother']], 'ward-runner':[[66,70.5,'firm','queen']],
  engineer:[[195,201,'urgent',[-4.3,-25.3,.82]],[319.1,322.3,'question',[1,-33,2]]],
  woundedEnemy:[[185,190,'concern','guard-1'],[249,250.8,'concern','medic']],
  medic:[[228,235,'concern','woundedEnemy'],[248.3,251.2,'warm','woundedEnemy']]
};
function filmSilentReactions(time,cast){
  for(const [id,beats] of Object.entries(FILM_REACTIONS)){
    const beat=beats.find(([start,end])=>time>=start&&time<end);
    if(!beat)continue;
    const [start,end,tone,to]=beat,actor=cast[id],weight=filmContactWeight(time,start,end);
    const partner=cast[to];
    actor.gazeTarget=partner?[partner.x,partner.y,partner.z+partner.scale*1.73]:to.slice();
    actor.gazeWeight=weight;actor.reaction={tone,weight};
  }
}

function filmStagePerformance(time,actors,cart,winch){
  const cast=Object.fromEntries(actors.map(a=>[a.id,a])),byId={},props=[];
  for(const track of FILM_PROP_SCORE){
    let point=filmTrackPoint(track.keys,time,cast,byId);
    if(track.id==='store-guard-cargo'&&time>=58.82&&time<60.25){
      const transfer=filmPhase(time,58.82,59.22),settle=filmPhase(time,59.47,59.72);
      point=filmVector(filmVector(point,filmKitchenMark([-14.60,13.21,1.065]),transfer),filmKitchenMark([-15,12.96,.85]),settle);
    }
    const prop={id:track.id,kind:track.kind,name:track.name,point};
    if(track.id==='kitchen-ladle')prop.tilt=filmContactWeight(time,60.18,60.80,.16)*1.05;
    byId[track.id]=prop;props.push(prop);
    for(const [id,side,start,end,offset] of track.grips||[]){
      if(time>=start&&time<end)filmHand(cast[id],side,filmOffset(point,filmTiltOffset(offset,prop.tilt)),filmContactWeight(time,start,end));
    }
    const carrier=cast[track.carrier];
    if(carrier?.heldItem){
      carrier.cargoProp=track.id;
      prop.scale=carrier.scale;
      const age=carrier.actionTime;let weight=carrier.action==='pickup'?filmPhase(age,.08,.85):
        carrier.action==='setdown'?1-filmPhase(age,1.22,1.97):1;
      if(track.id==='store-guard-cargo'&&time>=59.43&&time<61)
        weight*=1-filmPhase(time,59.43,59.57);
      for(const side of [0,1]){
        const width=(side?1:-1)*.24*carrier.scale;
        filmHand(carrier,side,filmOffset(point,[-Math.sin(carrier.heading)*width,Math.cos(carrier.heading)*width,.019]),weight);
      }
    }else if(carrier)prop.scale=carrier.scale;
  }
  filmSilentReactions(time,cast);
  const grip=(id,side,point,start,end,shape='grip')=>filmHand(cast[id],side,point,filmContactWeight(time,start,end),shape);
  if(time>=16.05&&time<22.85){
    const thumb=filmPhase(time,FILM_THUMB_CUE-.08,FILM_THUMB_CUE+.29);
    const mark=filmVector([.13,-.15,-.015],FILM_CHIP_OFFSET,thumb);
    grip('town-0',1,filmOffset(byId['saved-bowl'].point,mark),16.05,22.85,'thumb');
  }
  // The store guard sets the shield against the wagon before taking the bag.
  // Keep a single prop: the rig hides its shield as the prop leaves the hand.
  if(time>=49.0){
    const guard=cast['store-guard'],park=[-16.0,17.69,.385];
    const move=filmPhase(time,49,49.91),arc=Math.sin(move*Math.PI);
    const center=filmVector([-15.576,16.858,.68],park,move);
    center[2]+=.15*arc;
    const normal=filmMix(2.725,0,move),tilt=.24*move;
    guard.stagedShield=true;guard.gear.shield=0;
    const crouch=filmPhase(time,49.48,49.88)*(1-filmPhase(time,49.95,50.21));
    if(crouch>0)guard.effort={crouch:.44*crouch,lean:.17*crouch};
    props.push({id:'store-guard-rested-shield',kind:'rested-shield',name:'โล่พิงเกวียน',point:center,normal,tilt});
    const atHandle=[center[0]-.10*Math.cos(normal),center[1]-.10*Math.sin(normal),center[2]];
    filmHand(guard,1,atHandle,1-filmPhase(time,49.91,50.04));
  }
  // Both cook hands support the sack while the guard still holds it. The
  // cook guides it onto the bench, then takes the ladle with the freed hand.
  const bag=byId['store-guard-cargo'].point;
  filmHand(cast['market-cook'],0,filmOffset(bag,[-.13,-.19,.065]),
    filmPhase(time,58.86,59.11)*(1-filmPhase(time,59.59,59.69)));
  filmHand(cast['market-cook'],1,filmOffset(bag,[.14,-.08,.065]),
    filmPhase(time,58.86,59.11)*(1-filmPhase(time,59.73,60.03)));
  byId['store-guard-cargo'].open=filmPhase(time,59.36,59.68)*(1-filmPhase(time,63.3,64.6));
  byId['officer-ration'].tilt=filmContactWeight(time,85.1,87.2,.62)*1.08;
  const strain=filmContactWeight(time,136.4,145.8,.85);
  const cartMark=(long,side,height)=>filmActorMark({x:cart.x,y:cart.y,z:cart.z,heading:cart.rotation},long,side,height);
  const wheel=cartMark(1.15,1.39,.59-cart.sink);
  for(const [start,end] of [[24.8,29],[120.3,130.4]]){
    const weight=filmContactWeight(time,start,end);
    if(weight){
      cast.mother.effort={crouch:.54*weight,lean:.20*weight};
      filmHand(cast.mother,0,filmOffset(wheel,[0,.13,.09]),weight);
      filmHand(cast.mother,1,filmOffset(wheel,[0,-.13,.14]),weight);
    }
  }
  if(strain){
    for(const [id,long,lateral,alongRail] of [['commander',-1.63,0,false],['guard-0',.34,.99,true],['guard-1',.34,-.99,true],['mother',1.16,1.26,true]]){
      const full=filmContactWeight(time,136.4+(id==='mother'?.95:id==='guard-1'?.45:0),145.8,.85);
      cast[id].effort={crouch:full*(.24+.09*cart.sink/FILM_WHEEL_SINK),lean:full*.22};
      for(const side of [0,1]){
        const spread=(side?1:-1)*.19*(lateral<0?-1:1);
        filmHand(cast[id],side,cartMark(long+(alongRail?spread:0),lateral+(alongRail?0:spread),
          (id==='commander'?.92:1.1)-cart.sink*.45),full);
      }
    }
  }
  if(time>=131&&time<138){
    const child=cast.child,guide=cast.scout,point=[child.x*.63+guide.x*.37,child.y*.63+guide.y*.37,child.z*.5+.91];
    grip('child',1,point,131,138);grip('scout',0,point,131,138);
  }
  // Both pegs and both palms use the same drum angle, including the hold
  // while the wedge is still in the rail.
  grip('engineer',0,filmWinchPeg(winch.angle),107.55,114.18);
  grip('engineer',0,filmTimberGrip(winch.timber,.42),199,211.45);
  grip('engineer',1,filmTimberGrip(winch.timber,.19),200.5,211.38);
  if(time>=166&&time<174){
    const pressure=filmContactWeight(time,168.6,172.5,.9);
    cast.scout.gripPressure=pressure;cast.child.gripPressure=pressure;
  }
  for(const [id,phase,start] of [['scout',0,204],['engineer',Math.PI,214]]){
    grip(id,0,filmWinchPeg(winch.angle+phase),start,224.35);
    grip(id,1,[FILM_WINCH.x+.16,FILM_WINCH.y+(id==='scout'?.14:-.14),FILM_WINCH.z],start+.32,224.48);
    if(time>start&&time<224.5)cast[id].effort={lean:.23,crouch:.08+.045*Math.sin(winch.angle+phase)};
  }
  for(const [id,start,end] of [['guard-1',187.3,225.5],['medic',238,269]]){
    const weight=filmContactWeight(time,start,end,.45);
    if(weight){
      const helper=cast[id],patient=cast.woundedEnemy;
      helper.support={partner:patient.id,weight};patient.support={partner:id,patient:true,weight};
    }
  }
  // The rendered forearm supplies the final contact marks for the roll.
  // Its remaining length and the sleeve on the patient use the same progress.
  const roll=byId['bandage-roll'],wrap=filmPhase(time,FILM_WRAP_START,FILM_WRAP_END);
  roll.remaining=1-.76*wrap;
  if(time>=227.6&&time<237.4){
    cast.medic.treating=true;
    filmHand(cast.woundedEnemy,0,[17.42,5.82,.85],filmContactWeight(time,227.6,237.25,.5));
  }
  grip('child',0,FILM_BOWL_CHIP,281.55,289.75,'thumb');
  return props;
}
