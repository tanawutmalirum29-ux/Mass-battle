'use strict';

// The opening three cuts share the pavilion, the fourth its roadside. Later beats still use the same
// complete timed storyboard, including established subtitle/voice keys.
const DRAMA_FUNERAL_CAST=[
  {id:'lada',name:'ลดา',role:'civilian',description:'พี่สาวฝาแฝด ผู้รอดชีวิตจากแม่น้ำ'},
  {id:'teera',name:'ธีรวัฒน์',role:'civilian',description:'สามีของลดาและคนรักของมาลา ผู้ร่วมจัดฉาก'},
  {id:'mala',name:'มาลา',role:'civilian',description:'น้องสาวที่จัดงานศพของตัวเองเพื่อสวมชื่อพี่'},
  {id:'serm',name:'ลุงเสริม',role:'civilian',description:'คนที่พาลดาออกจากโรงพยาบาล'}
];
// The twins share a family resemblance but not the same mesh. Face profiles
// stay constant through lighting, clothing changes and all performances.
const DRAMA_FACIAL_GEOMETRY=Object.freeze({
  lada:Object.freeze({width:.169,height:.989,jaw:.84,chin:.78,chinForward:.004,
    cheek:1.060,zygoma:.009,nose:.052,noseWidth:1.03,bridge:.92,tipRise:.006,
    eyeSpacing:1.065,eyeHeight:1.08,eyeWidth:.99,eyeSlant:.003,browArch:.014,mouthWidth:.97}),
  mala:Object.freeze({width:.171,height:1.024,jaw:.91,chin:.94,chinForward:.009,
    cheek:1.015,zygoma:.016,nose:.057,noseWidth:.94,bridge:1.09,tipRise:-.002,
    eyeSpacing:.990,eyeHeight:.92,eyeWidth:1.045,eyeSlant:.008,browArch:.008,browRise:.002,mouthWidth:1.025}),
  teera:Object.freeze({width:.181,height:1.10,jaw:1.12,chin:1.06,chinForward:.013,
    cheek:.974,zygoma:.004,nose:.072,noseWidth:1.06,bridge:1.13,tipRise:-.007,
    eyeSpacing:.945,eyeHeight:.90,eyeWidth:.99,eyeSlant:.002,browArch:.006,browRise:-.004,mouthWidth:1.055})
});
const DRAMA_LADA_PATH=[[0,0,-3.8,0],[4.45,0,-3.8,0],[7.85,.04,.02,.027],[10.25,.08,1.65,.027],[14.15,.32,4.20,.027,'stop'],[60,.32,4.20,.027]];
const DRAMA_FUNERAL_MARKS={photo:[-1.8,8.22,2.25],urn:[-1.05,8.65,1.37],door:[0,0,1.6]};
const dramaPalette=(cloth,dark,trim,skin='#d6a586',hair='#27232b')=>({cloth,dark,trim,skin,hair});
// A conversation heading survives the exact frame where a walking bout
// starts or stops. Remember the whole bout across intermediate path corners,
// rather than restarting a turn at every waypoint. This is stateless so a
// reverse seek produces exactly the same body orientation.
function dramaPathSample(path,time,defaultHeading=Math.PI/2){
  const smoothPath=path.map(point=>point[5]===undefined?[point[0],point[1],point[2],point[3],point[4],.55]:point);
  const pose=filmPathSample(smoothPath,time,defaultHeading);
  let index=0;
  while(index<path.length-2&&time>=path[index+1][0])index++;
  const moves=i=>i>=0&&Math.hypot(path[i+1][1]-path[i][1],path[i+1][2]-path[i][2])>.001;
  if(pose.moving){
    let first=index;
    while(first>0&&moves(first-1))first--;
    return {...pose,motionStart:path[first][0],motionStop:null};
  }
  let last=index-1;
  while(last>=0&&!moves(last))last--;
  return {...pose,motionStart:null,motionStop:last>=0?path[last+1][0]:null};
}
function dramaFacing(pose,restHeading,time,duration=.85){
  if(pose.moving)return filmAngle(restHeading,pose.heading,filmPhase(time,pose.motionStart??pose.segmentStart,(pose.motionStart??pose.segmentStart)+duration));
  return Number.isFinite(pose.motionStop)?filmAngle(pose.heading,restHeading,filmPhase(time,pose.motionStop,pose.motionStop+duration)):restHeading;
}
const DRAMA_FORMAL=[
  {face:0,garment:'wrap',hat:'braid',build:.92,age:'adult',trade:'guest',palette:dramaPalette('#93a7a9','#526972','#b9c5be')},
  {face:1,garment:'vest',build:1.04,age:'adult',trade:'guest',palette:dramaPalette('#33373e','#232632','#a8a6a4','#c79475')},
  {face:0,garment:'wrap',hat:'braid',build:.92,age:'adult',trade:'guest',palette:dramaPalette('#34323a','#292632','#a9a5a1')}
];
function dramaFuneralEpisode(story){
  if(story.id==='still-alive-ep01')return {...story,illustratedShots:5,cast:DRAMA_FUNERAL_CAST};
  if(story.id==='still-alive-ep02')return {...story,illustratedShots:4,cast:[...DRAMA_FUNERAL_CAST,DRAMA_NURSE,DRAMA_NAPHA]};
  if(story.id==='still-alive-ep03')return {...story,illustratedShots:4,cast:[DRAMA_NAPHA,...DRAMA_FUNERAL_CAST.slice(0,3),DRAMA_REGISTRAR,DRAMA_PLOEN]};
  if(story.id==='still-alive-ep04')return {...story,illustratedShots:3,cast:[DRAMA_FUNERAL_CAST[0],DRAMA_FUNERAL_CAST[3],DRAMA_PLOEN,DRAMA_NURSE,DRAMA_REGISTRAR]};
  if(story.id==='still-alive-ep12')return {...story,illustratedShots:7,cast:[...DRAMA_FUNERAL_CAST,DRAMA_CHAIR,DRAMA_REGISTRAR,DRAMA_INTERVIEWER,DRAMA_NAPHA,DRAMA_PLOEN,DRAMA_FLOWER_VENDOR]};
  if(story.id==='still-alive-ep11')return {...story,illustratedShots:5,cast:[...DRAMA_FUNERAL_CAST.slice(0,3),DRAMA_REGISTRAR,DRAMA_CHAIR,DRAMA_NAPHA,DRAMA_PLOEN,DRAMA_SECRETARY]};
  if(story.id==='still-alive-ep10')return {...story,illustratedShots:4,cast:[...DRAMA_FUNERAL_CAST.slice(0,3),DRAMA_INTERVIEWER]};
  if(story.id==='still-alive-ep09')return {...story,illustratedShots:5,cast:[...DRAMA_FUNERAL_CAST,DRAMA_REGISTRAR,DRAMA_NURSE,DRAMA_NAPHA]};
  if(story.id==='still-alive-ep08')return {...story,illustratedShots:5,cast:[...DRAMA_FUNERAL_CAST.slice(0,3),DRAMA_PLOEN,DRAMA_FLOWER_VENDOR,DRAMA_REGISTRAR,DRAMA_NAPHA]};
  if(story.id==='still-alive-ep07')return {...story,illustratedShots:4,cast:[...DRAMA_FUNERAL_CAST.slice(0,3),DRAMA_CHAIR,DRAMA_REGISTRAR,DRAMA_PLOEN]};
  if(story.id==='still-alive-ep06')return {...story,illustratedShots:4,cast:[...DRAMA_FUNERAL_CAST.slice(0,3),DRAMA_NAPHA]};
  if(story.id==='still-alive-ep05')return {...story,illustratedShots:5,cast:[...DRAMA_FUNERAL_CAST.slice(0,3),DRAMA_NAPHA,DRAMA_PLOEN]};
  return story;
}
function dramaFuneralCamera(t,scene){
  const words=scene.moments.flatMap(beat=>beat.subtitle?[beat.subtitle]:[]);
  const lead=words[0].start,reply=words[1].start,returnToLada=words[2].start;
  const shots=[
    {end:3.4,eye:[-2.62,6.18,2.04],endEye:[-2.55,6.54,2.08],target:[-1.80,8.32,2.15],endTarget:[-1.65,8.32,2.12],fov:35},
    {end:8.3,eye:[-1.69,-5.45,1.68],endEye:[-1.55,-3.2,1.58],target:[.25,4.4,1.65],endTarget:[.19,4.85,1.52],fov:51},
    {end:lead-.45,eye:[-1.82,2.12,1.74],endEye:[-1.95,3.82,1.75],target:[.39,6.15,1.53],endTarget:[.78,6.42,1.50],fov:44},
    {end:reply-.10,eye:[-2.05,6.78,1.89],endEye:[-1.84,6.67,1.82],target:[.18,4.38,1.42],endTarget:[.24,4.29,1.45],fov:43},
    {end:returnToLada-.14,eye:[-1.21,4.75,1.70],endEye:[-1.12,4.84,1.70],target:[.85,7.27,1.42],endTarget:[.80,7.29,1.43],fov:43},
    {end:60,eye:[-1.88,6.34,1.91],endEye:[-1.66,6.20,1.84],target:[.26,4.33,1.38],endTarget:[.30,4.31,1.40],fov:41}
  ];
  const n=shots.findIndex(s=>t<s.end),i=n<0?shots.length-1:n,s=shots[i];
  const p=filmPhase(t,i?shots[i-1].end:0,i===shots.length-1?scene.end:s.end);
  return {eye:filmVector(s.eye,s.endEye,p),target:filmVector(s.target,s.endTarget,p),fov:s.fov,
    label:'ศาลาวัด · งานศพของมาลา',foregroundCast:['lada','teera','mala']};
}
// Marks continue from the previous cut rather than placing actors afresh.
function dramaTempleBlocking(t,story){
  const second=story.scenes[1],third=story.scenes[2],end=third.end,u=second.start,v=third.start;
  const floor=.027;
  const paths=[
    [[u,.32,4.20,floor],[u+2.55,.32,4.20,floor],[u+4.9,.20,3.96,floor,'stop'],
      [v+.6,.20,3.96,floor],[v+3.62,.18,3.81,floor,'stop'],[end,.18,3.81,floor]],
    [[u,.63,7.20,.013],[u+.35,.63,7.20,.013],[u+3.80,.71,5.51,floor,'stop'],
      [v+8.55,.71,5.51,floor],[v+11.62,.57,5.18,floor,'stop'],[end,.57,5.18,floor]],
    [[u,1.90,7.38,.013],[u+2.35,1.90,7.38,.013],[u+3.65,1.96,6.59,.013],
      [u+5.70,1.54,5.30,.013,'stop'],[v+.17,1.54,5.30,.013],
      [v+4.85,1.88,6.60,.013,'stop'],[end,1.88,6.60,.013]]
  ];
  return paths.map((path,i)=>dramaPathSample(path,t,i===0?Math.PI/2:-Math.PI/2));
}
function dramaTempleExchangeCamera(t,scene,index){
  const words=scene.moments.flatMap(beat=>beat.subtitle?[beat.subtitle]:[]);
  const reply=words[1].start,spoken=words[0].start;
  const table=index===1?[
    {end:spoken-.45,eye:[-1.55,2.87,1.93],endEye:[-1.40,3.12,1.82],
      target:[.93,5.51,1.36],endTarget:[.89,5.22,1.30],fov:49,label:'ธีรขยับมาคั่นระหว่างสองพี่น้อง'},
    {end:reply-.13,eye:[2.42,2.74,1.74],endEye:[2.35,2.89,1.67],
      target:[1.04,4.95,1.46],endTarget:[1.03,4.93,1.47],fov:44,label:'มาลาถามให้ได้ยินกันสองคน'},
    {end:scene.end,eye:[2.58,4.80,1.76],endEye:[2.37,4.75,1.71],
      target:[.36,4.04,1.45],endTarget:[.28,4.01,1.46],fov:44,label:'ลดาตอบโดยไม่หลบตา'}
  ]:[
    {end:spoken-.35,eye:[-1.70,1.12,2.08],endEye:[-1.57,1.47,1.94],
      target:[.77,5.62,1.38],endTarget:[.75,5.69,1.43],fov:51,label:'มาลาถอยออกแล้วหันหาแขก'},
    {end:reply-.16,eye:[2.22,4.75,1.76],endEye:[2.19,4.84,1.71],
      target:[1.85,6.56,1.44],endTarget:[1.86,6.57,1.48],fov:40,label:'มาลาเปลี่ยนเป็นน้ำเสียงห่วงใยต่อหน้าแขก'},
    {end:scene.end,eye:[-1.20,3.17,1.78],endEye:[-1.11,3.16,1.69],
      target:[.38,5.11,1.42],endTarget:[.39,5.14,1.46],fov:48,label:'ธีรรอให้แขกถอยก่อนพูดเบาลง'}
  ];
  const i=Math.max(0,table.findIndex((s,n)=>t<s.end||n===table.length-1)),s=table[i];
  const p=filmPhase(t,i?table[i-1].end:scene.start,s.end);
  return {eye:filmVector(s.eye,s.endEye,p),target:filmVector(s.target,s.endTarget,p),fov:s.fov,
    label:s.label,foregroundCast:['lada','teera','mala']};
}
const dramaHeadMark=(p,z=1.59)=>[p.x,p.y,(p.z||0)+z];
function dramaTemplePerformance(t,subtitle,actor,scene){
  if(subtitle?.speaker!==actor.name)return null;
  const age=t-subtitle.start,span=subtitle.end-subtitle.start;
  const mode=scene===1?(actor.id==='mala'?'concern':'firm'):actor.id==='mala'?'warm':'firm';
  const soft=scene===1&&actor.id==='mala'||scene===2&&actor.id==='teera';
  // The cue envelope sets expression; it is not lip-sync from model PCM.
  const weight=filmPhase(age,0,.20)*(1-filmPhase(age,span-.22,span));
  const beat=Math.sin(Math.PI*age*(soft?2.25:2.9))**2;
  const mouth=weight*beat*(soft?.37:.61);
  return {tone:mode,weight,mouth,round:mouth*.22,accent:weight*beat*(soft?.12:.58)};
}
function dramaFuneralFrame(t,story){
  const board=plannedEpisodeFrame(t,story);
  if(story.id==='still-alive-ep12'&&story.illustratedShots&&board.shotIndex<story.illustratedShots)return board.shotIndex<3?dramaFinalBoardFrame(t,board):dramaFinalMorningFrame(t,board);
  if(story.id==='still-alive-ep11'&&story.illustratedShots&&board.shotIndex<story.illustratedShots)return board.shotIndex<2?dramaDecisionFrame(t,board):dramaNamingFrame(t,board);
  if(story.id==='still-alive-ep10'&&story.illustratedShots&&board.shotIndex<story.illustratedShots)
    return board.shotIndex===0?dramaDressingFinaleFrame(t,board,true):dramaAccountabilityFrame(t,board);
  if(story.id==='still-alive-ep09'&&story.illustratedShots&&board.shotIndex<story.illustratedShots)
    return board.shotIndex===0?dramaShareHoldFrame(t,board):board.shotIndex<3?dramaWitnessLiftFrame(t,board):dramaSeparationFrame(t,board);
  if(story.id==='still-alive-ep08'&&story.illustratedShots&&board.shotIndex<story.illustratedShots)
    return board.shotIndex===0?dramaArchiveExcerptFrame(t,board):board.shotIndex===1?dramaFlowerVendorFrame(t,board):dramaArchiveFalloutFrame(t,board);
  if(story.id==='still-alive-ep07'&&story.illustratedShots&&board.shotIndex<story.illustratedShots)
    return board.shotIndex<2?dramaGovernanceFrame(t,board):dramaInvitationFrame(t,board);
  if(story.id==='still-alive-ep06'&&story.illustratedShots&&board.shotIndex<story.illustratedShots)
    return board.shotIndex<2?dramaGreenhouseFrame(t,board):dramaArchiveNoticeFrame(t,board);
  if(story.id==='still-alive-ep05'&&story.illustratedShots&&board.shotIndex<story.illustratedShots)
    return [dramaDressingFrame,dramaParkingFrame,dramaLabHallFrame,dramaLodgingFrame,dramaDressingFinaleFrame][board.shotIndex](t,board);
  if(story.id==='still-alive-ep04'&&story.illustratedShots&&board.shotIndex<story.illustratedShots)
    return board.shotIndex===0?dramaWorkshopFrame(t,board):board.shotIndex===1?dramaRecordsFrame(t,board):dramaEvidenceFrame(t,board);
  if(story.id==='still-alive-ep03'&&story.illustratedShots&&board.shotIndex<story.illustratedShots)
    return board.shotIndex===0?dramaBriefingFrame(t,board):board.shotIndex===1?dramaOfficeHallFrame(t,board):board.shotIndex===2?dramaCafeFrame(t,board):dramaLodgingFrame(t,board);
  if(story.id==='still-alive-ep02'&&story.illustratedShots&&board.shotIndex<story.illustratedShots)
    return board.shotIndex===0?dramaRiverBankFrame(t,board):board.shotIndex===1?dramaEmergencyFrame(t,board):board.shotIndex===2?dramaFamilyHouseFrame(t,board):dramaPickupCabinFrame(t,board);
  if(!story.illustratedShots||board.shotIndex>=story.illustratedShots||story.id!=='still-alive-ep01')return board;
  const {subtitle,shotIndex}=board;
  if(shotIndex===3)return dramaTempleRoadFrame(t,board);
  if(shotIndex===4)return dramaOfficeFrame(t,board);
  const floor=.013;
  const continuing=shotIndex>0,sceneStart=board.scene.start;
  const source=continuing?dramaTempleBlocking(t,story):null;
  const p=source?.[0]||dramaPathSample(DRAMA_LADA_PATH,t,Math.PI/2);
  const atTalk=(actor,pos,target,form,i)=>{
    const speaking=subtitle?.speaker===actor.name,turn=Math.atan2(target[1]-pos.y,target[0]-pos.x);
    const settle=continuing?filmPhase(t,pos.segmentStart,pos.segmentStart+.6):
      filmPhase(t,i===0?12.6:10.5,i===0?14.23:15.2);
    const prior=continuing&&pos.segmentStart<=story.scenes[1].start?dramaHeadMark(i===0?{x:.63,y:7.2}:{x:.32,y:4.2}):null;
    const previous=prior?Math.atan2(prior[1]-pos.y,prior[0]-pos.x):pos.heading;
    // Lada takes short backward steps while watching the two conspirators.
    // Facing the path tangent made her snap almost 180 degrees at each step.
    const backing=continuing&&i===0;
    const heading=backing?turn:continuing?dramaFacing(pos,turn,t):pos.moving?pos.heading:filmAngle(previous,turn,settle);
    const performance=continuing?dramaTemplePerformance(t,subtitle,actor,shotIndex):speaking?undefined:null;
    const draw={...actor,...pos,heading,scale:i===1?1.04:.98,villager:form,featured:true,facialGeometry:DRAMA_FACIAL_GEOMETRY[actor.id],
      action:pos.moving?'walk':speaking?'talk':'idle',costume:i===0?'hospital-gown':i===1?'formal-suit':'mourning-dress',actionTime:speaking?t-subtitle.start:pos.moving?t-pos.segmentStart:t,
      speaking,performance,lookAt:target,backpedal:backing&&pos.moving,visible:i!==0||t>=3.38};
    return draw;
  };
  const stand=(x,y,heading)=>({x,y,z:floor,heading,moving:false,speed:0,travel:0,gaitCycles:0,stride:.85,segmentStart:0});
  const teera=source?.[1]||stand(.63,7.20,-Math.PI/2),mala=source?.[2]||stand(1.90,7.38,-Math.PI/2);
  const fromLada=[p.x,p.y,p.z+1.56],towardTeera=dramaHeadMark(teera,1.75);
  const towardMala=dramaHeadMark(mala),towardGuests=[-2.90,2.75,1.49];
  const noticing=shotIndex===1?filmPhase(t,sceneStart+2.2,sceneStart+4.7):shotIndex===2?1:0;
  const toPublic=shotIndex===2?filmPhase(t,sceneStart+2.5,sceneStart+5.05):0;
  const teeraGuest=shotIndex===2?filmPhase(t,sceneStart+2.9,sceneStart+4.9)*(1-filmPhase(t,sceneStart+9.6,sceneStart+11.8)):0;
  const cast=[
    atTalk(DRAMA_FUNERAL_CAST[0],p,filmVector(towardTeera,towardMala,noticing),DRAMA_FORMAL[0],0),
    atTalk(DRAMA_FUNERAL_CAST[1],teera,filmVector(fromLada,towardGuests,teeraGuest*.68),DRAMA_FORMAL[1],1),
    atTalk(DRAMA_FUNERAL_CAST[2],mala,filmVector(fromLada,towardGuests,toPublic),DRAMA_FORMAL[2],2)
  ];
  if(shotIndex===1&&t<sceneStart+5.6){
    cast[2].gazeTarget=[p.x+.14,p.y+.12,.95];
    cast[2].gazeWeight=.60*filmPhase(t,sceneStart+2.6,sceneStart+4.2)*(1-filmPhase(t,sceneStart+4.9,sceneStart+5.6));
    cast[2].reaction={tone:'startled',weight:.56*filmPhase(t,sceneStart,sceneStart+1.4)};
  }
  if(shotIndex===2){
    if(t<sceneStart+5.2)cast[0].reaction={tone:'concern',weight:.58};
    const line=board.scene.moments.find(beat=>beat.subtitle?.speaker==='มาลา')?.subtitle;
    if(line){
      // Public reassurance holds her eye-line through the line; only after
      // finishing does she risk a quick glance at the woman she recognized.
      const maskSlip=filmPhase(t,line.end+.025,line.end+.39)*(1-filmPhase(t,line.end+.68,line.end+1.14));
      if(maskSlip>0){
        cast[2].gazeTarget=fromLada;
        cast[2].gazeWeight=.82*maskSlip;
        cast[2].reaction={tone:'concern',weight:.65*maskSlip};
      }
    }
  }
  for(const side of [-1,1])for(let row=0;row<3;row++){
    const x=side*(row===1?3.74:2.92),y=[1.97,3.14,4.31][row];
    cast.push({id:'mourner-'+side+'-'+row,name:'แขกในงาน',role:'civilian',x,y,z:floor,heading:Math.PI/2,
      action:'sit',actionTime:t,featured:false,detail:0,scale:.91+(row%2)*.02,visible:true,
      lookAt:shotIndex===2?filmVector(fromLada,towardMala,filmPhase(t,sceneStart+1.8+row*.34,sceneStart+4+row*.34)):
        t>6+row*.55+(side>0?.35:0)?fromLada:[.4,7.2,1.57],
      villager:{face:(row+(side>0?1:0))%4,garment:row===1?'wrap':'plain',trade:'guest',build:.96,age:'adult',
        palette:dramaPalette(row===1?'#393741':'#37505a','#292c35','#7a8383',row===0?'#c99778':'#b78569')}});
  }
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-funeral',mood:'solemn',camera:continuing?dramaTempleExchangeCamera(t,board.scene,shotIndex):dramaFuneralCamera(t,board.scene),actors:cast,
    openingTitle:!continuing&&t<4.1?'พิธีไว้อาลัย · มาลา':null,
    props:[{name:'รูปหน้าศาลาของมาลา',point:DRAMA_FUNERAL_MARKS.photo},{name:'โต๊ะบูชา',point:DRAMA_FUNERAL_MARKS.urn}]};
}

