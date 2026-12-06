'use strict';

// All marks are relative to the existing rig. The screenplay owns carried
// cargo and paired hands. These gestures only use hands free for a local errand.
function storyVillageHandsFree(actor) {
  return !actor.contacts&&!actor.heldItem&&!actor.handWith&&!actor.handTarget&&!actor.handhold&&
    !['carry','pickup','setdown','pull','tap'].includes(actor.action);
}
function storyVillageHands(resident,action,age,hip,lean,hands,moving){
  const [x,y,z]=hip;
  const hand=(forward,side,height)=>[x+lean+forward,y+side,z+height];
  const working=!moving&&(action==='work'||action==='inspect');
  const beat=(1-Math.cos(age*2.8))/2;
  switch(resident.trade){
    case 'baker':
      hands[1]=hand(.25,.061,.20);
      if(working)hands[0]=hand(.26+.085*beat,-.05,.36-.048*beat);
      break;
    case 'herbalist':
    case 'potter':
      if(working){
        const rim=.32*resident.build;
        hands[1]=[.075,y+rim+.03,z+.061];
        hands[0]=hand(.18+.06*beat,rim*(.45+.19*beat),.23+.09*(1-beat));
      }
      break;
    case 'weaver':
      if(working){
        hands[1]=hand(.17,.19,.21);
        hands[0]=hand(.22+.13*beat,-.035-.24*beat,.22+.08*beat);
      }
      break;
    case 'fisher':
      if(working){
        hands[1]=hand(.11,.24,.14);
        hands[0]=hand(.18+.12*beat,.035-.16*beat,.20+.11*beat);
      }
      break;
    case 'courier':
      if(action==='walk'||action==='idle'||working)hands[1]=hand(.17,.16,.32);
      break;
  }
}

