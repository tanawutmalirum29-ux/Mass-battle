'use strict';

// The first cut has its own small 3D set. Later beats still use the same
// complete timed storyboard, including established subtitle/voice keys.
const DRAMA_FUNERAL_CAST=[
  {id:'lada',name:'ลดา',role:'civilian',description:'พี่สาวฝาแฝด ผู้รอดชีวิตจากแม่น้ำ'},
  {id:'teera',name:'ธีรวัฒน์',role:'civilian',description:'สามีของลดาและคนรักของมาลา ผู้ร่วมจัดฉาก'},
  {id:'mala',name:'มาลา',role:'civilian',description:'น้องสาวที่จัดงานศพของตัวเองเพื่อสวมชื่อพี่'}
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
const DRAMA_FORMAL=[
  {face:0,garment:'wrap',hat:'braid',build:.92,age:'adult',trade:'guest',palette:dramaPalette('#93a7a9','#526972','#b9c5be')},
  {face:1,garment:'vest',build:1.04,age:'adult',trade:'guest',palette:dramaPalette('#33373e','#232632','#a8a6a4','#c79475')},
  {face:0,garment:'wrap',hat:'braid',build:.92,age:'adult',trade:'guest',palette:dramaPalette('#34323a','#292632','#a9a5a1')}
];
function dramaFuneralEpisode(story){
  return story.id==='still-alive-ep01'?{...story,illustratedShots:1,cast:DRAMA_FUNERAL_CAST}:story;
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
function dramaFuneralFrame(t,story){
  const board=plannedEpisodeFrame(t,story);
  if(!story.illustratedShots||board.shotIndex!==0||!story.id.startsWith('still-alive-'))return board;
  const {subtitle}=board;
  const floor=.013;
  const p=filmPathSample(DRAMA_LADA_PATH,t,Math.PI/2);
  const atTalk=(actor,pos,target,form,i)=>{
    const speaking=subtitle?.speaker===actor.name,turn=Math.atan2(target[1]-pos.y,target[0]-pos.x);
    const heading=pos.moving?pos.heading:filmAngle(pos.heading,turn,filmPhase(t,i===0?12.6:10.5,i===0?14.23:15.2));
    const draw={...actor,...pos,heading,scale:i===1?1.04:.98,villager:form,featured:true,facialGeometry:DRAMA_FACIAL_GEOMETRY[actor.id],
      action:pos.moving?'walk':speaking?'talk':'idle',costume:i===0?'hospital-gown':i===1?'formal-suit':'mourning-dress',actionTime:speaking?t-subtitle.start:pos.moving?t-pos.segmentStart:t,
      speaking,performance:speaking?undefined:null,lookAt:target,visible:i!==0||t>=3.38};
    return draw;
  };
  const stand=(x,y,heading)=>({x,y,z:floor,heading,moving:false,speed:0,travel:0,gaitCycles:0,stride:.85,segmentStart:0});
  const teera=stand(.63,7.20,-Math.PI/2),mala=stand(1.90,7.38,-Math.PI/2);
  const fromLada=[p.x,p.y,p.z+1.56];
  const cast=[
    atTalk(DRAMA_FUNERAL_CAST[0],p,[teera.x,teera.y,1.75],DRAMA_FORMAL[0],0),
    atTalk(DRAMA_FUNERAL_CAST[1],teera,fromLada,DRAMA_FORMAL[1],1),
    atTalk(DRAMA_FUNERAL_CAST[2],mala,fromLada,DRAMA_FORMAL[2],2)
  ];
  for(const side of [-1,1])for(let row=0;row<3;row++){
    const x=side*(row===1?3.74:2.92),y=[1.97,3.14,4.31][row];
    cast.push({id:'mourner-'+side+'-'+row,name:'แขกในงาน',role:'civilian',x,y,z:floor,heading:Math.PI/2,
      action:'sit',actionTime:t,featured:false,detail:0,scale:.91+(row%2)*.02,visible:true,
      lookAt:t>6+row*.55+(side>0?.35:0)?fromLada:[.4,7.2,1.57],
      villager:{face:(row+(side>0?1:0))%4,garment:row===1?'wrap':'plain',trade:'guest',build:.96,age:'adult',
        palette:dramaPalette(row===1?'#393741':'#37505a','#292c35','#7a8383',row===0?'#c99778':'#b78569')}});
  }
  const {board:unused,...frame}=board;
  return {...frame,setId:'drama-funeral',mood:'solemn',camera:dramaFuneralCamera(t,board.scene),actors:cast,
    openingTitle:t<4.1?'พิธีไว้อาลัย · มาลา':null,
    props:[{name:'รูปหน้าศาลาของมาลา',point:DRAMA_FUNERAL_MARKS.photo},{name:'โต๊ะบูชา',point:DRAMA_FUNERAL_MARKS.urn}]};
}