const DRAMA_SERM_FORM={face:3,garment:'plain',build:1.06,age:'elder',trade:'guest',palette:dramaPalette('#897c5e','#594e3a','#9e9378','#b7896a','#55565a')};
function dramaTempleRoadFrame(t,board){
  const {scene,subtitle}=board,u=scene.start;
  const words=scene.moments.flatMap(beat=>beat.subtitle?[beat.subtitle]:[]);
  const [warning,answer]=words.map(c=>c.start);
  const lada=dramaPathSample([[u,-.61,-3.77,.004],[u+1.40,-1.69,-5.24,.004,'stop'],
    [u+2.06,-1.69,-5.24,.004],[u+2.65,-1.25,-5.06,.004],
    [u+4.5,1.56,-5.43,.004,'stop'],[scene.end,1.56,-5.43,.004]],t,-Math.PI/2);
  const teera=dramaPathSample([[u,-2.72,-6.02,.004],[u+.8,-2.72,-6.02,.004],
    [u+1.97,-2.68,-5.81,.004,'stop'],[scene.end,-2.68,-5.81,.004]],t,0);
  const serm=dramaPathSample([[u,2.39,-6.79,.004],[u+1.3,2.39,-6.79,.004],
    [u+3.92,2.30,-6.21,.004,'stop'],[scene.end,2.30,-6.21,.004]],t,2.4);
  const look=filmVector(dramaHeadMark(teera,1.69),dramaHeadMark(serm,1.61),filmPhase(t,u+1.77,u+3.04));
  const actor=(i,pos,target,form)=>{
    const cast=DRAMA_FUNERAL_CAST[i],speaking=subtitle?.speaker===cast.name;
    const heading=dramaFacing(pos,Math.atan2(target[1]-pos.y,target[0]-pos.x),t);
    let performance=null;
    if(speaking){
      const age=t-subtitle.start,span=subtitle.end-subtitle.start;
      const weight=filmPhase(age,0,.23)*(1-filmPhase(age,span-.26,span));
      const mouth=.43*weight*Math.sin(Math.PI*age*2.55)**2;
      performance={tone:i===3?'firm':'concern',weight,mouth,round:mouth*.19,accent:weight*.20};
    }
    return {...cast,...pos,heading,lookAt:target,performance,speaking,visible:true,featured:true,
      scale:i===1?1.04:i===3?1.01:.98,villager:form,facialGeometry:DRAMA_FACIAL_GEOMETRY[cast.id],
      costume:i===0?'hospital-gown':i===1?'formal-suit':'work-shirt',action:pos.moving?'walk':speaking?'talk':'idle',
      actionTime:speaking?t-subtitle.start:pos.moving?t-pos.segmentStart:t,
      reaction:i===0&&!speaking?{tone:'concern',weight:.44}:null};
  };
  const actors=[actor(0,lada,look,DRAMA_FORMAL[0]),actor(1,teera,dramaHeadMark(lada),DRAMA_FORMAL[1]),
    actor(3,serm,dramaHeadMark(lada),DRAMA_SERM_FORM)];
  const shots=[
    {end:u+2.40,eye:[-.14,-1.55,2.91],to:[-.12,-1.86,2.76],target:[-.40,-6.81,1.10],next:[-.42,-6.77,1.13],fov:57,label:'ลดามองรถของธีรก่อนตัดสินใจ'},
    {end:warning-.20,eye:[.09,-9.94,1.80],to:[.20,-9.41,1.74],target:[.60,-5.73,1.27],next:[1.34,-5.74,1.31],fov:53,label:'ลดาเปลี่ยนใจเดินไปหาลุงเสริม'},
    {end:answer-.13,eye:[2.87,-3.60,1.69],to:[2.80,-3.80,1.67],target:[2.29,-6.19,1.44],next:[2.31,-6.18,1.45],fov:39,label:'ลุงเสริมเตือนลดา'},
    {end:scene.end,eye:[3.93,-5.25,1.64],to:[3.75,-5.25,1.63],target:[1.57,-5.46,1.44],next:[1.56,-5.44,1.47],fov:39,label:'ลดายอมรับว่าธีรจำเธอได้'}
  ];
  const k=Math.max(0,shots.findIndex((shot,i)=>t<shot.end||i===shots.length-1)),s=shots[k];
  const p=filmPhase(t,k?shots[k-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,p),target:filmVector(s.target,s.next,p),fov:s.fov,
    label:s.label,foregroundCast:k<2?['lada','teera','serm']:k===2?['serm','lada']:['lada','serm']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-temple-road',mood:'solemn',camera,actors,
    props:[{name:'รถของธีรวัฒน์',point:[-3.92,-7.76,.8]},{name:'รถเก่าของลุงเสริม',point:[3.58,-8.16,.9]}]};
}

function dramaOfficeFrame(t,board){
  const {scene,subtitle}=board,u=scene.start;
  const [first,reply]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const fileEnd=[-.13,1.03,.901],clothEnd=[.61,1.76,.904];
  const p=dramaPathSample([[u,-1.67,-.46,.0],[u+1.64,-.23,.48,.0,'stop'],[scene.end,-.23,.48,.0]],t,Math.PI/2);
  const q={x:.59,y:2.31,z:0,speed:0,moving:false,heading:-Math.PI/2,segmentStart:u};
  const put=filmPhase(t,u+1.65,u+3.51),remove=filmPhase(t,u+2.1,u+4.30);
  const file=filmVector([p.x+.26,p.y+.38,.997],fileEnd,put);
  const ribbon=filmVector([q.x+.14,q.y-.174,1.206],clothEnd,remove);
  const actors=[{i:1,pos:p,op:q,form:DRAMA_FORMAL[1],contact:{
    point:[file[0]-.126,file[1]+.03,file[2]+.058],weight:1-filmPhase(t,u+3.51,u+4.04)}},
    {i:2,pos:q,op:p,form:DRAMA_FORMAL[2],contact:{point:[ribbon[0]+.03,ribbon[1]-.008,ribbon[2]+.042],
      weight:filmPhase(t,u+.76,u+1.83)*(1-filmPhase(t,u+4.30,u+4.98))}}].map(({i,pos,op,form,contact})=>{
    const cast=DRAMA_FUNERAL_CAST[i],speaking=subtitle?.speaker===cast.name,scale=i===1?1.04:.98;
    const listen=dramaHeadMark(op,i===1?1.53:1.71),lookAt=t<first.start-.36?filmVector(i===1?file:ribbon,listen,filmPhase(t,u+4.25,first.start-.34)):listen;
    const angle=Math.atan2(op.y-pos.y,op.x-pos.x);
    const performance=speaking?{...dramaTemplePerformance(t,subtitle,cast,1),tone:'firm'}:null;
    return {...cast,...pos,lookAt,heading:dramaFacing(pos,angle,t),scale,performance,speaking,visible:true,featured:true,
      villager:form,facialGeometry:DRAMA_FACIAL_GEOMETRY[cast.id],costume:i===1?'formal-suit':'mourning-dress',
      action:pos.moving?'walk':speaking?'talk':'idle',actionTime:speaking?t-subtitle.start:pos.moving?t-pos.segmentStart:t,
      contacts:i===1?[contact,null]:[null,contact]};
  });
  const shots=[
    {end:u+2.38,eye:[-2.84,-.68,1.96],to:[-2.51,-.51,1.90],target:[-.15,1.36,1.21],next:[.11,1.44,1.25],fov:50,label:'ธีรนำแฟ้มเข้าห้องทำงาน'},
    {end:Math.min(u+5,first.start-.28),eye:[2.73,1.44,2.04],to:[2.55,1.49,1.98],target:[.23,1.39,1.08],next:[.21,1.41,1.04],fov:43,label:'แฟ้มและริบบิ้นวางลงบนโต๊ะ'},
    {end:reply.start-.13,eye:[-1.36,2.43,1.67],to:[-1.24,2.34,1.65],target:[-.25,.51,1.49],next:[-.22,.50,1.52],fov:38,label:'ธีรแจ้งกำหนดวันโอนหุ้น'},
    {end:scene.end,eye:[1.60,.20,1.66],to:[1.51,.31,1.66],target:[.59,2.27,1.46],next:[.59,2.28,1.49],fov:38,label:'มาลาตอบโดยไม่หลบตา'}
  ];
  const n=Math.max(0,shots.findIndex((s,i)=>t<s.end||i===shots.length-1)),s=shots[n],a=filmPhase(t,n?shots[n-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,a),target:filmVector(s.target,s.next,a),fov:s.fov,label:s.label,foregroundCast:['teera','mala']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-office',mood:'solemn',camera,actors,
    props:[{id:'inheritance-folder',name:'แฟ้มนัดโอนหุ้น',point:file,angle:-.25*(1-put)},
      {id:'mourning-ribbon',name:'ริบบิ้นไว้ทุกข์',point:ribbon,flat:remove>.84}]};
}

const DRAMA_RIVER_LADA={...DRAMA_FORMAL[0],garment:'plain',palette:dramaPalette('#79878b','#444d5d','#a2a5a3')};
function dramaRiverBankFrame(t,board){
  const {scene,subtitle}=board,[offer,answer]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  // Cut directly from empty water to the two characters already on shore.
  // The only activity we stage is recovery, recognition and conversation.
  const p={x:-.42,y:1.65,z:.004,heading:.05},q={x:.62,y:1.58,z:.006,heading:3.02};
  const breath=filmPhase(t,1.72,2.12)*(1-filmPhase(t,2.66,3.30));
  const build=(i,pos,op,vest,action)=>{
    const actor=DRAMA_FUNERAL_CAST[i],speaking=subtitle?.speaker===actor.name;
    const weight=speaking?filmPhase(t,subtitle.start,subtitle.start+.22)*(1-filmPhase(t,subtitle.end-.25,subtitle.end)):0;
    const mouth=weight*.52*Math.sin(Math.PI*(t-(subtitle?.start||0))*2.45)**2;
    const face=i===0?filmVector([-.08,1.31,.61],dramaHeadMark(op,1.18),filmPhase(t,2.49,offer.start+.22)):
      dramaHeadMark(p,1.24);
    return {...actor,...pos,visible:t>=1.47,featured:true,costume:i===0?'river-clothes':'work-shirt',scale:i===0?.98:1.01,villager:vest,
      facialGeometry:DRAMA_FACIAL_GEOMETRY[actor.id],lookAt:face,action,actionTime:t,
      speaking,performance:speaking?{tone:i===0?'concern':'firm',weight,mouth,round:mouth*.18,accent:.22*weight}:null,
      reaction:i===0&&!speaking?{tone:'concern',weight:.44+.43*breath}:null,
      contacts:i===0?[{point:[-.09,1.43,.72],weight:.67*breath},null]:[null,{point:[.21,1.84,.79],weight:.48}]};
  };
  const actors=[build(0,p,q,DRAMA_RIVER_LADA,'sit'),build(3,q,p,DRAMA_SERM_FORM,'kneel')];
  const shots=[
    {end:1.47,eye:[-3.94,3.05,3.18],to:[-3.78,2.89,3.12],target:[.2,-50.75,6.0],next:[2.0,-48.94,5.95],fov:40,label:'ริมแม่น้ำในความมืด'},
    {end:offer.start-.16,eye:[-.95,3.72,1.51],to:[-.91,3.43,1.48],target:[.04,1.61,1.02],next:[.04,1.62,1.10],fov:44,label:'ลดาอยู่บนฝั่งแล้ว ลุงเสริมอยู่ข้าง ๆ'},
    {end:answer.start-.14,eye:[-.64,.53,1.33],to:[-.48,.56,1.32],target:[.61,1.57,1.14],next:[.62,1.57,1.16],fov:40,label:'ลุงเสริมบอกให้ลดาพักก่อน'},
    {end:scene.end,eye:[.86,2.62,1.42],to:[.76,2.51,1.37],target:[-.40,1.66,1.31],next:[-.41,1.65,1.30],fov:39,label:'ลดาหยุดกลางประโยคก่อนเอ่ยถึงธีร'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],a=filmPhase(t,i?shots[i-1].end:0,s.end);
  const camera={eye:filmVector(s.eye,s.to,a),target:filmVector(s.target,s.next,a),fov:s.fov,label:s.label,foregroundCast:['lada','serm']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-river-bank',mood:'solemn',camera,actors,props:[],
    openingTitle:t<1.44?'กรุงเทพฯ · ริมเจ้าพระยา':null};
}

const DRAMA_NURSE={id:'somjai',name:'สมใจ',role:'civilian',description:'พยาบาลเวรห้องฉุกเฉิน'};
const DRAMA_NURSE_FORM={face:2,garment:'plain',hat:'bun',build:.98,age:'adult',
  trade:'guest',palette:dramaPalette('#a899b4','#635672','#ded6dd','#be997e','#3f3539')};
const DRAMA_NURSE_FACE={width:.182,height:1.018,jaw:.98,chin:1.08,chinForward:.004,
  cheek:1.115,zygoma:.008,nose:.046,noseWidth:1.12,bridge:.82,tipRise:.009,
  eyeSpacing:1.113,eyeHeight:.94,eyeWidth:.98,browArch:.010,mouthWidth:1.07};
function dramaEmergencyFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[first,reply]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const a={x:.81,y:1.58,z:.076,heading:0,moving:false,segmentStart:u};
  const b=dramaPathSample([[u,-1.64,3.31,.003],[u+.40,-1.64,3.31,.003],
    [u+3.58,1.81,3.31,.003],[u+4.18,2.02,2.64,.003],[u+5.32,1.89,1.62,.003,'stop'],
    [scene.end,1.89,1.62,.003]],t,0);
  const open=t<u+3.58?Math.min(1,Math.max(0,(b.x+1.64)/3.45)):1;
  const handle=[-2.26+.44+open*3.86,3.719,1.45];
  const touch=[1.35,1.70,1.0],hold=filmPhase(t,u+5.26,u+5.83)*(1-filmPhase(t,first.end+.20,first.end+.72));
  const renderActor=(cast,pos,other,form,nurse)=>{
    const speaking=subtitle?.speaker===cast.name;
    const vr=nurse?dramaHeadMark(a,1.28):dramaHeadMark(b,1.62);
    const toBed=filmPhase(t,u+3.68,u+5.60);
    const head=nurse?filmVector(handle,vr,toBed):filmVector([1.21,1.65,.87],vr,filmPhase(t,u+1.64,u+4.98));
    const angle=Math.atan2(other.y-pos.y,other.x-pos.x);
    const emphasis=nurse?'warm':'concern';
    const w=speaking?filmPhase(t,subtitle.start,subtitle.start+.18)*(1-filmPhase(t,subtitle.end-.25,subtitle.end)):0;
    const mouth=w*.48*Math.sin(Math.PI*(t-(subtitle?.start||0))*(nurse?2.55:2.33))**2;
    const pulling=filmPhase(t,u+.14,u+.36)*(1-filmPhase(t,u+3.51,u+3.91));
    const contact=nurse&&t<u+4.05?{point:handle,weight:pulling}:{
      point:[touch[0]+(nurse?.027:-.029),touch[1],touch[2]-(nurse?0:.028)],weight:hold};
    return {...cast,...pos,heading:dramaFacing(pos,angle,t),
      scale:nurse?1.00:.98,lookAt:head,visible:true,featured:true,villager:form,costume:nurse?'hospital-uniform':'hospital-gown',
      facialGeometry:nurse?DRAMA_NURSE_FACE:DRAMA_FACIAL_GEOMETRY[cast.id],speaking,
      performance:speaking?{tone:emphasis,weight:w,mouth,round:mouth*.21,accent:w*.17}:null,
      contacts:nurse&&t>=u+4.05?[contact,null]:[null,contact],
      action:nurse?(pos.moving?'walk':speaking?'talk':'idle'):'sit',actionTime:nurse&&pos.moving?t-pos.segmentStart:t};
  };
  const actors=[renderActor(DRAMA_FUNERAL_CAST[0],a,b,DRAMA_FORMAL[0],false),renderActor(DRAMA_NURSE,b,a,DRAMA_NURSE_FORM,true)];
  const shots=[
    {end:u+3.75,eye:[2.83,-1.51,2.00],to:[2.71,-1.21,1.88],target:[.21,2.75,1.24],next:[.51,2.61,1.35],fov:46,label:'สมใจเลื่อนม่านกั้นเตียง'},
    {end:first.start-.13,eye:[1.43,-.22,1.54],to:[1.39,-.01,1.48],target:[1.34,1.66,1.04],next:[1.32,1.65,1.09],fov:46,label:'ลดาขอให้สมใจอยู่ใกล้ ๆ'},
    {end:reply.start-.14,eye:[.72,.02,1.77],to:[.80,.14,1.70],target:[1.86,1.63,1.49],next:[1.88,1.62,1.49],fov:43,label:'สมใจบอกว่าจะรอจนลดาพร้อม'},
    {end:scene.end,eye:[2.68,2.83,1.48],to:[2.52,2.73,1.41],target:[.81,1.58,1.22],next:[.81,1.59,1.24],fov:43,label:'ลดากังวลว่าจะไม่มีใครเชื่อ'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],p=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,p),target:filmVector(s.target,s.next,p),fov:s.fov,label:s.label,foregroundCast:['lada','somjai']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-emergency',mood:'solemn',camera,actors,props:[{id:'privacy-curtain',name:'ม่านกั้นเตียง',point:handle,open}]};
}

const DRAMA_NAPHA={id:'napha',name:'คุณนภา',role:'civilian',description:'แม่ของลดาและมาลา'};
const DRAMA_NAPHA_FORM={face:3,garment:'shawl',hat:'bun',build:.88,age:'elder',trade:'guest',
  palette:dramaPalette('#aa916f','#6d5556','#e3c79a','#c29074','#666061')};
const DRAMA_NAPHA_FACE={width:.167,height:1.052,jaw:.91,chin:1.04,cheek:1.10,zygoma:.017,nose:.058,noseWidth:.93,
  bridge:1.16,tipRise:-.003,eyeSpacing:1.02,eyeHeight:.86,eyeWidth:.95,browArch:.008,mouthWidth:.95};

function dramaFamilyHouseFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[question,deflect,reverse]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  // She chooses not to close the gap. The pause belongs to her, not to an
  // unexplained walk away from the camera.
  const retreat={x:-.75,y:1.69,z:.004,heading:.34,moving:false,segmentStart:u};
  const son=dramaPathSample([[u,.77,.60,.004],[deflect.start-.28,.77,.60,.004],
    [deflect.start+.72,.61,1.00,.004,'stop'],[scene.end,.61,1.00,.004]],t,2.4);
  const twin=dramaPathSample([[u,-3.02,4.26,.004],[u+1.35,-2.32,2.94,.004],[u+3.20,.67,2.27,.004,'stop'],
    [reverse.start+.75,.67,2.27,.004],[reverse.start+2.54,.39,2.02,.004,'stop'],[scene.end,.39,2.02,.004]],t,-Math.PI/2);
  const motherLooksAt=filmVector(dramaHeadMark(twin,1.55),dramaHeadMark(son,1.68),.52*filmPhase(t,deflect.start,deflect.start+.55)*(1-filmPhase(t,reverse.start-.28,reverse.start+.52)));
  const mk=(who,pos,look,form,face,scale)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.18)*(1-filmPhase(age,span-.23,span)):0;
    const beat=Math.sin(Math.PI*age*(who.id==='mala'?2.25:2.73))**2;
    const lookAt=who.id==='napha'&&t>reverse.end-.21?filmVector(look,[twin.x,twin.y,1.09],
      filmPhase(t,reverse.end-.21,scene.end)):look;
    const heading=dramaFacing(pos,Math.atan2(look[1]-pos.y,look[0]-pos.x),t);
    return {...who,...pos,heading,lookAt,scale,villager:form,facialGeometry:face,featured:true,visible:true,speaking,
      action:pos.moving?'walk':speaking?'talk':'idle',actionTime:speaking?age:pos.moving?t-pos.segmentStart:t,
      costume:who.id==='napha'?'home-shawl':who.id==='teera'?'formal-suit':'mourning-dress',
      performance:speaking?{tone:who.id==='napha'?'question':who.id==='teera'?'firm':'concern',weight:w,
        mouth:w*beat*(who.id==='mala'?.41:.60),round:w*beat*.12,accent:w*beat*.17}:null,
      reaction:!speaking&&who.id==='napha'?{tone:'concern',weight:.45+.38*filmPhase(t,deflect.start,reverse.start)}:null};
  };
  const actors=[mk(DRAMA_NAPHA,retreat,motherLooksAt,DRAMA_NAPHA_FORM,DRAMA_NAPHA_FACE,.96),
    mk(DRAMA_FUNERAL_CAST[1],son,dramaHeadMark(retreat,1.50),DRAMA_FORMAL[1],DRAMA_FACIAL_GEOMETRY.teera,1.04),
    mk(DRAMA_FUNERAL_CAST[2],twin,dramaHeadMark(retreat,1.52),DRAMA_FORMAL[2],DRAMA_FACIAL_GEOMETRY.mala,.98)];
  const shots=[
    {end:question.start-.14,eye:[2.60,-1.92,2.19],to:[2.42,-1.68,1.97],target:[-.42,2.45,1.32],next:[-.36,2.31,1.34],fov:49,label:'มาลามาถึงก่อนคำถามที่ไม่มีใครซ้อมไว้'},
    {end:deflect.start-.13,eye:[1.69,.85,1.72],to:[1.57,1.03,1.71],target:[-.73,1.68,1.46],next:[-.75,1.69,1.47],fov:40,label:'คุณนภาถามมาลาโดยตรง'},
    {end:reverse.start-.15,eye:[-1.04,.72,1.67],to:[-.98,.77,1.66],target:[.64,.96,1.52],next:[.62,1.0,1.54],fov:39,label:'ธีรตอบแทน แต่ไม่บอกชื่อคนโทร'},
    {end:reverse.end-.15,eye:[-.88,.13,1.69],to:[-.82,.28,1.63],target:[.49,2.20,1.48],next:[.47,2.13,1.48],fov:43,label:'มาลาย้อนถามให้แม่ต้องปลอบเธอ'},
    {end:scene.end,eye:[.44,2.48,1.70],to:[.42,2.45,1.70],target:[-.75,1.69,1.49],next:[-.75,1.69,1.48],fov:37,label:'คุณนภาฟัง แต่ยังไม่เชื่อ'}
  ];
  const n=Math.max(0,shots.findIndex((s,i)=>t<s.end||i===shots.length-1)),s=shots[n],p=filmPhase(t,n?shots[n-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,p),target:filmVector(s.target,s.next,p),fov:s.fov,label:s.label,
    foregroundCast:['napha','teera','mala']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-family-house',mood:'solemn',camera,actors,props:[]};
}

function dramaPickupCabinFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[memory,response]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const p={x:-.41,y:-.329,z:.109,heading:Math.PI/2}, d={x:.436,y:-.326,z:.103,heading:Math.PI/2};
  const mirror=[-1.141,.704,1.06],ahead=[.437,6.2,1.30];
  const toDriver=filmPhase(t,memory.start-.66,memory.start+.25)*(1-filmPhase(t,response.start+.64,response.start+1.30));
  let gaze=filmVector(mirror,dramaHeadMark(d,1.23),toDriver*.87);
  gaze=filmVector(gaze,[-.36,.95,1.23],filmPhase(t,response.start+1.05,response.start+2.03));
  const character=(i,pos,form,lookAt)=>{
    const who=DRAMA_FUNERAL_CAST[i],speaking=subtitle?.speaker===who.name;
    const age=t-(subtitle?.start||0),duration=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.24)*(1-filmPhase(age,duration-.19,duration)):0;
    const lip=w*.48*Math.sin(Math.PI*age*(i===0?2.35:2.6))**2;
    return {...who,...pos,action:'sit',actionTime:t,lookAt,scale:i===0?.98:1.01,villager:form,
      visible:true,featured:true,speaking,facialGeometry:DRAMA_FACIAL_GEOMETRY[who.id],
      costume:i===0?'hospital-gown':'work-shirt',
      contacts:i===3?[{point:[.594,.576,1.112],weight:1},{point:[.270,.574,1.108],weight:1}]:
        [{point:[-.30,.05,.59],weight:.88},{point:[-.51,.07,.58],weight:.86}],
      performance:speaking?{tone:i===0?'concern':'firm',weight:w,mouth:lip,round:lip*.24,accent:w*.16}:null};
  };
  const actors=[character(0,p,DRAMA_FORMAL[0],gaze),character(3,d,DRAMA_SERM_FORM,ahead)];
  const shots=[
    {end:u+1.87,eye:[.036,1.48,1.30],to:[.011,1.36,1.29],target:[-.025,-.33,1.15],next:[-.045,-.33,1.16],fov:47,label:'กลับมาปัจจุบัน · ในรถลุงเสริม'},
    {end:u+3.86,eye:[-.47,.47,1.31],to:[-.54,.44,1.28],target:[-1.145,.715,1.072],next:[-1.128,.712,1.075],fov:38,cast:[],label:'ไฟบนถนนไหลผ่านกระจกข้าง'},
    {end:response.start-.13,eye:[.53,.95,1.42],to:[.46,.89,1.43],target:[-.411,-.32,1.33],next:[-.410,-.32,1.35],fov:42,label:'ลดาบอกเฉพาะคำที่เธอจำได้'},
    {end:scene.end,eye:[-.46,.94,1.42],to:[-.42,.87,1.43],target:[.431,-.31,1.34],next:[.435,-.32,1.35],fov:43,label:'ลุงเสริมไม่เดาแทนลดา'}
  ];
  const n=Math.max(0,shots.findIndex((s,i)=>t<s.end||i===shots.length-1)),s=shots[n],p0=filmPhase(t,n?shots[n-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,p0),target:filmVector(s.target,s.next,p0),fov:s.fov,label:s.label,foregroundCast:s.cast||['lada','serm']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-pickup-cabin',mood:'solemn',camera,actors,props:[{name:'กระจกมองข้าง',point:mirror}],
    openingTitle:t<u+1.53?'ปัจจุบัน · รถลุงเสริม':null};
}

const DRAMA_REGISTRAR={id:'registrar',name:'ผู้จัดการมรดก',role:'civilian',description:'ยืนยันเงื่อนไขของพ่อโดยไม่พูดแทนคนในครอบครัว'};
const DRAMA_REGISTRAR_FORM={face:1,garment:'vest',build:.99,age:'adult',trade:'guest',
  palette:dramaPalette('#596a71','#3b4d55','#c3bdab','#b78c76','#43383d')};
const DRAMA_REGISTRAR_FACE={width:.183,height:1.05,jaw:.99,chin:1.11,chinForward:.016,
  cheek:.979,zygoma:.013,nose:.053,noseWidth:1.14,bridge:1.08,tipRise:.006,eyeSpacing:1.048,
  eyeHeight:.99,eyeWidth:.91,browArch:.009,mouthWidth:1.024};
function dramaBriefingFrame(t,board){
  const {scene,subtitle}=board,[explain,deflect]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const mark=DRAMA_BRIEFING_MARKS;
  const pos=(p,heading)=>({x:p[0],y:p[1],z:p[2],heading,moving:false,segmentStart:0});
  const mgr=pos(mark.manager,-Math.PI/2),mother=pos(mark.napha,.18),mala=pos(mark.mala,2.89);
  const shouldAnswer=filmPhase(t,deflect.start-.62,deflect.start+.55);
  const sidelong=filmPhase(t,deflect.start+.44,deflect.start+1.38)*(1-filmPhase(t,deflect.end-.19,deflect.end+.34));
  const wom=dramaHeadMark(mala,1.20),law=dramaHeadMark(mgr,1.29),parent=dramaHeadMark(mother,1.22);
  const file=mark.document;
  const answerer=filmVector(file,wom,filmPhase(t,explain.start+1.38,explain.start+2.61));
  const lift=2.64*filmPhase(t,2.25,4.49),handle=[file[0]-.222+.395*Math.cos(lift),file[1]+.083,.947+.395*Math.sin(lift)];
  const press=filmPhase(t,1.47,2.07)*(1-filmPhase(t,4.16,4.61));
  const listen=filmVector(law,wom,shouldAnswer*.94),answerLook=filmVector(law,parent,sidelong*.96);
  const render=(who,a,lookAt,villager,facialGeometry,scale,contacts)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.15)*(1-filmPhase(age,span-.24,span)):0;
    const mouth=w*(who.id==='mala'?.45:.58)*Math.sin(Math.PI*age*(who.id==='mala'?2.31:2.56))**2;
    return {...who,...a,visible:true,featured:true,speaking,villager,facialGeometry,scale,
      lookAt,contacts,action:'sit',actionTime:t,costume:who.id==='registrar'?'formal-suit':who.id==='napha'?'home-shawl':'business-dress',
      performance:speaking?{tone:who.id==='mala'?'question':'firm',weight:w,mouth,round:mouth*.15,accent:w*.14}:null,
      reaction:!speaking&&who.id==='napha'?{tone:'concern',weight:.24+.57*shouldAnswer}:null};
  };
  const actors=[
    render(DRAMA_REGISTRAR,mgr,answerer,DRAMA_REGISTRAR_FORM,DRAMA_REGISTRAR_FACE,1,
      [null,{point:handle,weight:press}]),
    render(DRAMA_NAPHA,mother,listen,DRAMA_NAPHA_FORM,DRAMA_NAPHA_FACE,.96,null),
    render(DRAMA_FUNERAL_CAST[2],mala,answerLook,{...DRAMA_FORMAL[2],palette:dramaPalette('#657181','#3c4657','#a6b1b6')},
      DRAMA_FACIAL_GEOMETRY.mala,.98,null)
  ];
  const shots=[
    {end:2.34,eye:[-2.61,-1.54,2.16],to:[-2.36,-1.35,2.05],target:[-.04,2.27,1.08],next:[.09,2.17,1.11],fov:48,label:'เปิดแฟ้มต่อหน้าคุณนภาและหญิงที่อ้างชื่อ'},
    {end:explain.start-.21,eye:[-1.18,1.07,1.87],to:[-1.12,1.24,1.84],target:[.03,2.61,1.05],next:[-.02,2.59,1.06],fov:38,label:'เปิดแฟ้มเงื่อนไข'},
    {end:deflect.start-.14,eye:[1.25,1.22,1.93],to:[1.16,1.34,1.90],target:[.01,3.30,1.29],next:[.0,3.28,1.34],fov:40,label:'ผู้จัดการยืนยันว่าต้องตรวจด้วยตัวเธอเอง'},
    {end:deflect.end-.07,eye:[-.29,1.39,1.66],to:[-.18,1.27,1.65],target:[1.85,.94,1.24],next:[1.86,.94,1.28],fov:40,label:'มาลาโยนคำถามกลับไปให้คนอื่นรับรอง'},
    {end:scene.end,eye:[.20,1.21,1.68],to:[.11,1.19,1.66],target:[-1.87,.95,1.23],next:[-1.86,.94,1.27],fov:39,label:'คุณนภาไม่ตอบแทน'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:0,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,
      foregroundCast:['registrar','napha','mala']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-inheritance-office',mood:'solemn',camera,actors,props:[{id:'inheritance-terms',name:'แฟ้มเงื่อนไขของพ่อ',point:file,angle:lift}]};
}

function dramaOfficeHallFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[promise,warning]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const a=dramaPathSample([[u,-1.62,-.82,.004],[u+.55,-1.62,-.82,.004],[u+4.0,-.56,1.13,.004,'stop'],
    [scene.end,-.56,1.13,.004]],t,0);
  const b=dramaPathSample([[u,1.51,-1.34,.004],[u+1.48,1.34,-.51,.004],[u+4.00,.54,1.11,.004,'stop'],
    [warning.start+1.05,.54,1.11,.004],[warning.start+2.91,1.02,1.19,.004,'stop'],[scene.end,1.02,1.19,.004]],t,Math.PI);
  const touch=filmPhase(t,u+4.22,u+5.17)*(1-filmPhase(t,warning.start-.70,warning.start+.26));
  const hands=[-.012,1.355,1.04-.045*filmPhase(t,promise.start,promise.end)];
  const cautious=filmPhase(t,warning.start+.12,warning.start+.76)*(1-filmPhase(t,warning.start+2.29,warning.start+3.16));
  const c=[-1.05,-3.6,1.46],pool=dramaPalette('#657181','#3c4657','#a6b1b6');
  const actor=(i,p,other,form,scale)=>{
    const who=DRAMA_FUNERAL_CAST[i],speaking=subtitle?.speaker===who.name;
    const age=t-(subtitle?.start||0),len=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.15)*(1-filmPhase(age,len-.23,len)):0;
    const beat=Math.sin(Math.PI*age*(i===2?2.41:2.82))**2;
    const look=dramaHeadMark(other,i===2?1.68:1.57);
    const lookAt=i===1?filmVector(look,c,cautious*.78):filmVector([hands[0],hands[1],1.08],look,filmPhase(t,u+4.6,promise.start+.1));
    const angle=Math.atan2(other.y-p.y,other.x-p.x);
    const heading=dramaFacing(p,angle,t);
    const grip={point:[hands[0]+(i===2?-.025:.026),hands[1],hands[2]-(i===2?.022:0)],weight:touch};
    return {...who,...p,heading,lookAt,scale,villager:form,facialGeometry:DRAMA_FACIAL_GEOMETRY[who.id],
      featured:true,visible:true,speaking,costume:i===2?'business-dress':'formal-suit',contacts:i===2?[null,grip]:[grip,null],
      action:p.moving?'walk':speaking?'talk':'idle',actionTime:speaking?age:p.moving?t-p.segmentStart:t,
      performance:speaking?{tone:i===2?'warm':'firm',weight:w,mouth:w*beat*.48,round:w*beat*.13,accent:w*.24}:null,
      reaction:!speaking&&i===2&&t>=warning.start?{tone:'concern',weight:.47*cautious}:null};
  };
  const actors=[actor(2,a,b,{...DRAMA_FORMAL[2],palette:pool},.98),actor(1,b,a,DRAMA_FORMAL[1],1.04)];
  const shots=[
    {end:u+4.15,eye:[-2.21,2.82,2.08],to:[-1.95,2.79,1.98],target:[.08,-.02,1.31],next:[.02,.66,1.26],fov:46,label:'ประตูห้องประชุมปิด คนทั้งสองจึงเข้าหากัน'},
    {end:promise.start-.19,eye:[.05,-.91,1.49],to:[.01,-.69,1.47],target:[.03,1.28,1.09],next:[.0,1.31,1.08],fov:36,label:'มือที่ไม่กล้าจับกันต่อหน้าคนอื่น'},
    {end:warning.start-.13,eye:[.73,2.69,1.74],to:[.65,2.57,1.68],target:[-.54,1.15,1.48],next:[-.55,1.15,1.50],fov:40,label:'มาลาเริ่มพูดถึงชีวิตหลังได้หุ้น'},
    {end:scene.end,eye:[-.77,2.49,1.78],to:[-.56,2.60,1.70],target:[.58,1.12,1.54],next:[.92,1.17,1.56],fov:42,label:'ธีรปล่อยมือและมองประตู'}
  ];
  const n=Math.max(0,shots.findIndex((s,i)=>t<s.end||i===shots.length-1)),s=shots[n],q=filmPhase(t,n?shots[n-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['teera','mala']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-office-hall',mood:'solemn',camera,actors,props:[]};
}

const DRAMA_PLOEN={id:'ploen',name:'เพลิน',role:'civilian',description:'คนที่ช่วยลดาคลี่เรื่องหุ้นของพ่อ'};
const DRAMA_PLOEN_FACE={width:.162,height:1.016,jaw:.895,chin:.87,chinForward:.01,cheek:1.084,zygoma:.015,
  nose:.050,noseWidth:1.02,bridge:.91,tipRise:.004,eyeSpacing:.975,eyeHeight:1.08,eyeWidth:1.01,browArch:.012,mouthWidth:1.03};
const DRAMA_PLOEN_FORM={face:2,garment:'plain',hat:'bun',build:.91,age:'adult',trade:'guest',
  palette:dramaPalette('#9b875b','#665b4d','#d1be96','#cb9776','#343037')};
const DRAMA_LADA_DAY={...DRAMA_FORMAL[0],garment:'plain',
  palette:dramaPalette('#8a9ea9','#536c80','#b5bac0')};
function dramaCafeFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[explain,answer]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const mark=DRAMA_CAFE_MARKS,pos=(p,heading)=>({x:p[0],y:p[1],z:p[2],heading,moving:false,segmentStart:u});
  const lada=pos(mark.lada,.08),ploen=pos(mark.ploen,Math.PI-.035);
  const slide=filmPhase(t,u+1.78,u+4.58),point=[.238-.285*slide,1.142,.804];
  const markHand=[point[0]+.152,point[1]+.071,.862],readHand=[point[0]-.169,point[1]+.054,.857];
  const palm=filmPhase(t,u+.89,u+1.47)*(1-filmPhase(t,u+4.52,u+5.39));
  const receive=filmPhase(t,u+3.92,u+4.71)*(1-filmPhase(t,answer.start-.36,answer.start+.52));
  const gazeP=filmVector(point,dramaHeadMark(lada,1.26),filmPhase(t,u+4.82,explain.start+.83));
  const gazeL=filmVector(point,dramaHeadMark(ploen,1.32),filmPhase(t,explain.start+2.22,answer.start-.52));
  const actor=(who,p,lookAt,form,facialGeometry,scale,side,contact)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.17)*(1-filmPhase(age,span-.24,span)):0;
    const mouth=w*.47*Math.sin(Math.PI*age*2.45)**2;
    return {...who,...p,featured:true,visible:true,speaking,villager:form,facialGeometry,scale,lookAt,action:'sit',actionTime:t,
      costume:who.id==='lada'?'day-clothes':'day-business',contacts:side===0?[contact,null]:[null,contact],
      performance:speaking?{tone:who.id==='ploen'?'firm':'concern',weight:w,mouth,round:mouth*.18,accent:w*.12}:null};
  };
  const actors=[actor(DRAMA_FUNERAL_CAST[0],lada,gazeL,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,.98,1,{point:readHand,weight:receive}),
    actor(DRAMA_PLOEN,ploen,gazeP,DRAMA_PLOEN_FORM,DRAMA_PLOEN_FACE,.98,0,{point:markHand,weight:palm})];
  for(const [i,x,y,axis] of [[0,-2.94,3.74,.18],[1,2.48,-1.72,2.98]]){
    actors.push({id:'cafe-guest-'+i,name:'ลูกค้าร้านกาแฟ',role:'civilian',x,y,z:.054,heading:axis,scale:.95,
      lookAt:[x+Math.cos(axis),y+Math.sin(axis),1.06],action:'sit',actionTime:t,detail:0,visible:true,
      villager:{...DRAMA_PLOEN_FORM,face:i,hat:i?'bun':'plain',palette:dramaPalette(i?'#878b7d':'#7f8d91','#646859','#afa88e','#b78972')}});
  }
  const shots=[
    {end:u+1.99,eye:[-1.80,-1.43,1.99],to:[-1.70,-1.25,1.94],target:[-.01,1.28,1.18],next:[-.03,1.30,1.21],fov:47,label:'ร้านกาแฟริมถนน'},
    {end:explain.start-.19,eye:[-.12,.17,1.73],to:[-.11,.25,1.69],target:[.12,1.13,.88],next:[-.01,1.15,.89],fov:38,label:'เพลินเลื่อนรายงานให้ลดา'},
    {end:answer.start-.16,eye:[-.81,.22,1.61],to:[-.69,.26,1.57],target:[.82,1.13,1.26],next:[.81,1.12,1.29],fov:41,label:'เพลินอธิบายว่าหุ้นเปลี่ยนคนคุมบริษัทได้'},
    {end:scene.end,eye:[.81,.24,1.58],to:[.72,.25,1.56],target:[-.82,1.11,1.27],next:[-.83,1.11,1.29],fov:40,label:'ลดามองเห็นผลที่ตามมาจากชื่อที่ถูกเอาไป'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['lada','ploen']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-bangkok-cafe',mood:'solemn',camera,actors,props:[{id:'annual-report',name:'รายงานประจำปี',point}]};
}

function dramaLodgingFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[vow,answer]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const ep5=board.shotIndex===3&&vow.speaker===DRAMA_PLOEN.name;
  const mark=DRAMA_LODGING_MARKS,pos=(p,heading)=>({x:p[0],y:p[1],z:p[2],heading,moving:false,segmentStart:u});
  const lada=pos(mark.lada,.08),ploen=pos(mark.ploen,Math.PI-.035);
  const lift=filmPhase(t,u+2.02,u+4.22),put=filmPhase(t,vow.start+.19,vow.start+1.42);
  const grip=filmPhase(t,u+1.22,u+1.90)*(1-filmPhase(t,vow.start+1.49,vow.start+1.92));
  const display=lift*(1-put), raised=filmVector(mark.photo,[-.475,1.15,1.073],display);
  const tuck=ep5?filmPhase(t,vow.start+.41,vow.start+1.65):0;
  const point=filmVector(raised,[.178,1.37,.78],tuck),angle=.77*display*(1-tuck);
  const markHand=[point[0]-.101,point[1]+.051*Math.cos(angle),point[2]+.051*Math.sin(angle)+.034];
  const gazeL=filmVector(point,dramaHeadMark(ploen,1.29),filmPhase(t,ep5?answer.start-.8:vow.start-.52,ep5?answer.start+.27:vow.start+.46));
  const gazeP=filmVector(point,dramaHeadMark(lada,1.25),filmPhase(t,u+5.45,vow.start+.17));
  const actor=(who,p,lookAt,form,facialGeometry,contacts)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.20)*(1-filmPhase(age,span-.23,span)):0;
    const mouth=w*.52*Math.sin(Math.PI*age*(who.id==='lada'?2.43:2.56))**2;
    return {...who,...p,featured:true,visible:true,speaking,villager:form,facialGeometry,scale:.98,lookAt,
      action:'sit',actionTime:t,costume:who.id==='lada'?'day-clothes':'day-business',contacts,
      performance:speaking?{tone:who.id==='lada'?'firm':'warm',weight:w,mouth,round:mouth*.14,accent:w*.17}:null};
  };
  const actors=[actor(DRAMA_FUNERAL_CAST[0],lada,gazeL,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,[null,{point:markHand,weight:grip}]),
    actor(DRAMA_PLOEN,ploen,gazeP,DRAMA_PLOEN_FORM,DRAMA_PLOEN_FACE,null)];
  const shots=[
    {end:u+2.13,eye:[-1.91,-1.52,1.92],to:[-1.74,-1.42,1.84],target:[-.13,1.47,1.17],next:[-.1,1.49,1.19],fov:48,label:'ห้องพักเล็กหลังร้านกาแฟ'},
    {end:vow.start-.19,eye:[-.08,-.19,1.55],to:[.03,-.01,1.53],target:[-.29,1.14,1.01],next:[-.43,1.15,1.06],fov:39,label:ep5?'ลดาเก็บรูปไว้แทนที่จะฉีก':'ลดาหยิบรูปพนักงานเก่าขึ้นมา'},
    {end:answer.start-.17,eye:[.78,.20,1.55],to:[.65,.24,1.52],target:[-.81,1.01,1.26],next:[-.81,1.02,1.28],fov:39,label:'ลดาตัดสินใจเพราะคนที่ได้รับผล ไม่ใช่เพื่อชื่อ'},
    {end:scene.end,eye:[-.89,.19,1.58],to:[-.77,.24,1.56],target:[.90,1.01,1.25],next:[.91,1.02,1.29],fov:40,label:'เพลินชวนตามหาคนที่ยังไม่ได้พูด'}
  ];
  if(ep5){
    shots[2]={...shots[2],eye:[-.89,.19,1.58],to:[-.77,.24,1.56],target:[.90,1.01,1.25],next:[.91,1.02,1.29],
      label:'เพลินถามว่าลดาต้องการคำตอบจากธีรไหม'};
    shots[3]={...shots[3],eye:[.78,.20,1.55],to:[.65,.24,1.52],target:[-.81,1.01,1.26],next:[-.81,1.02,1.28],
      label:'ลดาจะไม่ให้เขาเลือกแทนอีก'};
  }
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['lada','ploen']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-lodging',mood:'solemn',camera,actors,props:[{id:'staff-photo',name:'รูปพนักงานเก่า',point,angle}]};
}