function drawStoryVillageClothes(actor,pose,time,knees,simple,{face,loft,tube,oval,box,chestPoint}){
  const {trade,garment,build,palette}=actor.villager;
  const {hip,lean,shoulderZ}=pose,[,y,z]=hip;
  const front=(x,side,h)=>chestPoint([x,y+side*build,h]);
  const shoulder=side=>front(lean+.10,side,shoulderZ+.032);
  const belt=side=>front(lean*.19+.19,side,z+.095);
  const n=simple?5:8;
  function band(a,b,half,colour,offset=0){
    const edge=(p,d)=>[p[0],p[1]+d,p[2]];
    face([edge(a,offset-half),edge(a,offset+half),edge(b,offset+half),edge(b,offset-half)],colour);
  }
  // The mid mark follows the front plane of the ribcage as the body leans.
  function strap(side,opposite,half,colour,offset=0){
    const a=shoulder(side),b=front(lean*.78+.225,(side+opposite)*.5,shoulderZ-.18),c=belt(opposite);
    band(a,b,half,colour,offset);band(b,c,half,colour,offset);
  }

  if(garment==='vest'){
    for(const sign of [-1,1]){
      const neck=shoulder(sign*.114),seam=shoulder(sign*.252);
      const rib=front(lean*.76+.150,sign*.231,shoulderZ-.20),lapel=front(lean*.76+.210,sign*.066,shoulderZ-.21);
      const outside=belt(sign*.226),inside=belt(sign*.051);
      face([neck,seam,rib,lapel],palette.dark);
      face([lapel,rib,outside,inside],palette.dark);
      if(!simple)tube(neck,lapel,.011,palette.trim,.011,4);
    }
  }else if(garment==='apron'){
    const cloth=trade==='baker'?'#e9dbb9':'#925a41';
    const top=sign=>front(lean*.91+.201,sign*.132,shoulderZ-.102);
    const waist=sign=>front(.226,sign*.191,z+.08);
    face([top(-1),top(1),waist(1),waist(-1)],cloth);
    // Sew the pocket into the grid so its face follows the apron on a bent
    // thigh without a second polygon fighting for the same pixels.
    const columns=simple?[-1,0,1]:[-1,-.52,.52,1],rows=simple?[0,.5,1]:[0,.35,.61,1];
    const grid=rows.map(drop=>columns.map(across=>{
      const knee=storyActorMix(knees[0],knees[1],(across+1)/2);
      const flutter=storyActorFabric(pose,time,across,drop);
      const hem=[knee[0]+.137+.045*(1-across*across),
        y+across*.226*build,Math.max(.07,Math.min(z-.075,knee[2]+.071))];
      const p=storyActorMix(waist(across),hem,drop);
      return [p[0]+.025*Math.sin(Math.PI*drop)+flutter[0]*.35,p[1]+flutter[1]*.48,p[2]+flutter[2]];
    }));
    for(let r=1;r<rows.length;r++)for(let c=1;c<columns.length;c++){
      const pocket=!simple&&r===2&&c===2;
      face([grid[r-1][c-1],grid[r-1][c],grid[r][c],grid[r][c-1]],pocket?(trade==='baker'?'#c7b68f':'#764b39'):cloth);
    }
    for(const sign of [-1,1])band(shoulder(sign*.17),top(sign),.017,palette.trim);
  }else if(garment==='wrap'){
    strap(-.209,.125,.0325,palette.dark,-.0475);
    strap(-.209,.125,.015,palette.trim);
    strap(-.209,.125,.0325,palette.dark,.0475);
  }else if(garment==='straps'){
    for(const sign of [-1,1])strap(sign*.178,sign*.111,.032,palette.trim);
  }else if(garment==='satchel'||garment==='shawl'){
    strap(-.176,.185,.030,'#815a40');
  }

  // Goods sit beside the hip so a box or supply sack can still fill both arms.
  const side=y+.312*build,base=z-.18;
  if(trade==='herbalist'){
    const rows=[[base,.081,.085],[base+.045,.118,.11],[base+.21,.151,.139],[base+.236,.154,.141]];
    loft(rows.map(([h,rx,ry])=>[h,rx,ry,-.035,side]),'#ab8251',n);
    loft([[base+.204,.153,.141,-.035,side],[base+.230,.156,.144,-.035,side]],'#d0ae72',n);
    for(let i=0;i<(simple?3:5);i++){
      const a=i*2.4,dx=Math.cos(a),dy=Math.sin(a),root=[-.036+dx*.052,side+dy*.052,base+.23];
      const tip=[root[0]+dx*.12,root[1]+dy*.12,root[2]+.14+(i%2)*.060];
      const middle=storyActorMix(root,tip,.58),w=.036;
      face([root,[middle[0]-dy*w,middle[1]+dx*w,middle[2]],tip,[middle[0]+dy*w,middle[1]-dx*w,middle[2]]],
        i%2?'#779956':'#507b50');
    }
  }else if(trade==='potter'){
    loft([[base,.064,.062],[base+.041,.109,.098],[base+.13,.111,.102],
      [base+.197,.056,.055],[base+.234,.061,.057]].map(([h,rx,ry])=>[h,rx,ry,.067,side]),'#b96948',n);
    if(!simple){
      tube([.121,side,base+.163],[.215,side,base+.163],.016,'#9f553c',.016,4);
      tube([.215,side,base+.163],[.16,side,base+.075],.016,'#9f553c',.016,4);
    }
  }else if(trade==='baker'&&actor.id!=='town-2'&&actor.id!=='market-cook'&&storyVillageHandsFree(actor)){
    const h=pose.hands[1],loaf=[h[0]+.035,h[1]-.048,h[2]+.076];
    oval(loaf,[.124,.175,.082],'#cb904e',n);
    if(!simple)for(const offset of [-.069,.028]){
      const [lx,ly,lz]=loaf;
      face([[lx+.057,ly+offset-.033,lz+.063],[lx+.075,ly+offset-.018,lz+.061],
        [lx-.004,ly+offset+.044,lz+.082],[lx-.024,ly+offset+.037,lz+.082]],'#eed09a');
    }
  }else if(trade==='weaver'){
    const from=[-.10,y+.257*build,z+.14],to=[-.125,y+.295*build,z+.35];
    tube(from,to,.075,palette.trim,.072,n);
    tube(storyActorMix(from,to,.16),storyActorMix(from,to,.85),.080,palette.dark,.080,n);
  }else if(trade==='fisher'){
    const turns=simple?1:2,segments=simple?6:8;
    for(let turn=0;turn<turns;turn++){
      const loop=Array.from({length:segments},(_,i)=>{
        const a=i*2*Math.PI/segments;
        return [-.012+.092*Math.cos(a),side+.019*turn,z-.032+.130*Math.sin(a)];
      });
      for(let i=0;i<segments;i++)tube(loop[i],loop[(i+1)%segments],.016,'#cea771',.016,3);
    }
  }else if(trade==='courier'){
    box([.002,side,z-.037],[.229,.137,.239],'#79523d');
    box([.018,side+.067,z+.012],[.197,.028,.112],palette.dark);
    if(!simple)box([.025,side+.087,z-.018],[.038,.019,.039],palette.trim);
  }
}