function dramaWorkshopFrame(t,board){
  const {scene,subtitle}=board,[recall,request]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const marks=DRAMA_WORKSHOP_MARKS,l=marks.log;
  const p=dramaPathSample([[0,-1.82,-.32,.004],[.77,-1.82,-.32,.004],[3.61,...marks.ploen,'stop'],[scene.end,...marks.ploen]],t,0);
  const s={x:marks.serm[0],y:marks.serm[1],z:marks.serm[2],heading:Math.PI-.08,moving:false,segmentStart:0};
  const move=filmPhase(t,2.68,5.35),ledger=[l[0]+.13-.21*move,l[1],l[2]];
  const hold=filmPhase(t,1.95,2.49)*(1-filmPhase(t,7.05,7.62)),lookS=filmVector(ledger,dramaHeadMark(p,1.58),filmPhase(t,6.27,recall.start+.28));
  const lookP=filmVector(ledger,dramaHeadMark(s,1.60),filmPhase(t,recall.start+2.17,request.start-.38));
  const mood=[{who:DRAMA_FUNERAL_CAST[3],p:s,face:DRAMA_FACIAL_GEOMETRY.serm,form:DRAMA_SERM_FORM,lookAt:lookS},
    {who:DRAMA_PLOEN,p,face:DRAMA_PLOEN_FACE,form:DRAMA_PLOEN_FORM,lookAt:lookP}];
  const actors=mood.map(({who,p,face,form,lookAt})=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.24)*(1-filmPhase(age,span-.22,span)):0;
    const mouth=w*.45*Math.sin(Math.PI*age*2.48)**2,serm=who.id==='serm';
    return {...who,...p,heading:dramaFacing(p,serm?Math.PI-.08:.093,t),featured:true,visible:true,
      speaking,lookAt,villager:form,facialGeometry:face,scale:serm?1.01:.98,action:p.moving?'walk':speaking?'talk':'idle',
      actionTime:p.moving?t-p.segmentStart:speaking?age:t,costume:serm?'work-shirt':'day-business',
      contacts:serm?[{point:[ledger[0]+.238,ledger[1]+.125,ledger[2]+.055],weight:hold},null]:null,
      performance:speaking?{tone:serm?'firm':'question',weight:w,mouth,round:mouth*.18,accent:w*.17}:null};
  });
  const shots=[
    {end:2.70,eye:[-1.93,-1.61,2.02],to:[-1.77,-1.50,1.95],target:[-.09,1.14,1.28],next:[-.03,1.17,1.25],fov:49,label:'เพลินมาหาลุงเสริมที่ร้านซ่อมเรือ'},
    {end:recall.start-.19,eye:[.16,-.69,1.70],to:[.13,-.51,1.64],target:[.02,1.26,.974],next:[.0,1.24,.97],fov:38,label:'สมุดเวรที่ลุงเสริมจดไว้'},
    {end:request.start-.17,eye:[-.80,.27,1.73],to:[-.74,.32,1.69],target:[.90,1.26,1.47],next:[.89,1.24,1.49],fov:41,label:'ลุงเสริมเล่าเฉพาะที่เห็น'},
    {end:scene.end,eye:[.87,.25,1.73],to:[.82,.27,1.70],target:[-.88,1.19,1.48],next:[-.88,1.18,1.48],fov:40,label:'เพลินถามว่าลุงยืนยันต่อหน้าคนอื่นได้ไหม'}
  ];
  const i=Math.max(0,shots.findIndex((q,k)=>t<q.end||k===shots.length-1)),q=shots[i],f=filmPhase(t,i?shots[i-1].end:0,q.end);
  const camera={eye:filmVector(q.eye,q.to,f),target:filmVector(q.target,q.next,f),fov:q.fov,label:q.label,foregroundCast:['ploen','serm']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-riverside-workshop',mood:'solemn',camera,actors,props:[{id:'workshop-ledger',name:'สมุดเวร',point:ledger}]};
}

function dramaRecordsFrame(t,board){
  const u=board.scene.start,{scene,subtitle}=board,[warning,answer]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const p=dramaPathSample([[u,-1.86,-1.51,.004],[u+1.2,-1.76,-.72,.004],[u+5.11,-.93,1.35,.004,'stop'],
    [scene.end,-.93,1.35,.004]],t,.63);
  const n=dramaPathSample([[u,1.79,4.09,.004],[u+1.31,1.79,4.09,.004],[u+5.19,.80,2.03,.004,'stop'],
    [scene.end,.80,2.03,.004]],t,-1.9);
  const room=[.85,9.64,1.62],lookP=filmVector(room,dramaHeadMark(n,1.60),filmPhase(t,u+3.9,warning.start+.38));
  const lookN=filmVector(room,dramaHeadMark(p,1.54),filmPhase(t,u+3.25,warning.start+.16));
  const build=(who,a,target,lookAt,form,face,nurse)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.19)*(1-filmPhase(age,span-.22,span)):0,mouth=w*.49*Math.sin(Math.PI*age*2.47)**2;
    const angle=Math.atan2(target.y-a.y,target.x-a.x);
    const heading=dramaFacing(a,angle,t);
    return {...who,...a,heading,featured:true,visible:true,speaking,lookAt,villager:form,facialGeometry:face,scale:nurse?1.00:.98,
      action:a.moving?'walk':speaking?'talk':'idle',actionTime:a.moving?t-a.segmentStart:speaking?age:t,
      costume:nurse?'hospital-uniform':'day-clothes',
      performance:speaking?{tone:nurse?'firm':'warm',weight:w,mouth,round:mouth*.16,accent:w*.18}:null};
  };
  const actors=[build(DRAMA_FUNERAL_CAST[0],p,n,lookP,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,false),
    build(DRAMA_NURSE,n,p,lookN,DRAMA_NURSE_FORM,DRAMA_NURSE_FACE,true)];
  const shots=[
    {end:warning.start-.21,eye:[-2.02,-2.66,2.12],to:[-1.9,-1.01,2.01],target:[-.02,2.44,1.17],next:[-.08,2.31,1.30],fov:47,label:'หน้าห้องเวชระเบียน · ไม่เปิดแฟ้มคนไข้'},
    {end:answer.start-.16,eye:[-.85,3.24,1.73],to:[-.78,3.08,1.70],target:[.79,2.02,1.52],next:[.8,2.03,1.55],fov:42,label:'สมใจยืนยันเฉพาะสิ่งที่เห็น'},
    {end:scene.end,eye:[.22,.06,1.72],to:[.21,.19,1.67],target:[-.93,1.35,1.48],next:[-.93,1.35,1.51],fov:40,label:'ลดาขอบคุณโดยไม่ขอให้เธอตัดสินชื่อ'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['lada','somjai']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-records-hall',mood:'solemn',camera,actors,props:[]};
}

function dramaEvidenceFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[limit,ask]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const pos=(p,heading)=>({x:p[0],y:p[1],z:p[2],heading,moving:false,segmentStart:u});
  const lada=pos(DRAMA_BRIEFING_MARKS.mala,2.88),mgr=pos(DRAMA_BRIEFING_MARKS.manager,-Math.PI/2);
  const slide=filmPhase(t,u+2.59,u+4.78),log=[.37+.12*slide,2.62-.31*slide,.895];
  const paper=[-.32,2.53,.895],press=filmPhase(t,u+2.13,u+2.5)*(1-filmPhase(t,u+4.72,u+5.26));
  const lookM=filmVector(log,dramaHeadMark(lada,1.26),filmPhase(t,u+4.7,limit.start+.28));
  const lookL=filmVector(paper,dramaHeadMark(mgr,1.31),filmPhase(t,u+5.91,limit.start+1.10));
  const build=(who,p,lookAt,form,face,isMgr)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.20)*(1-filmPhase(age,span-.22,span)):0;
    const lip=w*.50*Math.sin(Math.PI*age*(isMgr?2.5:2.48))**2;
    return {...who,...p,speaking,lookAt,villager:form,facialGeometry:face,scale:isMgr?1:.98,featured:true,visible:true,
      action:'sit',actionTime:t,costume:isMgr?'formal-suit':'day-clothes',
      contacts:isMgr?[null,{point:[log[0]-.085,log[1]+.101,log[2]+.071],weight:press}]:null,
      performance:speaking?{tone:'firm',weight:w,mouth:lip,round:lip*.15,accent:w*.15}:null};
  };
  const actors=[build(DRAMA_FUNERAL_CAST[0],lada,lookL,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,false),
    build(DRAMA_REGISTRAR,mgr,lookM,DRAMA_REGISTRAR_FORM,DRAMA_REGISTRAR_FACE,true)];
  const shots=[
    {end:u+2.72,eye:[-2.10,.23,1.94],to:[-1.98,.33,1.89],target:[.41,2.11,1.25],next:[.43,2.20,1.27],fov:46,label:'ผู้จัดการอ่านสมุดเวรในห้องเดิม'},
    {end:limit.start-.19,eye:[-.62,1.18,1.73],to:[-.51,1.29,1.71],target:[.05,2.45,1.1],next:[.04,2.39,1.09],fov:40,label:'แยกสมุดเวรออกจากใบนัดส่งมอบหุ้น'},
    {end:ask.start-.18,eye:[1.34,1.17,1.79],to:[1.24,1.29,1.75],target:[.01,3.28,1.37],next:[.01,3.28,1.38],fov:42,label:'หลักฐานคนรอดยังไม่บอกว่าชื่ออะไร'},
    {end:scene.end,eye:[-.16,1.42,1.62],to:[-.08,1.31,1.60],target:[1.87,.94,1.24],next:[1.87,.94,1.32],fov:40,label:'ลดาขอให้เปิดแฟ้มที่มีอยู่ก่อนคืนนั้น'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['lada','registrar']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-inheritance-office',mood:'solemn',camera,actors,props:[{id:'evidence-ledger',name:'สมุดเวร',point:log},
    {id:'appointment-paper',name:'ใบนัด',point:paper}]};
}

function dramaDressingFrame(t,board){
  const {scene,subtitle}=board,[question,answer]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const marks=DRAMA_DRESSING_MARKS;
  const p={x:marks.mala[0],y:marks.mala[1],z:marks.mala[2],heading:Math.PI/2,moving:false,segmentStart:0};
  const d=dramaPathSample([[0,1.89,-2.85,.004],[.67,1.79,-2.38,.004],[4.17,.88,.72,.004,'stop'],
    [scene.end,.88,.72,.004]],t,2.7);
  const paper=marks.paper, hesitation=filmPhase(t,.89,1.57)*(1-filmPhase(t,4.01,4.72));
  const lookP=filmVector(paper,dramaHeadMark(d,1.69),filmPhase(t,4.07,question.start+.80)*.94);
  const lookD=filmVector(paper,dramaHeadMark(p,1.31),filmPhase(t,question.start,answer.start-.1));
  const character=(i,a,lookAt,form,mala)=>{
    const who=DRAMA_FUNERAL_CAST[i],speaking=subtitle?.speaker===who.name;
    const age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.20)*(1-filmPhase(age,span-.20,span)):0;
    const mouth=w*.47*Math.sin(Math.PI*age*(mala?2.35:2.52))**2;
    return {...who,...a,heading:mala?a.heading:dramaFacing(a,2.67,t),speaking,lookAt,villager:form,
      featured:true,visible:true,facialGeometry:DRAMA_FACIAL_GEOMETRY[who.id],scale:mala?.98:1.04,
      costume:mala?'business-dress':'formal-suit',action:mala?'sit':a.moving?'walk':speaking?'talk':'idle',actionTime:t,
      contacts:mala?[{point:[paper[0]-.278,paper[1]-.035,.899+.011*Math.sin(t*5)],weight:hesitation},null]:null,
      performance:speaking?{tone:mala?'concern':'warm',weight:w,mouth,round:mouth*.17,accent:w*.14}:null};
  };
  const actors=[character(2,p,lookP,{...DRAMA_FORMAL[2],palette:dramaPalette('#8b8196','#615a72','#bcb3bd')},true),
    character(1,d,lookD,DRAMA_FORMAL[1],false)];
  const shots=[
    {end:2.58,eye:[.19,.21,1.67],to:[.15,.34,1.63],target:[-.50,1.75,1.00],next:[-.54,1.75,1.02],fov:39,label:'มาลามองกระดาษ แต่ยังชะงัก'},
    {end:question.start-.16,eye:[-2.07,.04,1.96],to:[-1.91,.11,1.90],target:[.13,1.01,1.33],next:[-.04,1.18,1.33],fov:48,label:'ธีรเข้ามาในห้องแต่งตัว'},
    {end:answer.start-.14,eye:[.56,2.129,1.49],to:[.49,2.086,1.47],target:[-.73,1.43,1.27],next:[-.74,1.43,1.30],fov:42,label:'มาลาถามว่าเขายังจำชื่อเธอได้ไหม'},
    {end:scene.end,eye:[-1.17,.84,1.73],to:[-1.03,.86,1.69],target:[.86,.72,1.53],next:[.88,.721,1.56],fov:41,label:'ธีรยืนยันว่าเป็นคนเลือกเอง'}
  ];
  const j=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[j],q=filmPhase(t,j?shots[j-1].end:0,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['mala','teera']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-dressing-room',mood:'solemn',camera,actors,props:[{name:'กระดาษว่าง',point:paper}]};
}

function dramaParkingFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[ask,deflect]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const at=(x,y,heading)=>({x,y,z:.004,heading,moving:false,segmentStart:u});
  const m=at(.14,2.04,.43),d=at(1.02,2.41,-2.71);
  const p=dramaPathSample([[u,-6.13,6.8,.118],[u+1.4,-6.13,6.8,.118],[u+4.4,-5.95,2.94,.118,'stop'],[scene.end,-5.95,2.94,.118]],t,-1.45);
  const contact=filmPhase(t,u+2.08,u+3.18)*(1-filmPhase(t,deflect.start-.4,deflect.start+.34));
  const hand=[.545,2.26,1.07], exit=[-6.55,7.12,1.89];
  const make=(who,mark,form,face,lookAt,isP,contacts)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.18)*(1-filmPhase(age,span-.18,span)):0;
    const mouth=w*.46*Math.sin(Math.PI*age*2.47)**2;
    return {...who,...mark,speaking,lookAt,villager:form,facialGeometry:face,scale:isP?.98:1,featured:true,visible:true,
      action:mark.moving?'walk':speaking?'talk':'idle',actionTime:mark.moving?t-mark.segmentStart:t,
      contacts,performance:speaking?{tone:who.id==='mala'?'firm':'warm',weight:w,mouth,round:mouth*.18,accent:w*.16}:null};
  };
  const mWho=DRAMA_FUNERAL_CAST[2],dWho=DRAMA_FUNERAL_CAST[1];
  const actors=[
    make(mWho,m,DRAMA_FORMAL[2],DRAMA_FACIAL_GEOMETRY.mala,dramaHeadMark(d,1.66),false,[null,{point:hand,weight:contact}]),
    make(dWho,d,DRAMA_FORMAL[1],DRAMA_FACIAL_GEOMETRY.teera,filmVector(dramaHeadMark(m,1.58),exit,filmPhase(t,deflect.start-.21,deflect.start+.45)*.77),false,[{point:[hand[0]+.045,hand[1],hand[2]+.052],weight:contact},null]),
    make(DRAMA_PLOEN,{...p,heading:dramaFacing(p,.02,t)},DRAMA_PLOEN_FORM,DRAMA_PLOEN_FACE,dramaHeadMark(d,1.63),true,null)
  ];
  // Workers crossing to the lift at the far edge, outside the foreground marks.
  for(const [i,model] of [['driver',{face:1,hat:'plain',palette:dramaPalette('#7b8580','#535e59','#a8a692')}],
    ['clerk',{face:2,hat:'bun',palette:dramaPalette('#9a8f7d','#655f56','#b9ac95')}]].entries()){
    const [key,style]=model,y=8.65+i*.81,speed=i?1:.84;
    const mark=dramaPathSample([[u,8.3+i*1.02,y,.004],[u+9.15/speed,1.4+i*.33,y,.004,'stop'],
      [scene.end,1.4+i*.33,y,.004]],t,Math.PI);
    actors.push({...mark,id:'parking-'+key,name:i?'เจ้าหน้าที่อาคาร':'พนักงานส่งเอกสาร',role:'civilian',scale:.96-i*.03,
      action:mark.moving?'walk':'idle',actionTime:mark.moving?t-mark.segmentStart:t,visible:true,lookAt:[1.48,y,1.6],
      villager:{...DRAMA_PLOEN_FORM,...style}});
  }
  const shots=[
    {end:u+1.68,eye:[-4.98,1.19,2.76],to:[-4.87,1.30,2.64],target:[-2.03,2.81,1.25],next:[-1.81,2.92,1.27],fov:57,label:'ที่จอดรถบริษัท · ใต้ตึกกลางกรุงเทพ'},
    {end:u+3.08,eye:[-4.72,3.32,1.77],to:[-4.76,3.08,1.72],target:[-6.03,4.42,1.64],next:[-5.99,3.62,1.62],fov:48,label:'เพลินออกจากลิฟต์แล้วชะงักเมื่อเห็นทั้งคู่'},
    {end:ask.start-.12,eye:[.59,1.48,1.62],to:[.61,1.50,1.60],target:[.56,2.26,1.08],next:[.55,2.26,1.10],fov:38,label:'ธีรเอื้อมมือก่อน · เพลินเห็น'},
    {end:deflect.start-.14,eye:[1.90,1.42,1.76],to:[1.80,1.46,1.71],target:[.14,2.04,1.53],next:[.14,2.04,1.56],fov:40,label:'มาลาถามว่าทำไมเขาโยนให้เธอเลือกคนเดียว'},
    {end:scene.end,eye:[.43,1.05,1.78],to:[.48,1.10,1.72],target:[1.02,2.41,1.54],next:[1.02,2.41,1.57],fov:39,label:'ธีรพูดว่าเลือกเธอ แต่ไม่ตอบคำถาม'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['mala','teera','ploen']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-office-parking',mood:'solemn',camera,actors,props:[]};
}

function dramaLabHallFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[story,rebuttal]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const at=(x,y,heading)=>({x,y,z:.004,heading,moving:false,segmentStart:u});
  const m=at(.0,3.34,.53),n=at(1.06,3.96,-2.64);
  const l=dramaPathSample([[u,-3.13,.31,.004],[u+1.33,-3.13,.31,.004],[u+4.26,-1.94,.37,.004,'stop'],[scene.end,-1.94,.37,.004]],t,1.04);
  const make=(who,mark,form,face,lookAt)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.19)*(1-filmPhase(age,span-.2,span)):0;
    const mouth=w*.45*Math.sin(Math.PI*age*(who.id==='napha'?2.35:2.49))**2;
    return {...who,...mark,speaking,lookAt,villager:form,facialGeometry:face,visible:true,featured:true,
      action:mark.moving?'walk':speaking?'talk':'idle',actionTime:mark.moving?t-mark.segmentStart:t,
      performance:speaking?{tone:who.id==='mala'?'warm':'concern',weight:w,mouth,round:mouth*.16,accent:w*.17}:null};
  };
  const actors=[
    make(DRAMA_FUNERAL_CAST[2],m,DRAMA_FORMAL[2],DRAMA_FACIAL_GEOMETRY.mala,filmVector(dramaHeadMark(n,1.56),[-.21,6.4,1.7],filmPhase(t,rebuttal.start+.35,rebuttal.start+.95)*.72)),
    make(DRAMA_NAPHA,n,DRAMA_NAPHA_FORM,DRAMA_NAPHA_FACE,dramaHeadMark(m,1.58)),
    make(DRAMA_FUNERAL_CAST[0],{...l,heading:dramaFacing(l,1.01,t)},DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,dramaHeadMark(n,1.55))
  ];
  const shots=[
    {end:u+2.54,eye:[-.08,-1.73,2.19],to:[-.02,-1.49,2.11],target:[-.14,3.26,1.27],next:[.30,3.43,1.29],fov:50,label:'ทางเดินหลังแล็บ · มาลาเริ่มเล่าความหลัง'},
    {end:story.start-.2,eye:[-.86,.67,1.73],to:[-.97,.66,1.69],target:[-1.94,.37,1.47],next:[-1.94,.37,1.51],fov:42,label:'ลดาอยู่ข้างประตู ได้ยินโดยยังไม่เผยตัว'},
    {end:rebuttal.start-.13,eye:[1.69,3.07,1.76],to:[1.58,3.04,1.72],target:[.02,3.34,1.52],next:[.01,3.34,1.55],fov:41,label:'มาลาย้ำเสื้อสีเหลือง เหมือนจำได้แม่น'},
    {end:scene.end-.46,eye:[.56,2.66,1.71],to:[.61,2.70,1.69],target:[1.06,3.96,1.46],next:[1.06,3.96,1.49],fov:41,label:'คุณนภาจำอีกสี · มาลาไม่รับคำทัก'},
    {end:scene.end,eye:[-.92,.66,1.69],to:[-1.01,.63,1.67],target:[-1.94,.37,1.50],next:[-1.94,.37,1.51],fov:41,label:'ลดาจำความหลังอีกแบบ'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['mala','napha','lada']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-perfume-hall',mood:'solemn',camera,actors,props:[]};
}

function dramaDressingFinaleFrame(t,board,gift=false){
  const {scene,subtitle}=board,u=scene.start,[malaLine,teeraLine]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const marks=DRAMA_DRESSING_MARKS;
  const m={x:marks.mala[0],y:marks.mala[1],z:marks.mala[2],heading:Math.PI/2,moving:false};
  const d={x:.91,y:.76,z:.004,heading:2.69,moving:false};
  const keepsake=[-.23,1.83,.829],shut=filmPhase(t,u+3.12,u+4.67),open=filmPhase(t,u+.76,u+1.91)*(1-shut);
  const docs=[.27,2.10,.85];
  const touch=filmPhase(t,u+.41,u+.88)*(1-filmPhase(t,u+4.49,u+5.13));
  const make=(who,mark,form,lookAt,mala)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.19)*(1-filmPhase(age,span-.19,span)):0;
    const mouth=w*.45*Math.sin(Math.PI*age*2.42)**2;
    return {...who,...mark,speaking,lookAt,villager:form,facialGeometry:DRAMA_FACIAL_GEOMETRY[who.id],
      featured:true,visible:true,action:mala?'sit':speaking?'talk':'idle',actionTime:t,
      contacts:mala?[{point:[keepsake[0]-.11,keepsake[1]-.07,keepsake[2]+.12*open],weight:touch},null]:null,
      performance:speaking?{tone:mala?'concern':'warm',weight:w,mouth,round:mouth*.18,accent:w*.12}:null};
  };
  const actors=[make(DRAMA_FUNERAL_CAST[2],m,{...DRAMA_FORMAL[2],palette:dramaPalette('#8b8196','#615a72','#bcb3bd')},
    filmVector(keepsake,dramaHeadMark(d,1.61),filmPhase(t,malaLine.start-.6,malaLine.start+.55)),true),
    make(DRAMA_FUNERAL_CAST[1],d,DRAMA_FORMAL[1],
      filmVector(dramaHeadMark(m,1.32),gift?keepsake:docs,filmPhase(t,teeraLine.start-.28,teeraLine.start+.29)*(gift?.43:1)),false)];
  const shots=[
    {end:u+1.45,eye:[-1.84,.15,1.91],to:[-1.73,.21,1.87],target:[-.19,1.50,1.23],next:[-.28,1.53,1.24],fov:49,label:gift?'กลับห้องแต่งตัว · กล่องไม่มีชื่อ':'กลับห้องแต่งตัว แต่ความหมายของชื่อเปลี่ยนไป'},
    {end:malaLine.start-.19,eye:[.41,.92,1.60],to:[.37,1.01,1.58],target:[-.26,1.83,.95],next:[-.25,1.84,.94],fov:39,label:gift?'มาลาเปิดของขวัญที่เขาเคยให้':'มาลาเปิดกล่องรูปแล้วปิดกลับ'},
    {end:teeraLine.start-.13,eye:[.34,2.11,1.56],to:[.25,2.08,1.55],target:[-.73,1.43,1.26],next:[-.74,1.43,1.29],fov:41,label:gift?'มาลาถามว่าที่ผ่านมาเคยรักกันจริงไหม':'มาลาถามว่าได้ทุกอย่างแล้วจะเหลือชื่อเธอไหม'},
    {end:scene.end,eye:[-.89,.87,1.78],to:[-.84,.84,1.74],target:[.91,.76,1.52],next:[.91,.76,1.54],fov:39,label:gift?'ธีรยอมรับว่ารัก แต่ไม่ยอมให้คำรักแทนความรับผิด':'ธีรบอกว่ารู้ แต่ตาอยู่ที่เอกสาร'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['mala','teera']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-dressing-room',mood:'solemn',camera,actors,props:[{id:'dressing-keepsake',name:gift?'ของขวัญที่ไม่มีชื่อ':'กล่องรูปในครอบครัว',point:keepsake,open,gift},{id:'dressing-documents',point:docs}]};
}

function dramaGreenhouseFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const isHands=shotIndex===1,z=.005;
  const start=(x,y,heading)=>({x,y,z,heading,moving:false,segmentStart:u});
  const l=isHands?dramaPathSample([[u,-1.02,2.19,z],[u+.31,-1.02,2.19,z],[u+2.48,-.65,4.14,z,'stop'],[scene.end,-.65,4.14,z]],t,.17):start(-1.02,2.19,.16);
  const n=isHands?dramaPathSample([[u,1.02,2.48,z],[u+.62,1.02,2.48,z],[u+3.01,.60,4.24,z,'stop'],[scene.end,.60,4.24,z]],t,-2.95):start(1.02,2.48,-2.98);
  const slide=isHands?1:filmPhase(t,u+.89,u+3.4);
  const bottle=filmVector([-.74,2.18,.895],[-.193,2.34,.858],slide);
  const contact=isHands?filmPhase(t,u+2.77,u+3.72)*(1-filmPhase(t,second.start+.12,second.start+1.35)):0;
  const grip=!isHands?filmPhase(t,u+.32,u+.87)*(1-filmPhase(t,u+3.48,u+3.94)):0;
  const hands=[-.035,4.24,1.059],vent=[2.45,8.9,2.74];
  const gazeL=isHands?filmVector(hands,dramaHeadMark(n,1.52),filmPhase(t,second.start-.70,second.start+.23)):
    filmVector(bottle,dramaHeadMark(n,1.54),filmPhase(t,first.start-.52,first.start+.49));
  const viewerFocus=isHands?hands:vent;
  const gazeN=filmVector(viewerFocus,dramaHeadMark(l,1.57),filmPhase(t,second.start-.57,second.start+.59));
  const make=(who,mark,form,face,lookAt,contacts,naph)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.21)*(1-filmPhase(age,span-.22,span)):0;
    const mouth=w*.47*Math.sin(Math.PI*age*(naph?2.3:2.46))**2;
    const a=isHands?{...mark,heading:dramaFacing(mark,naph?-3.04:.08,t)}:mark;
    return {...who,...a,lookAt,speaking,villager:form,facialGeometry:face,featured:true,visible:true,
      action:mark.moving?'walk':speaking?'talk':'idle',actionTime:mark.moving?t-mark.segmentStart:t,
      contacts,performance:speaking?{tone:naph?'concern':'warm',weight:w,mouth,round:mouth*.18,accent:w*.16}:null};
  };
  const actors=[make(DRAMA_FUNERAL_CAST[0],l,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,gazeL,
      [null,{point:isHands?hands:[bottle[0]-.075,bottle[1]-.018,bottle[2]+.071],weight:isHands?contact:grip}],false),
    make(DRAMA_NAPHA,n,DRAMA_NAPHA_FORM,DRAMA_NAPHA_FACE,gazeN,
      isHands?[{point:[hands[0]+.038,hands[1]+.03,hands[2]+.031],weight:contact},null]:null,true)];
  const shots=isHands?[
    {end:u+2.78,eye:[-2.6,1.45,2.21],to:[-2.41,1.68,2.08],target:[-.10,3.9,1.28],next:[-.03,4.08,1.3],fov:49,label:'แม่เดินตามลดาออกจากโต๊ะ'},
    {end:first.start-.18,eye:[.03,3.40,1.47],to:[.03,3.47,1.42],target:[-.03,4.24,1.06],next:[-.03,4.24,1.08],fov:38,label:'แม่จับมือและนึกถึงแผลเก่า'},
    {end:second.start-.18,eye:[-.25,3.0,1.71],to:[-.16,3.06,1.68],target:[.6,4.24,1.52],next:[.6,4.24,1.55],fov:41,label:'แม่ยังกลัวคำตอบว่าลูกคนเล็กอยู่ไหน'},
    {end:scene.end,eye:[.34,3.06,1.70],to:[.27,3.13,1.67],target:[-.65,4.14,1.55],next:[-.65,4.14,1.57],fov:41,label:'ลดาไม่เร่งให้แม่ยืนยันชื่อ'}
  ]:[
    {end:u+1.97,eye:[-2.74,-.99,2.29],to:[-2.51,-.82,2.17],target:[-.05,2.49,1.33],next:[.04,2.46,1.35],fov:48,label:'เรือนกระจกของบ้าน · เปิดโลกของความทรงจำ'},
    {end:first.start-.17,eye:[-.34,1.43,1.71],to:[-.29,1.48,1.64],target:[-.32,2.28,.97],next:[-.18,2.34,.98],fov:40,label:'ลดาวางขวดเปล่า ไม่ได้ยื่นหลักฐาน'},
    {end:second.start-.17,eye:[.44,1.23,1.68],to:[.31,1.28,1.66],target:[-1.02,2.19,1.53],next:[-1.02,2.19,1.55],fov:39,label:'ลดาพูดเรื่องที่แม่เคยสอน'},
    {end:scene.end,eye:[-.39,1.34,1.71],to:[-.25,1.39,1.67],target:[1.02,2.48,1.53],next:[1.02,2.48,1.55],fov:41,label:'แม่จำคำพูดได้ แต่ยังไม่ตัดสินว่าใครเป็นใคร'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['lada','napha']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-greenhouse',mood:'solemn',camera,actors,props:[{id:'greenhouse-bottle',name:'ขวดเปล่า',point:bottle}]};
}

function dramaArchiveNoticeFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const isArchive=shotIndex===2;
  const pos=(x,y,heading)=>({x,y,z:.004,heading,moving:false,segmentStart:u});
  const n=pos(1.08,2.64,-2.91);
  const l=pos(-1.10,2.38,.17);
  const d=dramaPathSample([[u,-3.73,.10,.004],[u+.78,-3.73,.10,.004],[u+3.52,-2.25,2.66,.004,'stop'],[scene.end,-2.25,2.66,.004]],t,.39);
  const m=pos(4.91,3.43,-1.03);
  const slide=filmPhase(t,u+1.28,u+3.76),folder=[.64-.49*slide,2.39,.853];
  const tPhone=[d.x+.288,d.y+.16,.93+.19*filmPhase(t,u+3.5,u+4.88)];
  const mPhone=[m.x+.147,m.y-.24,.96+.18*filmPhase(t,second.start-.55,second.start+.14)];
  const contact=filmPhase(t,u+.76,u+1.27)*(1-filmPhase(t,u+3.93,u+4.39));
  const make=(who,mark,form,face,lookAt,contacts)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.16)*(1-filmPhase(age,span-.21,span)):0;
    const mouth=w*.47*Math.sin(Math.PI*age*(who.id==='napha'?2.45:2.6))**2;
    return {...who,...mark,lookAt,contacts,speaking,villager:form,facialGeometry:face,featured:true,visible:true,
      action:mark.moving?'walk':speaking?'talk':'idle',actionTime:mark.moving?t-mark.segmentStart:t,
      performance:speaking?{tone:isArchive?'firm':'concern',weight:w,mouth,round:mouth*.17,accent:w*.15}:null};
  };
  const actors=isArchive?[
    make(DRAMA_NAPHA,n,DRAMA_NAPHA_FORM,DRAMA_NAPHA_FACE,filmVector(folder,dramaHeadMark(l,1.59),filmPhase(t,first.start-.39,first.start+.28)),
      [{point:[folder[0]+.106,folder[1]-.10,folder[2]+.07],weight:contact},null]),
    make(DRAMA_FUNERAL_CAST[0],l,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,filmVector(folder,dramaHeadMark(n,1.57),filmPhase(t,second.start-1.2,second.start+.23)),null)
  ]:[
    make(DRAMA_FUNERAL_CAST[1],{...d,heading:dramaFacing(d,.26,t)},DRAMA_FORMAL[1],DRAMA_FACIAL_GEOMETRY.teera,t<first.start-.83?[.34,3.12,1.66]:tPhone,
      [null,{point:[tPhone[0],tPhone[1],tPhone[2]+.038],weight:filmPhase(t,u+3.48,u+4.62)}]),
    make(DRAMA_FUNERAL_CAST[2],m,DRAMA_FORMAL[2],DRAMA_FACIAL_GEOMETRY.mala,filmVector(mPhone,[4.54,1.54,1.62],filmPhase(t,second.start+.19,second.start+.65)*.71),
      [null,{point:[mPhone[0],mPhone[1],mPhone[2]+.04],weight:filmPhase(t,second.start-1.09,second.start-.19)}])
  ];
  const aide=dramaPathSample([[u,-.95,3.48,.004],[u+3.29,-2.16,5.29,.004],[u+5.0,-3.42,6.17,.004,'stop'],
    [scene.end,-3.42,6.17,.004]],t,2.43);
  const parcel=[aide.x-.21,aide.y+.18,1.015];
  if(!isArchive&&t<u+5.0)actors.push(make({id:'household-aide',name:'ผู้ช่วยในบ้าน',role:'civilian'},aide,
    {...DRAMA_PLOEN_FORM,face:1,palette:dramaPalette('#7e8173','#516259','#aaae9c')},DRAMA_PLOEN_FACE,
    [-3.57,6.32,1.52],[{point:[parcel[0]-.11,parcel[1],parcel[2]+.06],weight:1},null]));
  const shots=isArchive?[
    {end:u+2.25,eye:[-2.22,-1.03,2.14],to:[-2.08,-.92,2.09],target:[.13,2.72,1.33],next:[.14,2.70,1.34],fov:48,label:'ห้องเก็บเอกสารเปิดแล็บครั้งแรก'},
    {end:first.start-.18,eye:[-.28,1.42,1.74],to:[-.22,1.50,1.70],target:[.11,2.39,.96],next:[.13,2.39,.97],fov:38,label:'แม่แยกแฟ้มเก่าที่จะส่งตรวจ'},
    {end:second.start-.15,eye:[-.21,1.35,1.73],to:[-.14,1.42,1.71],target:[1.08,2.64,1.52],next:[1.08,2.64,1.55],fov:41,label:'คุณนภายังไม่ชี้ชื่อแทนหลักฐาน'},
    {end:scene.end,eye:[.06,1.49,1.70],to:[-.06,1.54,1.65],target:[-1.10,2.38,1.51],next:[-1.10,2.38,1.54],fov:41,label:'ลดาขอบคุณโดยไม่ขอให้แม่เปลี่ยนใจทันที'}
  ]:[
    {end:u+3.58,eye:[-4.24,-.77,2.21],to:[-4.12,-.62,2.12],target:[-1.34,2.78,1.29],next:[-1.63,2.83,1.35],fov:49,label:'ธีรเห็นคนถือแฟ้มออกจากบ้าน'},
    {end:second.start-.64,eye:[-1.13,1.82,1.69],to:[-1.20,1.87,1.66],target:[-2.25,2.66,1.48],next:[-2.25,2.66,1.51],fov:41,label:'ธีรหยุดหน้าห้อง ไม่เคาะ แล้วส่งข้อความ'},
    {end:scene.end,eye:[5.40,2.18,1.75],to:[5.38,2.30,1.70],target:[4.91,3.43,1.53],next:[4.91,3.43,1.56],fov:41,label:'มาลาได้รับข้อความแล้วตัดสินใจขยับนัด'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:isArchive?['napha','lada']:['teera','mala']};
  const {board:unused,...frame}=board;
  return {...frame,setId:isArchive?'drama-perfume-archive':'drama-private-hall',mood:'solemn',camera,actors,
    props:isArchive?[{id:'family-archive-folder',name:'แฟ้มเก่า',point:folder}]:[
      ...(t<u+5.0?[{id:'family-archive-folder',point:parcel}]:[]),
      ...(t>=u+3.8&&t<second.start-.64?[{id:'drama-device',point:tPhone,lit:t>u+4.9}]:[]),
      ...(t>=second.start-.64?[{id:'drama-device',point:mPhone,lit:true}]:[])]};
}

const DRAMA_CHAIR={id:'board-chair',name:'ประธานกรรมการ',role:'civilian',description:'ประธานที่แยกการประชุมออกจากการรับรองหุ้น'};
const DRAMA_CHAIR_FORM={...DRAMA_REGISTRAR_FORM,face:0,age:'elder',hat:'plain',build:1.01,
  palette:dramaPalette('#62697b','#384650','#afa99c','#ac826b','#463e3f')};
const DRAMA_CHAIR_FACE={...DRAMA_REGISTRAR_FACE,width:.176,jaw:.92,chin:.92,
  noseWidth:1.05,eyeSpacing:1.15,cheek:1.06,browArch:.021};

function dramaGovernanceFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean),hall=shotIndex===1;
  const mark=DRAMA_BRIEFING_MARKS;
  const pos=(p,heading)=>({x:p[0],y:p[1],z:p[2],heading,moving:false,segmentStart:u});
  const a=pos(hall?[-.67,3.76,.004]:mark.manager,hall?.14:-Math.PI/2);
  const d=pos(hall?[.68,4.05,.004]:mark.mala,hall?-2.97:2.90);
  const r=pos(mark.napha,.13),doc=[-.16,3.78,1.105];
  const offer=filmPhase(t,u+1.56,u+3.63),held=filmPhase(t,u+1.2,u+1.56)*(1-filmPhase(t,second.start+.28,second.start+.65));
  const file=[doc[0]-.19+.13*offer,doc[1]+.046*offer,doc[2]+.015*offer];
  const char=(who,p,form,face,lookAt,contacts=null)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.17)*(1-filmPhase(age,span-.21,span)):0;
    const mouth=w*.49*Math.sin(Math.PI*age*(who.id==='teera'?2.49:2.37))**2;
    return {...who,...p,villager:form,facialGeometry:face,lookAt,contacts,visible:true,featured:true,speaking,
      action:hall?(speaking?'talk':'idle'):'sit',actionTime:t,
      performance:speaking?{tone:who.id==='teera'?'warm':'firm',weight:w,mouth,round:mouth*.16,accent:w*.18}:null};
  };
  const actors=[
    hall?char(DRAMA_FUNERAL_CAST[2],a,DRAMA_FORMAL[2],DRAMA_FACIAL_GEOMETRY.mala,
      filmVector(file,dramaHeadMark(d,1.57),filmPhase(t,first.start-.52,first.start+.35)),
      [{point:[file[0]-.136,file[1]-.072,file[2]+.032],weight:held},null]):
      char(DRAMA_CHAIR,a,DRAMA_CHAIR_FORM,DRAMA_CHAIR_FACE,dramaHeadMark(d,1.30)),
    char(DRAMA_FUNERAL_CAST[1],d,DRAMA_FORMAL[1],DRAMA_FACIAL_GEOMETRY.teera,
      filmVector(dramaHeadMark(a,hall?1.53:1.30),hall?[.55,5.15,1.66]:dramaHeadMark(r,1.34),
        filmPhase(t,second.start+.26,second.start+.75)*.73))];
  if(!hall)actors.push(char(DRAMA_REGISTRAR,r,DRAMA_REGISTRAR_FORM,DRAMA_REGISTRAR_FACE,dramaHeadMark(a,1.30)));
  const shots=hall?[
    {end:u+1.94,eye:[-2.35,.64,2.00],to:[-2.22,.78,1.91],target:[-.16,3.73,1.27],next:[-.15,3.78,1.29],fov:47,label:'ทางเดินบริษัท · มาลาหยุดธีรไว้หลังประชุม'},
    {end:first.start-.16,eye:[.01,2.78,1.60],to:[.05,2.89,1.56],target:[-.22,3.82,1.13],next:[-.18,3.83,1.14],fov:37,label:'ข้อเสนอมีชื่อเขา แต่ไม่มีชื่อเธอในตำแหน่งบริหาร'},
    {end:second.start-.14,eye:[.43,2.87,1.72],to:[.38,2.94,1.68],target:[-.67,3.76,1.53],next:[-.67,3.76,1.56],fov:41,label:'มาลาทวงคำสัญญา'},
    {end:scene.end,eye:[-.35,2.87,1.73],to:[-.22,2.92,1.69],target:[.68,4.05,1.54],next:[.68,4.05,1.57],fov:40,label:'ธีรย้ำว่าอยู่ทีมเดียวกัน แต่ไม่คืนสิทธิ์เลือก'}
  ]:[
    {end:u+2.61,eye:[-2.66,-1.60,2.17],to:[-2.49,-1.39,2.08],target:[-.10,2.28,1.20],next:[.02,2.26,1.23],fov:48,label:'ห้องประชุมย่อย · ธีรขอเลื่อนนัดมาเร็วขึ้น'},
    {end:second.start-.19,eye:[1.29,1.24,1.90],to:[1.21,1.35,1.86],target:[.00,3.30,1.34],next:[.00,3.30,1.38],fov:42,label:'ประธานแยกประชุมออกจากการรับรองหุ้น'},
    {end:scene.end,eye:[-.16,1.35,1.67],to:[-.06,1.34,1.63],target:[1.85,.94,1.26],next:[1.85,.94,1.30],fov:41,label:'ธีรอ้างว่าทำเพื่อบริษัท ไม่พูดถึงสิทธิ์ของตัวเอง'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,
    foregroundCast:hall?['mala','teera']:['board-chair','teera','registrar']};
  const {board:unused,...frame}=board;
  return {...frame,setId:hall?'drama-office-hall':'drama-inheritance-office',mood:'solemn',camera,actors,
    props:hall?[{id:'family-archive-folder',name:'ข้อเสนอแต่งตั้ง',point:file}]:[]};
}

function dramaInvitationFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const stairs=shotIndex===3;
  const pos=(x,y,z,heading)=>({x,y,z,heading,moving:false,segmentStart:u});
  const l=stairs?dramaPathSample([[u,-.56,4.98,.904],[u+1.18,-.56,4.98,.904],[u+3.59,-.22,6.53,.904,'stop'],
    [scene.end,-.22,6.53,.904]],t,.60):pos(-1.12,2.31,.004,.19);
  const p=stairs?dramaPathSample([[u,.65,4.86,.904],[u+1.47,.65,4.86,.904],[u+4.30,.95,6.95,.904,'stop'],
    [scene.end,.95,6.95,.904]],t,1.30):pos(.94,2.58,.004,-2.99);
  const door=[1.96,8.71,2.18];
  const spread=filmPhase(t,u+1.61,u+4.06);
  const shared=[.56-.63*spread,2.48,.855];
  const stash=filmPhase(t,u+.73,u+2.91);
  const letter=[l.x-.14-.095*stash,l.y+.21-.07*stash,l.z+1.08-.22*stash];
  const reach=filmPhase(t,u+1.04,u+1.52)*(1-filmPhase(t,u+4.02,u+4.59));
  const to=filmPhase(t,second.start-.36,second.start+.22);
  const make=(who,a,form,face,lookAt,contacts,heading)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.17)*(1-filmPhase(age,span-.19,span)):0;
    const mouth=w*.49*Math.sin(Math.PI*age*2.46)**2;
    return {...who,...a,heading:dramaFacing(a,heading,t),lookAt,contacts,speaking,villager:form,facialGeometry:face,
      visible:true,featured:true,action:a.moving?'walk':speaking?'talk':'idle',actionTime:a.moving?t-a.segmentStart:t,
      performance:speaking?{tone:who.id==='lada'?'firm':'warm',weight:w,mouth,round:mouth*.17,accent:w*.15}:null};
  };
  const actors=[make(DRAMA_FUNERAL_CAST[0],l,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,
      stairs?filmVector(dramaHeadMark(p,1.58),door,filmPhase(t,first.start-.82,first.start+.86)):filmVector(shared,dramaHeadMark(p,1.56),to),
      stairs&&stash<.99?[{point:[letter[0]-.082,letter[1]-.06,letter[2]+.06],weight:1},null]:null,stairs?.25:.20),
    make(DRAMA_PLOEN,p,DRAMA_PLOEN_FORM,DRAMA_PLOEN_FACE,
      filmVector(stairs?door:shared,dramaHeadMark(l,1.53),filmPhase(t,first.start-.51,first.start+.49)),
      stairs?null:[{point:[shared[0]+.143,shared[1]-.10,shared[2]+.066],weight:reach},null],stairs?-2.91:-2.99)];
  const shots=stairs?[
    {end:u+2.98,eye:[-1.87,2.48,2.75],to:[-1.68,2.72,2.70],target:[.13,5.45,2.12],next:[.20,5.96,2.14],fov:49,label:'ขึ้นมาถึงชานพัก · ลดาเก็บหนังสือเชิญ'},
    {end:first.start-.17,eye:[-1.89,5.45,2.79],to:[-1.75,5.56,2.75],target:[.26,6.60,2.14],next:[.28,6.70,2.17],fov:46,label:'ทั้งสองหยุดก่อนถึงประตูห้องประชุม'},
    {end:second.start-.14,eye:[.73,5.80,2.66],to:[.61,5.86,2.61],target:[-.22,6.53,2.45],next:[-.22,6.53,2.48],fov:40,label:'ลดาจะเดินเข้าไปด้วยชื่อของตัวเอง'},
    {end:scene.end,eye:[-.08,5.98,2.72],to:[-.02,6.04,2.64],target:[.95,6.95,2.44],next:[.95,6.95,2.47],fov:41,label:'เพลินจะไปถึงหน้าประตู แต่ลดาเป็นคนเข้าไปเอง'}
  ]:[
    {end:u+2.38,eye:[-2.13,-1.24,2.14],to:[-1.99,-1.06,2.08],target:[.08,2.48,1.28],next:[.06,2.49,1.32],fov:48,label:'ห้องเก็บแบบของบริษัท'},
    {end:first.start-.18,eye:[-.14,1.45,1.76],to:[-.08,1.54,1.70],target:[-.10,2.48,.98],next:[-.06,2.49,.99],fov:38,label:'เพลินวางสำเนาให้ลดาดู ไม่แก้ข้อความบนเอกสาร'},
    {end:second.start-.16,eye:[-.29,1.38,1.73],to:[-.22,1.45,1.68],target:[.94,2.58,1.55],next:[.94,2.58,1.57],fov:41,label:'เพลินทักว่าเตรียมโหวตเร็วเกินไป'},
    {end:scene.end,eye:[.19,1.38,1.71],to:[.10,1.42,1.67],target:[-1.12,2.31,1.52],next:[-1.12,2.31,1.54],fov:41,label:'ลดาจะให้กรรมการดูวันเอง ไม่เดาใจใคร'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['lada','ploen']};
  const {board:unused,...frame}=board;
  return {...frame,setId:stairs?'drama-company-stairs':'drama-perfume-archive',mood:'solemn',camera,actors,
    props:stairs?(stash<.99?[{id:'family-archive-folder',name:'หนังสือเชิญ',point:letter}]:[]):[{id:'family-archive-folder',name:'สำเนารายชื่อผู้เข้าประชุม',point:shared}]};
}

function dramaArchiveExcerptFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[quoted,response]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const archive=t>=u+2.28&&t<response.start-.21;
  const at=(x,y,z,heading)=>({x,y,z,heading,moving:false,segmentStart:u});
  const l=at(...DRAMA_CAFE_MARKS.lada,.12),p=at(...DRAMA_CAFE_MARKS.ploen,-3.035);
  const tr=at(.62,4.48,.026,-1.82),back=at(-2.86,5.78,.027,-.63);
  const phone=[.13,1.14,.806];
  const character=(who,mark,form,face,lookAt,spokenName,action,contacts=null)=>{
    const speaking=subtitle?.speaker===(spokenName||who.name),age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.18)*(1-filmPhase(age,span-.21,span)):0;
    const mouth=w*.44*Math.sin(Math.PI*age*2.42)**2;
    return {...who,...mark,villager:form,facialGeometry:face,lookAt,speaking,visible:true,featured:true,
      action,actionTime:t,contacts,performance:speaking?{tone:archive?'warm':'firm',weight:w,mouth,round:mouth*.16,accent:w*.15}:null};
  };
  const actors=archive?[
    character(DRAMA_FUNERAL_CAST[1],tr,DRAMA_FORMAL[1],DRAMA_FACIAL_GEOMETRY.teera,[-.42,-1.29,2.08],quoted.speaker,'talk'),
    character(DRAMA_FUNERAL_CAST[0],back,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,dramaHeadMark(tr,1.54),null,'idle')
  ]:[
    character(DRAMA_FUNERAL_CAST[0],l,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,
      filmVector(phone,dramaHeadMark(p,1.26),filmPhase(t,response.start+.29,response.start+1.02)),null,'sit'),
    character(DRAMA_PLOEN,p,DRAMA_PLOEN_FORM,DRAMA_PLOEN_FACE,
      filmVector(phone,dramaHeadMark(l,1.26),filmPhase(t,response.start-.32,response.start+.31)),null,'sit',
      [{point:[phone[0]+.065,phone[1]-.035,phone[2]+.046],weight:1-filmPhase(t,response.start-.46,response.start+.15)},null])
  ];
  const shots=[
    {end:u+2.28,eye:[-.27,.33,1.58],to:[-.16,.41,1.52],target:[.14,1.16,.95],next:[.13,1.14,.94],fov:39,label:'เพลินหยุดดูคลิปที่ถูกส่งต่อ'},
    {end:quoted.start-.21,eye:[-.27,1.54,1.79],to:[-.17,1.55,1.74],target:[.48,4.46,1.50],next:[.50,4.49,1.53],fov:40,label:'ภาพในโทรศัพท์ · ลดาถูกตัดออกจากกรอบ'},
    {end:response.start-.21,eye:[-.09,2.11,1.72],to:[-.04,2.18,1.70],target:[.61,4.48,1.54],next:[.62,4.48,1.56],fov:39,label:'เสียงในคลิป · ธีรทำเหมือนเป็นห่วง'},
    {end:scene.end,eye:[-.52,.25,1.60],to:[-.44,.33,1.58],target:[.83,1.12,1.34],next:[.83,1.12,1.37],fov:41,label:'เพลินรู้ว่าช่วงที่ลดาชี้มาลาหายไป'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:archive?['teera','lada']:['lada','ploen']};
  const {board:unused,...frame}=board;
  return {...frame,setId:archive?'drama-funeral':'drama-bangkok-cafe',mood:'solemn',camera,actors,
    props:archive?[]:[{id:'drama-device',name:'คลิปที่คนส่งต่อ',point:phone,lit:true,flat:true}]};
}

const DRAMA_FLOWER_VENDOR={id:'flower-vendor',name:'คนขายดอกไม้',role:'civilian',description:'คนขายดอกไม้หน้าวัดที่ไม่อยากให้แขกถูกเผยแพร่ซ้ำ'};
const DRAMA_FLOWER_FORM={...DRAMA_NAPHA_FORM,face:1,garment:'wrap',hat:'braid',age:'adult',trade:'grower',
  palette:dramaPalette('#8a6669','#635a6a','#a99a8c','#b4886d','#504258')};
const DRAMA_FLOWER_FACE={...DRAMA_NAPHA_FACE,width:.157,jaw:.94,cheek:1.11,noseWidth:1.17,eyeSpacing:.91,chin:.95};

function dramaFlowerVendorFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const lada=dramaPathSample([[u,1.63,-.86,.004],[u+.47,1.63,-.86,.004],[u+3.63,1.01,3.34,.004,'stop'],
    [scene.end,1.01,3.34,.004]],t,1.36);
  const vendor={x:-.56,y:3.77,z:.004,heading:-.34,moving:false,segmentStart:u};
  const flowers=[-.94,4.71,1.26];
  const stroke=filmPhase(t,u+.62,u+1.29)*(1-filmPhase(t,u+2.44,u+3.07));
  const make=(who,mark,form,face,lookAt,isVendor)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.2)*(1-filmPhase(age,span-.20,span)):0;
    const mouth=w*.45*Math.sin(Math.PI*age*2.43)**2;
    return {...who,...mark,heading:dramaFacing(mark,isVendor?-.36:2.92,t),villager:form,facialGeometry:face,
      lookAt,speaking,visible:true,featured:true,action:mark.moving?'walk':speaking?'talk':'idle',actionTime:mark.moving?t-mark.segmentStart:t,
      contacts:isVendor?[{point:[-.82,4.38,1.13],weight:stroke},null]:null,
      performance:speaking?{tone:isVendor?'concern':'warm',weight:w,mouth,round:mouth*.17,accent:w*.14}:null};
  };
  const actors=[make(DRAMA_FLOWER_VENDOR,vendor,DRAMA_FLOWER_FORM,DRAMA_FLOWER_FACE,
    filmVector(flowers,dramaHeadMark(lada,1.57),filmPhase(t,u+2.88,u+4.12)),true),
    make(DRAMA_FUNERAL_CAST[0],lada,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,dramaHeadMark(vendor,1.60),false)];
  const shots=[
    {end:u+2.43,eye:[-1.17,-.91,2.18],to:[-1.01,-.77,2.10],target:[.06,3.56,1.25],next:[.21,3.54,1.31],fov:48,label:'ร้านดอกไม้หน้าวัด · ลดามาขอคุย'},
    {end:first.start-.18,eye:[-1.99,2.02,1.76],to:[-1.89,2.19,1.73],target:[-.45,3.67,1.41],next:[-.49,3.72,1.46],fov:43,label:'แม่ค้าหยุดจัดดอกไม้ก่อนตัดสินใจตอบ'},
    {end:second.start-.14,eye:[.64,2.68,1.77],to:[.55,2.76,1.73],target:[-.56,3.77,1.52],next:[-.56,3.77,1.55],fov:41,label:'คนขายอยากให้ตรวจต้นฉบับ แต่ไม่อยากดัง'},
    {end:scene.end,eye:[-.44,2.45,1.72],to:[-.34,2.55,1.69],target:[1.01,3.34,1.51],next:[1.01,3.34,1.55],fov:41,label:'ลดารับว่าจะไม่ส่งคลิปกลับไปประจานใคร'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['flower-vendor','lada']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-flower-shop',mood:'solemn',camera,actors,props:[]};
}

function dramaArchiveFalloutFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const evidence=shotIndex===2,office=shotIndex===3;
  const pos=(x,y,z,heading)=>({x,y,z,heading,moving:false,segmentStart:u});
  const left=evidence?pos(-1.11,2.37,.004,.2):office?pos(-.20,.49,.004,.87):pos(-.76,1.68,.004,.28);
  const right=evidence?pos(1.08,2.61,.004,-2.93):office?pos(.61,2.32,.004,-1.98):
    dramaPathSample([[u,1.93,.15,.004],[u+.8,1.93,.15,.004],[u+4.26,.59,1.79,.004,'stop'],
      [scene.end,.59,1.79,.004]],t,2.65);
  const leftWho=evidence?DRAMA_FUNERAL_CAST[0]:office?DRAMA_FUNERAL_CAST[2]:DRAMA_NAPHA;
  const rightWho=evidence?DRAMA_REGISTRAR:office?DRAMA_FUNERAL_CAST[1]:DRAMA_FUNERAL_CAST[0];
  const leftForm=evidence?DRAMA_LADA_DAY:office?DRAMA_FORMAL[2]:DRAMA_NAPHA_FORM;
  const rightForm=evidence?DRAMA_REGISTRAR_FORM:office?DRAMA_FORMAL[1]:DRAMA_LADA_DAY;
  const leftFace=evidence?DRAMA_FACIAL_GEOMETRY.lada:office?DRAMA_FACIAL_GEOMETRY.mala:DRAMA_NAPHA_FACE;
  const rightFace=evidence?DRAMA_REGISTRAR_FACE:office?DRAMA_FACIAL_GEOMETRY.teera:DRAMA_FACIAL_GEOMETRY.lada;
  const put=filmPhase(t,first.end-.22,second.start-.17);
  const listen=[-.049,2.39,.845],replyPoint=[-.56,1.75,1.14];
  let called=filmVector(filmActorMark(left,.20,-.19,1.70),replyPoint,put),deviceHeading=left.heading;
  const leftLook=evidence?filmVector(listen,dramaHeadMark(right,1.58),filmPhase(t,second.start-.44,second.start+.23)):
    office?dramaHeadMark(right,1.64):filmVector([-.68,3.40,1.54],dramaHeadMark(right,1.54),put);
  const rightLook=evidence?filmVector(listen,dramaHeadMark(left,1.55),filmPhase(t,second.start-.59,second.start+.31)):
    office?filmVector(dramaHeadMark(left,1.53),[-.38,1.63,.97],filmPhase(t,second.start+.58,second.start+1.03)*.65):
      dramaHeadMark(left,1.56);
  const chair=(who,p,form,face,lookAt,leftSide)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.20)*(1-filmPhase(age,span-.19,span)):0;
    const mouth=w*.46*Math.sin(Math.PI*age*(who.id==='teera'?2.49:2.35))**2;
    const a=!evidence&&!office&&!leftSide?{...p,heading:dramaFacing(p,3.02,t)}:p;
    return {...who,...a,villager:form,facialGeometry:face,lookAt,speaking,visible:true,featured:true,
      action:p.moving?'walk':speaking?'talk':'idle',actionTime:p.moving?t-p.segmentStart:t,
      contacts:!evidence&&!office&&leftSide?[{point:[called[0]-.043,called[1]-.038,called[2]+.035],weight:filmPhase(t,u+.68,u+1.17)},null]:null,
      performance:speaking?{tone:office&&who.id==='teera'?'warm':'firm',weight:w,mouth,round:mouth*.17,accent:w*.16}:null};
  };
  const actors=[chair(leftWho,left,leftForm,leftFace,leftLook,true),chair(rightWho,right,rightForm,rightFace,rightLook,false)];
  if(!evidence&&!office&&typeof storyActorHeadPoint==='function'){
    const mother=actors[0],pose=storyActorPose({...mother,contacts:null},t);
    const ear=storyActorHeadPoint(mother,pose,[-.021,-(leftFace.width+.055),-.016]);
    called=filmVector([ear[0],ear[1],ear[2]-.0885],replyPoint,put);
    deviceHeading=filmAngle(mother.heading+pose.headYaw,mother.heading,put);
    const outside=[Math.sin(deviceHeading)*.037,-Math.cos(deviceHeading)*.037,.075];
    mother.contacts=[{point:filmOffset(called,outside),weight:1},null];
  }
  const shots=evidence?[
    {end:u+3.06,eye:[-2.20,-.82,2.11],to:[-2.02,-.69,2.06],target:[.03,2.55,1.31],next:[.04,2.53,1.34],fov:49,label:'ห้องตรวจหลักฐาน · เปิดต้นฉบับในห้องปิด'},
    {end:second.start-.14,eye:[-.26,1.34,1.66],to:[-.18,1.41,1.63],target:[-.05,2.41,.96],next:[-.05,2.39,.97],fov:39,label:'เสียงมาลาจากคลิป · ทั้งสองคนหยุดฟัง'},
    {end:scene.end,eye:[-.14,1.48,1.71],to:[-.06,1.56,1.69],target:[1.08,2.61,1.53],next:[1.08,2.61,1.56],fov:41,label:'ผู้จัดการจะตรวจร่วมกับหลักฐานอื่น'}
  ]:office?[
    {end:u+3.38,eye:[-2.53,-.62,2.26],to:[-2.31,-.51,2.13],target:[.22,1.39,1.25],next:[.20,1.42,1.29],fov:48,label:'โต๊ะคั่นกลาง · ธีรไม่ยอมออกหน้า'},
    {end:second.start-.14,eye:[-1.40,1.43,1.73],to:[-1.32,1.33,1.70],target:[-.20,.49,1.52],next:[-.20,.49,1.55],fov:42,label:'มาลาย้อนคำว่าอยู่ทีมเดียวกัน'},
    {end:scene.end,eye:[-.28,1.06,1.76],to:[-.21,1.15,1.72],target:[.61,2.32,1.54],next:[.61,2.32,1.57],fov:41,label:'ธีรบอกว่าปกป้องทั้งคู่ แต่ปล่อยเธอตอบคนเดียว'}
  ]:[
    {end:u+2.62,eye:[-2.75,-.80,2.15],to:[-2.58,-.73,2.05],target:[-.18,1.73,1.27],next:[-.18,1.76,1.29],fov:48,label:'บ้านกลับมาเงียบ · คุณนภาเป็นคนโทรเอง'},
    {end:second.start-.14,eye:[.17,.57,1.74],to:[.09,.65,1.72],target:[-.76,1.68,1.54],next:[-.76,1.68,1.57],fov:41,label:'คุณนภาไม่อยากเลือกเรื่องที่ฟังง่ายที่สุด'},
    {end:scene.end,eye:[-.63,.75,1.73],to:[-.56,.81,1.69],target:[.59,1.79,1.52],next:[.59,1.79,1.56],fov:41,label:'ลดาไม่อยากให้แม่เลือกเพราะสงสาร'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,
    foregroundCast:[leftWho.id,rightWho.id]};
  const {board:unused,...frame}=board;
  return {...frame,setId:evidence?'drama-perfume-archive':office?'drama-office':'drama-family-house',mood:'solemn',camera,actors,
    props:evidence?[{id:'drama-device',name:'ต้นฉบับในห้องตรวจ',point:listen,flat:true,lit:true}]:
      office?[]:[{id:'drama-device',name:'โทรศัพท์คุณนภา',point:called,rotation:deviceHeading+Math.PI,lit:true}]};
}

function dramaShareHoldFrame(t,board){
  const {scene,subtitle}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const mark=DRAMA_BRIEFING_MARKS;
  const pos=(p,heading)=>({x:p[0],y:p[1],z:p[2],heading,moving:false,segmentStart:u});
  const d=pos(mark.manager,-Math.PI/2),l=pos(mark.napha,.23),m=pos(mark.mala,2.91);
  const move=filmPhase(t,u+1.4,u+4.12),white=[-.57+.08*move,2.57,.907],brown=[.47-.08*move,2.62,.907];
  const reach=filmPhase(t,u+.98,u+1.48)*(1-filmPhase(t,u+4.01,u+4.48));
  const talk=(who,a,form,face,lookAt,contacts=null)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.19)*(1-filmPhase(age,span-.22,span)):0;
    const mouth=w*.48*Math.sin(Math.PI*age*2.44)**2;
    return {...who,...a,villager:form,facialGeometry:face,lookAt,speaking,featured:true,visible:true,
      contacts,action:'sit',actionTime:t,performance:speaking?{tone:who.id==='mala'?'concern':'firm',weight:w,mouth,round:mouth*.16,accent:w*.16}:null};
  };
  const actors=[
    talk(DRAMA_REGISTRAR,d,DRAMA_REGISTRAR_FORM,DRAMA_REGISTRAR_FACE,
      filmVector(brown,dramaHeadMark(m,1.34),filmPhase(t,first.start-.51,first.start+.42)),[{point:[brown[0]+.058,brown[1]+.062,1.017],weight:reach},null]),
    talk(DRAMA_FUNERAL_CAST[0],l,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,dramaHeadMark(d,1.35)),
    talk(DRAMA_FUNERAL_CAST[2],m,DRAMA_FORMAL[2],DRAMA_FACIAL_GEOMETRY.mala,
      filmVector(white,dramaHeadMark(d,1.35),filmPhase(t,second.start-.55,second.start+.26)))
  ];
  const shots=[
    {end:u+2.23,eye:[-2.71,-1.71,2.18],to:[-2.47,-1.52,2.09],target:[-.07,2.24,1.25],next:[-.04,2.26,1.27],fov:48,label:'ห้องพิจารณา · ทั้งสองคนยังอยู่ในห้องเดียวกัน'},
    {end:first.start-.18,eye:[-.91,1.30,1.75],to:[-.83,1.40,1.70],target:[-.03,2.60,1.00],next:[-.03,2.62,1.01],fov:40,label:'เก็บเอกสารสองฝั่งแยกกัน'},
    {end:second.start-.16,eye:[1.30,1.25,1.86],to:[1.24,1.37,1.81],target:[.0,3.31,1.34],next:[.0,3.31,1.36],fov:41,label:'ผู้จัดการยังไม่ให้ใครใช้เสียงหุ้น'},
    {end:scene.end,eye:[-.20,1.40,1.68],to:[-.10,1.44,1.65],target:[1.87,.94,1.29],next:[1.87,.94,1.32],fov:40,label:'มาลาเปลี่ยนการรอผลเป็นข้อกล่าวหา'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['registrar','lada','mala']};
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-inheritance-office',mood:'solemn',camera,actors,props:[
    {id:'family-archive-folder',name:'แฟ้มส่งตรวจ',point:brown},{id:'appointment-paper',name:'ใบนัดผลตรวจ',point:white}]};
}

function dramaWitnessLiftFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const lift=shotIndex===2;
  const at=(x,y,z,heading)=>({x,y,z,heading,moving:false,segmentStart:u});
  const l=lift?dramaPathSample([[u,-1.6,1.03,.004],[u+.51,-1.6,1.03,.004],[u+3.85,-.73,-2.58,.004,'stop'],
    [scene.end,-.73,-2.58,.004]],t,-1.25):at(-1.08,2.33,.004,.2);
  const r=lift?at(.87,-3.48,.004,2.6):at(1.00,2.62,.004,-2.91);
  const third=at(-.41,3.10,.004,-1.47);
  const papers=[-.18,2.43,.858];
  const left=lift?DRAMA_FUNERAL_CAST[0]:DRAMA_NURSE,right=lift?DRAMA_FUNERAL_CAST[1]:DRAMA_FUNERAL_CAST[3];
  const make=(who,p,form,face,lookAt,heading)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.21)*(1-filmPhase(age,span-.21,span)):0;
    const mouth=w*.46*Math.sin(Math.PI*age*(who.id==='teera'?2.46:2.37))**2;
    return {...who,...p,heading:dramaFacing(p,heading,t),villager:form,facialGeometry:face,lookAt,speaking,
      visible:true,featured:true,action:p.moving?'walk':speaking?'talk':'idle',actionTime:p.moving?t-p.segmentStart:t,
      performance:speaking?{tone:lift&&who.id==='teera'?'concern':'firm',weight:w,mouth,round:mouth*.17,accent:w*.13}:null};
  };
  const actors=[make(left,l,lift?DRAMA_LADA_DAY:DRAMA_NURSE_FORM,lift?DRAMA_FACIAL_GEOMETRY.lada:DRAMA_NURSE_FACE,
    dramaHeadMark(r,1.63),lift?-.47:.21),make(right,r,lift?DRAMA_FORMAL[1]:DRAMA_FORMAL[3],
    lift?DRAMA_FACIAL_GEOMETRY.teera:DRAMA_FACIAL_GEOMETRY.serm,
    dramaHeadMark(l,1.56),lift?2.63:-2.91)];
  if(!lift)actors.push(make(DRAMA_FUNERAL_CAST[0],third,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,
    filmVector(dramaHeadMark(l,1.56),dramaHeadMark(r,1.61),filmPhase(t,second.start-.39,second.start+.31)),-1.47));
  const shots=lift?[
    {end:u+3.04,eye:[-3.10,-.94,2.12],to:[-2.90,-1.07,2.02],target:[-.19,-2.74,1.25],next:[-.14,-2.79,1.28],fov:49,label:'ธีรรอหน้าลิฟต์ · ลดาหยุดห่างออกไป'},
    {end:second.start-.14,eye:[-.12,-1.83,1.73],to:[-.05,-1.91,1.69],target:[.87,-3.48,1.55],next:[.87,-3.48,1.57],fov:41,label:'ขอโทษในวันที่ไม่มีคนอื่นฟัง'},
    {end:scene.end,eye:[.50,-3.19,1.72],to:[.41,-3.14,1.69],target:[-.73,-2.58,1.53],next:[-.73,-2.58,1.56],fov:41,label:'ลดาไม่รับคำขอโทษแทนคำตอบ'}
  ]:[
    {end:u+2.46,eye:[-2.02,-.92,2.13],to:[-1.90,-.82,2.06],target:[-.04,2.48,1.29],next:[-.04,2.49,1.31],fov:49,label:'โต๊ะรับเอกสาร · พยานมาคู่กัน'},
    {end:first.start-.16,eye:[-.33,1.38,1.63],to:[-.18,1.48,1.59],target:[-.18,2.43,.94],next:[-.16,2.43,.95],fov:38,label:'เอกสารเก่ากับบันทึกพยานวางแยกกัน'},
    {end:second.start-.16,eye:[.14,1.39,1.73],to:[.05,1.46,1.70],target:[-1.08,2.33,1.53],next:[-1.08,2.33,1.56],fov:41,label:'สมใจยืนยันเท่าที่เธอเห็นเอง'},
    {end:scene.end,eye:[-.13,1.39,1.73],to:[-.03,1.47,1.70],target:[1.00,2.62,1.53],next:[1.00,2.62,1.56],fov:41,label:'ลุงเสริมยืนยันเหตุการณ์ก่อนถึงโรงพยาบาล'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,
    label:s.label,foregroundCast:lift?['lada','teera']:['somjai','serm','lada']};
  const {board:unused,...frame}=board;
  return {...frame,setId:lift?'drama-lift-hall':'drama-perfume-archive',mood:'solemn',camera,actors,
    props:lift?[]:[{id:'family-archive-folder',name:'แฟ้มเอกสารเดิม',point:papers},
      {id:'family-archive-folder',name:'เอกสารรับรองจากพยาน',point:[.47,2.59,.858]}]};
}

function dramaSeparationFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const parking=shotIndex===3;
  const pos=(x,y,z,heading)=>({x,y,z,heading,moving:false,segmentStart:u});
  const left=parking?pos(.14,2.04,.004,.43):pos(1.02,2.48,.004,-2.98);
  const right=parking?dramaPathSample([[u,2.44,4.18,.004],[u+.47,2.44,4.18,.004],[u+2.90,1.02,2.41,.004,'stop'],
     [scene.end,1.02,2.41,.004]],t,-2.71):pos(-1.02,2.19,.004,.16);
  const leftWho=parking?DRAMA_FUNERAL_CAST[2]:DRAMA_NAPHA,rightWho=parking?DRAMA_FUNERAL_CAST[1]:DRAMA_FUNERAL_CAST[0];
  const handWeight=filmPhase(t,u+.84,u+1.42)*(1-filmPhase(t,u+3.68,u+4.09));
  const place=filmPhase(t,u+1.52,u+3.42);
  const photo=filmVector([.61,2.42,1.08],[.195,2.39,.857],place);
  const secondPhoto=[-.26,2.40,.857];
  const chars=(who,a,form,face,lookAt,leftSide)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.20)*(1-filmPhase(age,span-.22,span)):0;
    const mouth=w*.44*Math.sin(Math.PI*age*2.39)**2;
    const mark=parking&&!leftSide?{...a,heading:dramaFacing(a,-2.70,t)}:a;
    return {...who,...mark,villager:form,facialGeometry:face,lookAt,speaking,featured:true,visible:true,
      action:a.moving?'walk':speaking?'talk':'idle',actionTime:a.moving?t-a.segmentStart:t,
      contacts:!parking&&leftSide?[{point:[photo[0]+.078,photo[1]+.013,photo[2]+.145],weight:handWeight},null]:null,
      performance:speaking?{tone:who.id==='mala'||who.id==='napha'?'concern':'warm',weight:w,mouth,round:mouth*.18,accent:w*.15}:null};
  };
  const aLook=parking?dramaHeadMark(right,1.62):
    filmVector(photo,dramaHeadMark(right,1.56),filmPhase(t,first.start-.38,first.start+.32));
  const bLook=parking?filmVector(dramaHeadMark(left,1.55),[4.7,5.6,1.05],filmPhase(t,second.start-.22,second.start+.56)*.8):
    filmVector(secondPhoto,dramaHeadMark(left,1.56),filmPhase(t,second.start-.44,second.start+.28));
  const actors=[chars(leftWho,left,parking?DRAMA_FORMAL[2]:DRAMA_NAPHA_FORM,parking?DRAMA_FACIAL_GEOMETRY.mala:DRAMA_NAPHA_FACE,aLook,true),
    chars(rightWho,right,parking?DRAMA_FORMAL[1]:DRAMA_LADA_DAY,parking?DRAMA_FACIAL_GEOMETRY.teera:DRAMA_FACIAL_GEOMETRY.lada,bLook,false)];
  const shots=parking?[
    {end:u+3.12,eye:[-3.1,1.33,2.19],to:[-2.94,1.46,2.12],target:[.58,2.43,1.27],next:[.59,2.46,1.31],fov:47,label:'ลานจอดรถเดิม แต่ธีรกำลังจะไปคนเดียว'},
    {end:second.start-.16,eye:[1.89,1.4,1.75],to:[1.76,1.46,1.71],target:[.14,2.04,1.53],next:[.14,2.04,1.56],fov:41,label:'มาลาถามว่าเขาจะปล่อยให้เธอหายไปอีกไหม'},
    {end:scene.end,eye:[.43,1.08,1.76],to:[.47,1.13,1.72],target:[1.02,2.41,1.53],next:[1.02,2.41,1.56],fov:41,label:'ธีรบอกให้รออีกครั้ง โดยไม่ตอบว่าจะไปไหน'}
  ]:[
    {end:u+2.01,eye:[-2.62,-.73,2.17],to:[-2.47,-.64,2.10],target:[-.03,2.39,1.28],next:[-.01,2.37,1.30],fov:48,label:'เรือนกระจกเดิม · แม่เก็บรูปไว้ทั้งสองใบ'},
    {end:first.start-.18,eye:[-.18,1.41,1.72],to:[-.09,1.50,1.67],target:[-.02,2.38,.97],next:[-.02,2.39,.99],fov:38,label:'วางรูปมาลากลับไปข้างรูปลดา'},
    {end:second.start-.16,eye:[-.26,1.34,1.70],to:[-.19,1.42,1.67],target:[1.02,2.48,1.52],next:[1.02,2.48,1.55],fov:41,label:'แม่ไม่อยากเสียลูกคนไหน'},
    {end:scene.end,eye:[.38,1.22,1.70],to:[.31,1.28,1.68],target:[-1.02,2.19,1.53],next:[-1.02,2.19,1.56],fov:40,label:'ลดาขอให้แม่ตอบความจริง ไม่ใช่ให้เลือกลูก'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,
    foregroundCast:[leftWho.id,rightWho.id]};
  const {board:unused,...frame}=board;
  return {...frame,setId:parking?'drama-office-parking':'drama-greenhouse',mood:'solemn',camera,actors,
    props:parking?[]:[{id:'drama-twin-portrait',name:'รูปมาลา',point:photo,dark:true},{id:'drama-twin-portrait',name:'รูปลดา',point:secondPhoto}]};
}

const DRAMA_INTERVIEWER={id:'interviewer',name:'เจ้าหน้าที่สอบสวน',role:'civilian',description:'ผู้รับฟังแยกคำของมาลาออกจากคำของธีร'};
const DRAMA_INTERVIEWER_FORM={...DRAMA_REGISTRAR_FORM,face:3,hat:'plain',build:.98,age:'adult',palette:dramaPalette('#5c6d72','#46565e','#bcb5a8','#ae8b76','#565049')};
const DRAMA_INTERVIEWER_FACE={...DRAMA_REGISTRAR_FACE,width:.174,jaw:.94,cheek:1.041,eyeSpacing:1.068,noseWidth:.99,browArch:.014};

function dramaAccountabilityFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const garden=shotIndex===1,witness=shotIndex===2,hall=shotIndex===3;
  const at=(x,y,z,heading)=>({x,y,z,heading,moving:false,segmentStart:u});
  const m=hall?dramaPathSample([[u,-.5,5.43,.004],[u+.57,-.5,5.43,.004],[u+3.6,-.67,3.72,.004,'stop'],
    [scene.end,-.67,3.72,.004]],t,-Math.PI/2):at(-1.05,2.10,.004,.20);
  const r=hall?at(.82,2.88,.004,2.67):at(1.05,2.54,.004,-2.92);
  const person=garden?DRAMA_FUNERAL_CAST[1]:witness?DRAMA_INTERVIEWER:DRAMA_FUNERAL_CAST[0];
  const form=garden?DRAMA_FORMAL[1]:witness?DRAMA_INTERVIEWER_FORM:DRAMA_LADA_DAY;
  const face=garden?DRAMA_FACIAL_GEOMETRY.teera:witness?DRAMA_INTERVIEWER_FACE:DRAMA_FACIAL_GEOMETRY.lada;
  const place=filmPhase(t,second.start-1.25,second.start-.12);
  const ring=filmVector([-.46,2.19,1.125],[-.24,2.28,.851],place);
  const held=garden?filmPhase(t,first.start+.29,first.start+.75)*(1-filmPhase(t,second.start-.10,second.start+.40)):0;
  const tell=filmPhase(t,first.start-.49,first.start+.32);
  const malaLook=garden?filmVector(dramaHeadMark(r,1.60),ring,place*.59):
    witness?filmVector([-.19,2.46,.87],dramaHeadMark(r,1.57),tell):dramaHeadMark(r,1.57);
  const otherLook=garden?filmVector(dramaHeadMark(m,1.57),ring,filmPhase(t,second.start+.25,second.start+1.27)*.66):dramaHeadMark(m,1.58);
  const make=(who,p,villager,facialGeometry,lookAt,contacts=null)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.20)*(1-filmPhase(age,span-.21,span)):0;
    const mouth=w*.45*Math.sin(Math.PI*age*2.43)**2;
    const out=hall&&who.id==='mala'?{...p,heading:dramaFacing(p,-.53,t)}:p;
    return {...who,...out,villager,facialGeometry,lookAt,contacts,speaking,visible:true,featured:true,
      action:p.moving?'walk':speaking?'talk':'idle',actionTime:p.moving?t-p.segmentStart:t,
      performance:speaking?{tone:who.id==='mala'?'concern':garden?'warm':'firm',weight:w,mouth,round:mouth*.17,accent:w*.15}:null};
  };
  const actors=[make(DRAMA_FUNERAL_CAST[2],m,DRAMA_FORMAL[2],DRAMA_FACIAL_GEOMETRY.mala,malaLook,
    garden?[{point:[ring[0]-.047,ring[1]-.036,ring[2]+.063],weight:held},null]:null),
    make(person,r,form,face,otherLook)];
  const shots=garden?[
    {end:u+2.32,eye:[-2.60,-1.03,2.18],to:[-2.42,-.86,2.09],target:[.09,2.40,1.27],next:[.09,2.40,1.30],fov:49,label:'สวนหลังบ้าน · ธีรพยายามพูดเบา'},
    {end:second.start-.43,eye:[-.27,1.33,1.72],to:[-.18,1.43,1.69],target:[1.05,2.54,1.52],next:[1.05,2.54,1.55],fov:41,label:'เขาขอให้มาลารับเรื่องเพียงคนเดียว'},
    {end:second.start-.10,eye:[-.15,1.61,1.54],to:[-.18,1.66,1.51],target:[-.24,2.28,.92],next:[-.24,2.28,.94],fov:36,label:'มาลาถอดแหวนวางบนโต๊ะ'},
    {end:scene.end,eye:[.24,1.08,1.70],to:[.16,1.16,1.68],target:[-1.05,2.10,1.49],next:[-1.05,2.10,1.53],fov:42,label:'มาลาปฏิเสธคำว่าเขากำลังช่วย'}
  ]:witness?[
    {end:u+2.93,eye:[-2.27,-.88,2.12],to:[-2.09,-.73,2.06],target:[.03,2.41,1.25],next:[.04,2.44,1.31],fov:48,label:'ห้องพยาน · มาลาเลือกพูดคนเดียว'},
    {end:second.start-.15,eye:[.28,1.16,1.73],to:[.20,1.24,1.71],target:[-1.05,2.10,1.49],next:[-1.05,2.10,1.53],fov:41,label:'มาลาบอกว่าเธอกับธีรทำร้ายลดาและจัดงานศพ'},
    {end:scene.end,eye:[-.18,1.36,1.73],to:[-.09,1.44,1.70],target:[1.05,2.54,1.52],next:[1.05,2.54,1.56],fov:41,label:'ผู้สอบสวนให้เล่าที่เห็นเอง ไม่พูดแทนธีร'}
  ]:[
    {end:u+3.18,eye:[-2.53,1.36,2.13],to:[-2.31,1.48,2.08],target:[.04,3.64,1.27],next:[.08,3.70,1.31],fov:48,label:'ทางเดิน · ฝาแฝดหยุดโดยไม่กอด'},
    {end:second.start-.14,eye:[.91,2.36,1.70],to:[.77,2.46,1.67],target:[-.67,3.72,1.52],next:[-.67,3.72,1.55],fov:41,label:'มาลาบอกว่าไม่ได้พูดเพื่อให้ยกโทษ'},
    {end:scene.end,eye:[-.49,1.83,1.72],to:[-.39,1.91,1.69],target:[.82,2.88,1.51],next:[.82,2.88,1.55],fov:41,label:'ลดายังไม่พร้อมให้อภัย และรักษาระยะเดิม'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:['mala',person.id]};
  const {board:unused,...frame}=board;
  return {...frame,setId:garden?'drama-rear-garden':witness?'drama-perfume-archive':'drama-office-hall',mood:'solemn',camera,actors,
    props:garden&&(held>.05||place>.99)?[{id:'drama-garden-ring',name:'แหวนที่ถอด',point:ring}]:
      witness?[{id:'family-archive-folder',name:'แฟ้มคำให้การ',point:[-.19,2.46,.861]}]:[]};
}

function dramaDecisionFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const hall=shotIndex===1;
  const mark=DRAMA_BRIEFING_MARKS;
  const pos=(p,heading)=>({x:p[0],y:p[1],z:p[2],heading,moving:false,segmentStart:u});
  const m=hall?dramaPathSample([[u,-1.04,1.22,.004],[u+.57,-1.04,1.22,.004],[u+3.21,-.68,3.08,.004,'stop'],
    [scene.end,-.68,3.08,.004]],t,.93):pos(mark.manager,-Math.PI/2);
  const r=hall?pos([.84,3.57,.004],-2.85):pos(mark.mala,2.82);
  const left=hall?DRAMA_FUNERAL_CAST[0]:DRAMA_REGISTRAR,right=hall?DRAMA_FUNERAL_CAST[1]:DRAMA_CHAIR;
  const slide=filmPhase(t,u+1.55,u+4.12),paper=hall?filmVector(filmVector([.48,3.51,1.075],[-.06,3.41,1.151],slide),[.51,3.49,.99],filmPhase(t,second.start+.15,second.start+.89)):
    filmVector([.43,2.66,.909],[.04,2.45,.909],slide);
  const contact=filmPhase(t,u+.70,u+1.48)*(1-filmPhase(t,first.end+.05,second.start+.21));
  const hand={point:[paper[0]+.113,paper[1]+.056,paper[2]+.048],weight:hall?1:contact};
  const make=(who,p,form,face,lookAt,contacts=null,isFirst=false)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.20)*(1-filmPhase(age,span-.22,span)):0,lip=w*.48*Math.sin(Math.PI*age*2.46)**2;
    const a=hall&&isFirst?{...p,heading:dramaFacing(p,.31,t)}:p;
    return {...who,...a,villager:form,facialGeometry:face,lookAt,contacts,featured:true,visible:true,speaking,
      action:!hall?'sit':p.moving?'walk':speaking?'talk':'idle',actionTime:p.moving?t-p.segmentStart:t,
      performance:speaking?{tone:who.id==='teera'?'concern':'firm',weight:w,mouth:lip,round:lip*.16,accent:w*.14}:null};
  };
  const h=hall?1.52:1.32,rHead=dramaHeadMark(r,h),lHead=dramaHeadMark(m,h);
  const actors=[
    make(left,m,hall?DRAMA_LADA_DAY:DRAMA_REGISTRAR_FORM,hall?DRAMA_FACIAL_GEOMETRY.lada:DRAMA_REGISTRAR_FACE,
      filmVector(paper,rHead,filmPhase(t,(hall?second:first).start-.52,(hall?second:first).start+.31)),hall?null:[hand,null],true),
    make(right,r,hall?DRAMA_FORMAL[1]:DRAMA_CHAIR_FORM,hall?DRAMA_FACIAL_GEOMETRY.teera:DRAMA_CHAIR_FACE,
      filmVector(paper,lHead,filmPhase(t,first.start-.53,first.start+.38)),hall?[hand,null]:null)
  ];
  const shots=hall?[
    {end:u+2.31,eye:[-2.38,.70,2.03],to:[-2.24,.85,1.96],target:[.02,3.30,1.28],next:[.02,3.34,1.31],fov:47,label:'หน้าห้องประชุม · ธีรถือหนังสือถอนตัว'},
    {end:first.start-.15,eye:[-.14,2.28,1.59],to:[-.07,2.34,1.56],target:[-.04,3.41,1.19],next:[-.04,3.41,1.20],fov:38,label:'ธีรยื่นหนังสือให้ แต่ลดายังไม่รับ'},
    {end:second.start-.14,eye:[-.14,2.38,1.72],to:[-.08,2.45,1.70],target:[.84,3.57,1.52],next:[.84,3.57,1.56],fov:41,label:'ธีรขอจบเรื่องด้วยการถอนตัว'},
    {end:scene.end,eye:[.73,2.22,1.72],to:[.63,2.28,1.68],target:[-.68,3.08,1.52],next:[-.68,3.08,1.55],fov:41,label:'ลดาบอกว่าถอนตัวได้ แต่เรื่องที่ทำยังอยู่'}
  ]:[
    {end:u+2.81,eye:[-2.58,-1.43,2.16],to:[-2.41,-1.33,2.09],target:[.08,2.27,1.16],next:[.08,2.29,1.21],fov:48,label:'ห้องประชุม · ผู้จัดการได้รับรายงานจากคนกลาง'},
    {end:first.start-.15,eye:[-.21,1.30,1.75],to:[-.15,1.40,1.72],target:[.05,2.45,.97],next:[.04,2.46,.98],fov:39,label:'รายงานยืนยันสิทธิ์ ไม่ใช่ผลของคดีอื่น'},
    {end:second.start-.17,eye:[1.24,1.22,1.89],to:[1.18,1.34,1.85],target:[.0,3.31,1.35],next:[.0,3.31,1.38],fov:42,label:'ผู้จัดการแยกคำตัดสินคนละเรื่อง'},
    {end:scene.end,eye:[-.18,1.37,1.68],to:[-.09,1.42,1.63],target:[1.87,.94,1.28],next:[1.87,.94,1.31],fov:41,label:'ประธานให้ทั้งสองคนทราบผลพร้อมกัน'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,
    foregroundCast:hall?['lada','teera']:['registrar','board-chair']};
  const {board:unused,...frame}=board;
  return {...frame,setId:hall?'drama-office-hall':'drama-inheritance-office',mood:'solemn',camera,actors,
    props:[{id:'family-archive-folder',name:hall?'หนังสือขอถอนตัว':'รายงานจากคนกลาง',point:paper}]};
}

const DRAMA_SECRETARY={id:'board-secretary',name:'เลขานุการ',role:'civilian',description:'ผู้เรียกสองชื่อหน้าห้องประชุม'};
const DRAMA_SECRETARY_FORM={...DRAMA_PLOEN_FORM,face:1,build:.99,garment:'plain',palette:dramaPalette('#79889a','#545f70','#c4b7a4','#a78270','#463e3b')};
const DRAMA_SECRETARY_FACE={...DRAMA_PLOEN_FACE,width:.158,jaw:.98,chin:.96,eyeSpacing:1.046,noseWidth:.96,browArch:.028};

function dramaNamingFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const reception=shotIndex===2,staff=shotIndex===3;
  const pos=(x,y,z,heading)=>({x,y,z,heading,moving:false,segmentStart:u});
  const a=reception?dramaPathSample([[u,-2.81,3.74,.004],[u+.54,-2.81,3.74,.004],[u+3.7,-.79,1.63,.004,'stop'],
    [scene.end,-.79,1.63,.004]],t,-.69):staff?pos(.88,2.47,.004,-2.59):pos(-.09,-.97,.004,.34);
  // Lada pins the notice within arm's reach, releases it, then steps back
  // to the conversational mark. A fixed distant mark left her palm .76 m
  // short of the board even at maximum anatomical reach.
  const staffReturn=staff?dramaPathSample([[u,-1.18,2.94,.004],[u+4.86,-1.18,2.94,.004],
    [u+6.48,-.90,2.19,.004,'stop'],[scene.end,-.90,2.19,.004]],t,1.91):null;
  if(staffReturn)staffReturn.heading=dramaFacing(staffReturn,t<u+6.48?1.91:.33,t);
  const b=reception?pos(.78,1.86,.004,-2.91):staff?staffReturn:pos(1.84,1.01,.067,2.92);
  const c=staff?null:pos(-1.82,.96,.068,.19);
  const left=reception?DRAMA_NAPHA:staff?DRAMA_PLOEN:DRAMA_SECRETARY;
  const right=reception||!staff?DRAMA_FUNERAL_CAST[2]:DRAMA_FUNERAL_CAST[0];
  const lForm=reception?DRAMA_NAPHA_FORM:staff?DRAMA_PLOEN_FORM:DRAMA_SECRETARY_FORM;
  const rForm=staff?DRAMA_LADA_DAY:DRAMA_FORMAL[2];
  const lFace=reception?DRAMA_NAPHA_FACE:staff?DRAMA_PLOEN_FACE:DRAMA_SECRETARY_FACE;
  const rFace=staff?DRAMA_FACIAL_GEOMETRY.lada:DRAMA_FACIAL_GEOMETRY.mala;
  const phase=filmPhase(t,u+1.83,u+3.63);
  const note=filmVector([-1.27,3.51,1.24],[-1.46,3.563,1.10],phase);
  // Slide the tag on the tabletop. Accelerate while pushing, then coast with
  // decreasing speed until the receiver catches it. No seated actor follows
  // an object across a 2.6 m table, and it never accelerates by itself.
  const push=filmClamp((t-u-1.83)/.47,0,1),coast=filmClamp((t-u-2.30)/1.91,0,1);
  const tagX=t<=u+2.30?-1.05+.42*push*push:-.63+1.71*(2*coast-coast*coast);
  const blue=[-.59,.95,.899],ochre=[tagX,filmMix(1.06,1.01,(tagX+1.05)/2.13),.899];
  const contact=filmPhase(t,u+1.26,u+2.14)*(1-filmPhase(t,u+4.05,u+4.70));
  const sender=filmPhase(t,u+1.04,u+1.54)*(1-filmPhase(t,u+1.94,u+2.30));
  const receiver=filmPhase(t,u+3.75,u+4.21)*(1-filmPhase(t,u+4.35,u+4.75));
  const make=(who,p,form,face,lookAt,contacts=null,sitting=false)=>{
    const speaks=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaks?filmPhase(age,0,.20)*(1-filmPhase(age,span-.21,span)):0,mouth=w*.46*Math.sin(Math.PI*age*2.41)**2;
    return {...who,...p,speaking:speaks,villager:form,facialGeometry:face,visible:true,featured:true,lookAt,contacts,
      action:sitting?'sit':p.moving?'walk':speaks?'talk':'idle',actionTime:p.moving?t-p.segmentStart:t,
      performance:speaks?{tone:reception?'concern':'warm',weight:w,mouth,round:mouth*.16,accent:w*.15}:null};
  };
  const actors=[make(left,reception?{...a,heading:dramaFacing(a,.18,t)}:a,lForm,lFace,dramaHeadMark(b,!reception&&!staff?1.30:1.55)),
    make(right,b,rForm,rFace,staff?filmVector(note,dramaHeadMark(a,1.59),filmPhase(t,u+4.70,u+6.65)):
      dramaHeadMark(a,1.55),staff?[{point:[note[0]+.104,note[1]-.06,note[2]+.21],weight:contact},null]:
      !reception?[{point:[ochre[0]+.105,ochre[1]+.018,ochre[2]+.054],weight:receiver},null]:null,!reception&&!staff)];
  if(!reception&&!staff)actors.push(make(DRAMA_FUNERAL_CAST[0],c,DRAMA_LADA_DAY,DRAMA_FACIAL_GEOMETRY.lada,dramaHeadMark(b,1.30),
    [null,{point:[ochre[0]-.105,ochre[1]+.018,ochre[2]+.054],weight:sender}],true));
  if(staff)for(const [i,startY] of [5.28,6.27].entries()){
    const a=dramaPathSample([[u,3.33+i*.82,startY,.004],[u+7.3,1.32+i*.37,startY,.004,'stop'],
      [scene.end,1.32+i*.37,startY,.004]],t,Math.PI);
    actors.push(make({id:'lounge-staff-'+i,name:'พนักงาน',role:'civilian'},a,
      {...DRAMA_PLOEN_FORM,face:i,hat:i?'bun':'plain',palette:dramaPalette(i?'#788f87':'#9a967e','#66706e','#b4a88f')},
      DRAMA_PLOEN_FACE,[1.4,startY,1.4]));
  }
  const shots=reception?[
    {end:u+2.49,eye:[-2.51,-.54,2.16],to:[-2.36,-.37,2.08],target:[-.12,1.91,1.29],next:[-.10,1.86,1.34],fov:48,label:'ห้องรับรอง · คุณนภาเข้ามาหามาลาคนเดียว'},
    {end:second.start-.14,eye:[.52,.52,1.74],to:[.42,.62,1.71],target:[-.79,1.63,1.53],next:[-.79,1.63,1.56],fov:41,label:'แม่ขอโทษที่ทำให้มาลารู้สึกไม่มีชื่อของตัวเอง'},
    {end:scene.end,eye:[-.47,.59,1.72],to:[-.39,.66,1.68],target:[.78,1.86,1.51],next:[.78,1.86,1.55],fov:41,label:'มาลาขอให้แม่เรียกชื่อเธอเอง'}
  ]:staff?[
    {end:u+2.47,eye:[-2.56,-.77,2.14],to:[-2.41,-.64,2.07],target:[-.13,2.55,1.31],next:[-.14,2.56,1.34],fov:48,label:'ห้องพักพนักงาน · คนทำงานยังมาใช้ห้องเหมือนเดิม'},
    {end:first.start-.17,eye:[-1.78,2.80,1.70],to:[-1.68,2.86,1.67],target:[-1.44,3.57,1.35],next:[-1.44,3.57,1.38],fov:40,label:'ลดาติดประกาศคงสัญญาเดิม'},
    {end:second.start-.15,eye:[-.16,1.26,1.74],to:[-.09,1.32,1.71],target:[.88,2.47,1.54],next:[.88,2.47,1.57],fov:41,label:'เพลินถามเรื่องคำเรียกหลังประชุม'},
    {end:scene.end,eye:[.32,1.27,1.70],to:[.22,1.33,1.68],target:[-.90,2.19,1.52],next:[-.90,2.19,1.56],fov:41,label:'ลดาขอให้เรียกชื่อจริงก่อนตำแหน่ง'}
  ]:[
    // Observe both faces from the open side of the table. The secretary
    // stays in the scene behind the exchange, rather than filling the
    // foreground and hiding a twin. One gentle move preserves this sightline
    // through the slide, both spoken names, and the final answer.
    {end:scene.end,eye:[.28,4.70,2.32],to:[.16,4.60,2.26],target:[0,1.11,1.17],next:[.02,1.12,1.18],fov:50,label:'หน้าห้องประชุม · ลดาคืนป้ายและทั้งสองตอบด้วยชื่อของตัวเอง'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,
    foregroundCast:reception?['napha','mala']:staff?['ploen','lada']:['board-secretary','lada','mala']};
  const {board:unused,...frame}=board;
  return {...frame,setId:reception?'drama-family-house':staff?'drama-staff-lounge':'drama-inheritance-office',mood:'solemn',camera,actors,
    props:reception?[]:staff?[{id:'drama-staff-note',point:note}]:[{id:'drama-twin-tag',name:'ป้ายชื่อลดา',point:blue},
      {id:'drama-twin-tag',name:'ป้ายชื่อมาลา',point:ochre,ochre:true}]};
}

function dramaFinalBoardFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const hallway=shotIndex===2,returns=shotIndex===0;
  const marks=DRAMA_BRIEFING_MARKS;
  const pos=(p,heading)=>({x:p[0],y:p[1],z:p[2],heading,moving:false,segmentStart:u});
  const a=hallway?dramaPathSample([[u,-.61,.76,.004],[u+.53,-.61,.76,.004],[u+3.54,-.59,3.60,.004,'stop'],
    [scene.end,-.59,3.60,.004]],t,1.57):pos(marks.manager,-Math.PI/2);
  const b=hallway?pos([.79,2.89,.004],2.7):pos(marks.mala,2.88);
  const c=hallway?pos([-1.58,4.98,.004],-1.29):pos(marks.napha,.20);
  const aWho=hallway?DRAMA_FUNERAL_CAST[2]:returns?DRAMA_CHAIR:DRAMA_FUNERAL_CAST[1],bWho=hallway?DRAMA_FUNERAL_CAST[1]:DRAMA_FUNERAL_CAST[0];
  const aForm=hallway?DRAMA_FORMAL[2]:returns?DRAMA_CHAIR_FORM:DRAMA_FORMAL[1];
  const aFace=hallway?DRAMA_FACIAL_GEOMETRY.mala:returns?DRAMA_CHAIR_FACE:DRAMA_FACIAL_GEOMETRY.teera;
  const docs=filmVector([.09,2.58,.904],returns?[.18,2.54,.904]:[-.64,2.61,.904],filmPhase(t,u+1.79,u+4.17));
  const slide=filmPhase(t,u+1.24,u+1.76)*(1-filmPhase(t,u+4.06,u+4.57));
  const make=(who,p,form,face,lookAt,contacts=null,heading=null)=>{
    const speaks=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaks?filmPhase(age,0,.20)*(1-filmPhase(age,span-.21,span)):0,mouth=w*.47*Math.sin(Math.PI*age*2.42)**2;
    const a=heading!==null?{...p,heading:dramaFacing(p,heading,t)}:p;
    return {...who,...a,speaking:speaks,villager:form,facialGeometry:face,visible:true,featured:true,lookAt,contacts,
      action:!hallway?'sit':p.moving?'walk':speaks?'talk':'idle',actionTime:p.moving?t-p.segmentStart:t,
      performance:speaks?{tone:who.id==='teera'?'concern':'firm',weight:w,mouth,round:mouth*.16,accent:w*.15}:null};
  };
  const h=hallway?1.57:1.30,l=dramaHeadMark(a,h),r=dramaHeadMark(b,h);
  const actors=[
    make(aWho,a,aForm,aFace,filmVector(hallway?dramaHeadMark(c,1.55):docs,r,filmPhase(t,first.start-.43,first.start+.27)),
      hallway?null:returns?[null,{point:[docs[0]-.07,docs[1]+.078,docs[2]+.065],weight:slide}]:
        [{point:[docs[0]-.07,docs[1]+.078,docs[2]+.065],weight:slide},null],hallway?-.53:null),
    make(bWho,b,hallway?DRAMA_FORMAL[1]:DRAMA_LADA_DAY,hallway?DRAMA_FACIAL_GEOMETRY.teera:DRAMA_FACIAL_GEOMETRY.lada,l),
    make(hallway?DRAMA_INTERVIEWER:DRAMA_REGISTRAR,c,hallway?DRAMA_INTERVIEWER_FORM:DRAMA_REGISTRAR_FORM,
      hallway?DRAMA_INTERVIEWER_FACE:DRAMA_REGISTRAR_FACE,l)];
  const shots=hallway?[
    {end:u+3.76,eye:[-2.72,.65,2.13],to:[-2.54,.81,2.05],target:[-.13,3.48,1.27],next:[-.12,3.53,1.31],fov:48,label:'โถงหน้าห้อง · มาลาหยุดเพียงเพื่อพูด ไม่ยื่นมือ'},
    {end:second.start-.14,eye:[.66,2.34,1.71],to:[.54,2.43,1.68],target:[-.59,3.60,1.51],next:[-.59,3.60,1.56],fov:41,label:'มาลายอมรับทั้งความรักและการเลือกของตัวเอง'},
    {end:scene.end,eye:[-.40,1.83,1.69],to:[-.28,1.90,1.66],target:[.79,2.89,1.52],next:[.79,2.89,1.55],fov:41,label:'ธีรรับฟังและไม่ขวางเธอ'}
  ]:[
    {end:u+2.35,eye:[-2.52,-1.46,2.10],to:[-2.44,-1.30,2.05],target:[.04,2.30,1.19],next:[.06,2.29,1.22],fov:48,label:returns?'ห้องประชุม · คืนสิทธิ์โดยใช้ผลยืนยันตัวตน':'ธีรเลื่อนหนังสือถอนตัวออกจากกลางโต๊ะ'},
    {end:first.start-.17,eye:[-.14,1.25,1.73],to:[-.08,1.35,1.69],target:[.03,2.59,.99],next:[.02,2.59,1.01],fov:38,label:returns?'รายงานก่อนลงมติ':'เขาเก็บหนังสือไว้ คำพูดจึงไม่ใช่เรื่องถอนตัว'},
    {end:second.start-.15,eye:[1.22,1.28,1.89],to:[1.16,1.36,1.85],target:[.0,3.31,1.35],next:[.0,3.31,1.38],fov:42,label:returns?'ประธานเรียกชื่อจริงและไม่นับเสียงก่อนหน้านี้':'ธีรยอมพูดเองว่าเขาเป็นคนร่วมตัดสินใจ'},
    {end:scene.end,eye:[-.13,1.41,1.70],to:[-.04,1.46,1.67],target:[1.87,.94,1.28],next:[1.87,.94,1.31],fov:41,label:returns?'ลดาย้ำว่าการคืนสิทธิ์ไม่ตัดสินคดีที่ริมน้ำ':'ลดาขอให้เขาพูดคำเดียวกันในคำให้การ'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,
    foregroundCast:[aWho.id,bWho.id]};
  const {board:unused,...frame}=board;
  return {...frame,setId:hallway?'drama-office-hall':'drama-inheritance-office',mood:'solemn',camera,actors,
    props:hallway?[]:[{id:'family-archive-folder',name:returns?'รายงานจากคนกลาง':'หนังสือถอนตัว',point:docs}]};
}

function dramaFinalMorningFrame(t,board){
  const {scene,subtitle,shotIndex}=board,u=scene.start,[first,second]=scene.moments.map(m=>m.subtitle).filter(Boolean);
  const lab=shotIndex===3,river=shotIndex===4,staff=shotIndex===5,temple=shotIndex===6;
  const at=(x,y,z,heading)=>({x,y,z,heading,moving:false,segmentStart:u});
  const a=lab?at(1.08,2.62,.004,-2.93):river?at(-.82,2.46,.004,.52):staff?
    dramaPathSample([[u,-1.86,.48,.004],[u+.54,-1.86,.48,.004],[u+3.45,-.38,2.49,.004,'stop'],
      [scene.end,-.38,2.49,.004]],t,.88):at(-2.75,7.62,.026,.21);
  const b=lab?at(-1.11,2.34,.004,.18):river?at(.98,3.22,.004,-2.76):staff?at(1.33,3.25,.004,-2.60):
    dramaPathSample([[u,.73,4.22,.026],[u+.84,.73,4.22,.026],[u+4.14,-.85,7.44,.026,'stop'],
      [scene.end,-.85,7.44,.026]],t,1.61);
  const left=lab?DRAMA_NAPHA:river||staff?DRAMA_FUNERAL_CAST[0]:DRAMA_FLOWER_VENDOR;
  const right=lab||temple?DRAMA_FUNERAL_CAST[0]:river?DRAMA_FUNERAL_CAST[3]:DRAMA_PLOEN;
  const lForm=lab?DRAMA_NAPHA_FORM:temple?DRAMA_FLOWER_FORM:DRAMA_LADA_DAY;
  const rForm=lab||temple?DRAMA_LADA_DAY:river?DRAMA_SERM_FORM:DRAMA_PLOEN_FORM;
  const lFace=lab?DRAMA_NAPHA_FACE:temple?DRAMA_FLOWER_FACE:DRAMA_FACIAL_GEOMETRY.lada;
  const rFace=lab||temple?DRAMA_FACIAL_GEOMETRY.lada:river?DRAMA_FACIAL_GEOMETRY.serm:DRAMA_PLOEN_FACE;
  const place=filmPhase(t,u+2.24,u+4.68);
  const openTag=filmVector([.60,2.41,.991],[.28,2.46,.861],place);
  const tagOther=[-.28,2.43,.861];
  // Return the ribbon to the near edge of the table, inside its footprint
  // and inside Lada's reach, rather than reaching through the far corner.
  const ribbon=filmVector([b.x-.27,b.y+.14,1.147],[-1.65,8.22,1.062],filmPhase(t,u+4.20,u+5.41));
  const ribbonContact=1-filmPhase(t,u+5.43,u+5.81);
  const make=(who,a,form,face,lookAt,contacts=null,heading=null)=>{
    const speaking=subtitle?.speaker===who.name,age=t-(subtitle?.start||0),span=(subtitle?.end||0)-(subtitle?.start||0);
    const w=speaking?filmPhase(age,0,.19)*(1-filmPhase(age,span-.20,span)):0,mouth=w*.46*Math.sin(Math.PI*age*2.41)**2;
    const mark=heading!==null?{...a,heading:dramaFacing(a,heading,t)}:a;
    return {...who,...mark,speaking,villager:form,facialGeometry:face,lookAt,contacts,visible:true,featured:true,
      action:a.moving?'walk':speaking?'talk':'idle',actionTime:a.moving?t-a.segmentStart:t,
      performance:speaking?{tone:lab?'concern':'warm',weight:w,mouth,round:mouth*.16,accent:w*.14}:null};
  };
  const lookL=lab?filmVector(openTag,dramaHeadMark(b,1.53),filmPhase(t,first.start-.42,first.start+.36)):
    river?filmVector([-.62,-4.3,.2],dramaHeadMark(b,1.57),filmPhase(t,first.start-.82,first.start+.67)):
      staff?filmVector(dramaHeadMark(b,1.58),[-.12,.9,1.59],filmPhase(t,first.start-.27,first.start+.79)*.45):dramaHeadMark(b,1.56);
  const lookR=temple?filmVector([-1.88,8.62,1.34],dramaHeadMark(a,1.53),filmPhase(t,second.start-.4,second.start+.25)):
    dramaHeadMark(a,1.55);
  const actors=[make(left,a,lForm,lFace,lookL,lab?[{point:[openTag[0]+.076,openTag[1],openTag[2]+.06],
    weight:filmPhase(t,u+1.70,u+2.21)*(1-filmPhase(t,u+4.68,u+5.04))},null]:null,staff?.34:null),
    make(right,b,rForm,rFace,lookR,temple?[{point:[ribbon[0]+.09,ribbon[1]-.014,ribbon[2]+.057],weight:ribbonContact},null]:null,temple?2.94:null)];
  if(staff)for(const [i,y] of [5.13,6.10,5.81].entries()){
    const q=dramaPathSample([[u,-3.90+i*.28,y,.004],[u+6.15+i*.45,-.56+i*.96,y,.004,'stop'],
      [scene.end,-.56+i*.96,y,.004]],t,0);
    actors.push(make({id:'final-staff-'+i,name:'พนักงาน',role:'civilian'},q,
      {...DRAMA_PLOEN_FORM,face:i,hat:i===1?'bun':'plain',palette:dramaPalette(['#7d9387','#8a8295','#87968c'][i],'#68706b','#b7ac99')},
      DRAMA_PLOEN_FACE,dramaHeadMark(a,1.56)));
  }
  const shots=lab?[
    {end:u+2.89,eye:[-2.0,-.99,2.13],to:[-1.85,-.85,2.05],target:[.06,2.52,1.27],next:[.08,2.50,1.31],fov:49,label:'แล็บน้ำหอมเดิม · แม่หยิบป้ายชื่อสองใบ'},
    {end:first.start-.14,eye:[-.22,1.43,1.71],to:[-.15,1.51,1.66],target:[.03,2.44,.97],next:[.04,2.44,.98],fov:39,label:'ป้ายของมาลาไม่ถูกซ่อนไว้ในกล่องแล้ว'},
    {end:second.start-.14,eye:[-.20,1.36,1.71],to:[-.13,1.44,1.67],target:[1.08,2.62,1.51],next:[1.08,2.62,1.55],fov:41,label:'แม่ขอโทษที่เคยพูดให้ลูกอีกคนรู้สึกไม่พอ'},
    {end:scene.end,eye:[.28,1.38,1.73],to:[.21,1.46,1.68],target:[-1.11,2.34,1.51],next:[-1.11,2.34,1.55],fov:41,label:'ลดาขอให้แม่พูดกับมาลาเอง'}
  ]:river?[
    {end:u+3.08,eye:[-2.98,4.76,2.19],to:[-2.79,4.62,2.11],target:[-.08,1.60,1.21],next:[.09,1.64,1.26],fov:49,label:'เช้าริมน้ำ · ทั้งคู่ยืนห่างขอบตลิ่ง'},
    {end:second.start-.14,eye:[.39,3.91,1.72],to:[.32,3.78,1.68],target:[-.82,2.46,1.54],next:[-.82,2.46,1.57],fov:41,label:'ลดาขอบคุณคนที่ยื่นมือให้'},
    {end:scene.end,eye:[-.40,2.09,1.74],to:[-.33,2.19,1.70],target:[.98,3.22,1.52],next:[.98,3.22,1.55],fov:41,label:'ลุงเสริมให้เครดิตลดาที่คว้ามือไว้'}
  ]:staff?[
    {end:u+3.61,eye:[-2.45,-.79,2.12],to:[-2.32,-.67,2.06],target:[-.12,2.94,1.28],next:[.01,2.95,1.31],fov:48,label:'เช้าวันเปิดประชุม · พนักงานเดินเข้ามา'},
    {end:second.start-.15,eye:[1.41,1.41,1.74],to:[1.32,1.49,1.70],target:[-.38,2.49,1.51],next:[-.38,2.49,1.56],fov:41,label:'ลดาจะฟังคนที่ทำงานก่อนตัดสินใจ'},
    {end:scene.end,eye:[-.39,2.11,1.72],to:[-.28,2.20,1.69],target:[1.33,3.25,1.52],next:[1.33,3.25,1.55],fov:41,label:'เพลินเรียกเธอว่าคุณลดา'}
  ]:[
    {end:u+3.94,eye:[-2.90,3.53,2.24],to:[-2.75,3.71,2.17],target:[-1.74,7.87,1.28],next:[-1.71,7.88,1.31],fov:48,label:'ศาลาเดิม · ไม่มีรูปตั้งอยู่'},
    {end:first.start-.15,eye:[-.69,7.53,1.87],to:[-.76,7.63,1.82],target:[-1.65,8.24,1.10],next:[-1.65,8.24,1.11],fov:39,label:'ลดาคืนริบบิ้นและปล่อยให้โต๊ะว่าง'},
    {end:second.start-.15,eye:[-1.43,6.19,1.73],to:[-1.50,6.28,1.69],target:[-2.75,7.62,1.51],next:[-2.75,7.62,1.55],fov:41,label:'คนขายดอกไม้ถามว่าจะให้ตั้งรูปใครแทนไหม'},
    {end:scene.end,eye:[-2.13,6.35,1.72],to:[-2.01,6.43,1.69],target:[-.85,7.44,1.52],next:[-.85,7.44,1.56],fov:41,label:'ไม่ต้องค่ะ พวกเรายังไม่ตาย'}
  ];
  const i=Math.max(0,shots.findIndex((s,n)=>t<s.end||n===shots.length-1)),s=shots[i],q=filmPhase(t,i?shots[i-1].end:u,s.end);
  const camera={eye:filmVector(s.eye,s.to,q),target:filmVector(s.target,s.next,q),fov:s.fov,label:s.label,foregroundCast:[left.id,right.id]};
  const {board:unused,...frame}=board;
  return {...frame,setId:lab?'drama-perfume-archive':river?'drama-morning-bank':staff?'drama-staff-lounge':'drama-temple-empty',
    mood:'solemn',camera,actors,
    props:lab?[{id:'drama-twin-tag',name:'ป้ายมาลา',point:openTag,ochre:true},{id:'drama-twin-tag',name:'ป้ายลดา',point:tagOther}]:
      temple?[{id:'drama-empty-ribbon',name:'ริบบิ้นคืนศาลา',point:ribbon}]:[]};
}
