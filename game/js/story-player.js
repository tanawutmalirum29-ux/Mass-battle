'use strict';

// Playback, presentation and Studio controls for the authored film. All story
// positions come from CinematicStory.sample(); rendering never advances time.
const STORY_ACTION_LABELS = Object.freeze({
  sit:'นั่งริมเกวียน', tap:'เคาะปากชาม', idle:'ยืนฟัง', talk:'พูดพร้อมท่ามือ', point:'ชี้ / ออกคำสั่ง', kneel:'คุกเข่าดูแล',
  work:'ลงมือทำงาน', shield:'ยกโล่ป้องกัน', bow:'คำนับ', wave:'โบกมือ',
  pickup:'ก้มยกถุงเสบียง', setdown:'วางถุงเสบียง', inspect:'ตรวจถังเสบียง', stow:'เก็บดาบและสะพายโล่', ready:'ถือดาบและโล่',
  walk:'เดิน', run:'วิ่ง', carry:'ประคอง / ถือของ', attack:'ปะทะ', pull:'ออกแรงดึง'
});
const STORY_EDIT_ACTIONS = ['idle','talk','point','kneel','work','shield','bow','wave','stow','ready'];
const storyPlayer = {
  story:STORY_FILM, film: new CinematicStory(), stage:null, frame:null, captions:true,
  frozenFrame:document.createElement('canvas'), frozenReady:false,
  score:true, camera:'scripted', actor:'queen', tab:0, panelOpen:false, referenceMode:false, shotDebug:true,
  cues:[], scoreNodes:new Set(), scoreBeat:-1, lastAudioTime:0, knockSchedule:null,
  lastPaint:NaN, lastUpdate:-Infinity, fps:60, rendered:0, elapsed:0,
  fallback:false, forcePaint:true, lastSubtitle:'', lastScene:-1, footContacts:new Map(), footSet:null
};
const storyTimeLabel = time => {
  const seconds=Math.max(0,Math.floor(Number(time)||0));
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
};
const storyPreciseTime = time => storyTimeLabel(time)+'.'+String(Math.floor((Math.max(0,time)+1e-7)*1000)%1000).padStart(3,'0');
function stepStoryFrame(direction) {
  if(!canJumpStoryPlayback())return;
  const [minimum,maximum]=storyJumpBounds(),time=storyPlayer.film.time;
  const frame=direction<0?Math.ceil(time*30-1e-7)-1:Math.floor(time*30+1e-7)+1;
  seekStoryFilm(Math.max(minimum,Math.min(maximum,frame/30)));
}
function storyNextEpisode() {
  return seriesForStory(storyPlayer.story)?.episodes.find(entry=>entry.story.episode===storyPlayer.story.episode+1);
}
const storyActorsForDirection = () => [...storyPlayer.story.cast,...(storyPlayer.story.supportingCast || [])];
const storyCast = id => storyPlayer.story.cast.find(actor=>actor.id===id) || storyPlayer.story.supportingCast?.find(actor=>actor.id===id);
const isGearCue = action => action==='stow' || action==='ready';
function storyActionIsProtected(actor) {
  return !!actor && (actor.moving || Math.abs(Number(actor.speed)||0)>.03 ||
    actor.treating || actor.contacts || actor.support || actor.heldItem || actor.handWith || ['walk','run','carry','pull','attack','pickup','setdown','tap','sit'].includes(actor.action));
}
function storyCueAllowed(actor,action) {
  if(!actor)return false;
  if(isGearCue(action))return !!actor.gear && !actor.contacts && !actor.support && !actor.heldItem && !['attack','pull','work','kneel','inspect'].includes(actor.action);
  return !storyActionIsProtected(actor);
}
function storyFilmStatus() {
  const film=storyPlayer.film, shot=film.shots[film.shotIndex];
  const ready=storyVideo.active?'เตรียมชุดฉากแล้ว':storyPlayer.referenceMode?'เตรียมฉากแล้ว':'เตรียมเรื่องแล้ว';
  return (storyPlaybackEnded()?(storyVideo.active?'จบชุดฉาก':storyPlayer.referenceMode?'จบฉาก':'จบตอน'):recordingPrepared?ready+' · รอเริ่มบันทึก':running?'กำลังฉาย':started?'หยุดพัก':'พร้อมฉาย')+
    ' · ฉาก '+(film.shotIndex+1)+' / '+storyPlayer.film.shots.length+' · '+shot.label;
}
function storyToast(message) {
  const output=$('storyNotice');
  if(output)output.textContent=message;
  notify(message);
}
function resetStoryFilm() {
  if(storyVideo.local)return;
  cancelArmyEdit();
  recordingPrepared=false;
  running=false;started=false;intro=null;acc=0;last=0;resultElapsed=0;
  const film=storyPlayer.film;
  film.seek(storyVideo.active?storyVideoFirstTime():storyPlayer.referenceMode?film.shots[film.shotIndex].start:0);
  storyPlayer.lastScene=-1;storyPlayer.lastPaint=NaN;storyPlayer.forcePaint=true;
  storyPlayer.lastAudioTime=film.time;storyPlayer.scoreBeat=-1;
  storyPlayer.footContacts.clear();
  storyVoice.stop();stopStoryScore();battleAudio.reset(seed);
  setCaptureClean(false);
  brush=gesture=null;pointers.clear();keys.clear();
  updateStoryControls();renderStoryFilm();
}
function seekStoryFilm(value,preserveTake=false,keepPlaying=false) {
  if(storyVideo.local)return;
  if(!Number.isFinite(Number(value)))throw Error('เวลาไม่ถูกต้อง');
  const previousShot=storyPlayer.film.shotIndex,resume=keepPlaying&&running;
  if(preserveTake)storyVideoResetProgress();else storyVideoEndTake();
  running=false;recordingPrepared=false;intro=null;acc=0;last=0;
  storyPlayer.film.seek(Math.max(0,Math.min(storyPlayer.story.duration,Number(value))));
  running=resume&&!storyPlaybackEnded();
  started=running||storyPlayer.film.time>0;
  storyVoice.stop();stopStoryScore();battleAudio.reset(seed);
  storyPlayer.scoreBeat=-1;storyPlayer.lastAudioTime=storyPlayer.film.time;
  storyPlayer.footContacts.clear();
  storyPlayer.forcePaint=true;
  updateStoryControls();renderStoryFilm();
  if(running)updateStoryAudio();
  if(storyPlayer.referenceMode && previousShot!==storyPlayer.film.shotIndex)refreshStudioControls();
}
function chooseStoryScene(index) {
  if(storyVideo.local)return;
  const number=Number(index),shot=storyPlayer.film.shots[number];
  if(!Number.isInteger(number)||!shot)throw Error('ไม่มีฉากนี้');
  seekStoryFilm(shot.start);
  storyToast('เลือกฉาก '+(number+1)+' · '+shot.label);
}
function moveStoryShot(offset) {
  chooseStoryScene(Math.max(0,Math.min(storyPlayer.film.shots.length-1,storyPlayer.film.shotIndex+offset)));
}
function storyDirectionFrame(base=storyPlayer.film.sample()) {
  if(base.board)return base;
  const frame={...base,camera:{...base.camera,eye:[...base.camera.eye],target:[...base.camera.target]},
    actors:base.actors.map(actor=>({...actor}))};
  for(const cue of storyPlayer.cues){
    if(frame.time<cue.start||frame.time>=cue.start+cue.duration)continue;
    const actor=frame.actors.find(item=>item.id===cue.actor);
    // A gesture never overrides a locomotion track or a prop interaction.
    if(!storyCueAllowed(actor,cue.action))continue;
    if(isGearCue(cue.action)||(cue.action==='shield'&&actor.gear)){
      const weight=filmEase(filmClamp(Math.min(frame.time-cue.start,cue.start+cue.duration-frame.time)/Math.min(1.2,cue.duration/2),0,1));
      const target=cue.action==='stow'?0:1;
      actor.gear={sword:filmMix(actor.gear.sword,target,weight),shield:filmMix(actor.gear.shield,target,weight)};
      if(isGearCue(cue.action))continue;
    }
    actor.previousAction=actor.action;actor.previousActionTime=Math.max(0,actor.actionTime-(frame.time-cue.start));
    actor.action=cue.action;actor.actionTime=frame.time-cue.start;
    if(cue.action==='talk'&&!actor.speaking)actor.performance=undefined;
  }
  if(storyPlayer.camera==='overview') {
    frame.camera={eye:[126,-146,124],target:[0,28,4],fov:49,label:'มุมกว้างเมืองและประตู'};
  } else if(storyPlayer.camera==='follow') {
    const actor=frame.actors.find(item=>item.id===storyPlayer.actor);
    if(actor) {
      const byGate=Math.abs(actor.x)<12&&Math.abs(actor.y+28)<12;
      let eye=byGate?[actor.x*.25,actor.y>-28?actor.y+8:actor.y-8,(actor.z||0)+5.2]
        :[actor.x+5.5,actor.y-8,(actor.z||0)+4.5];
      // Follow cameras enter the same real rooms as their actors. Exterior
      // offsets would put a palace wall or the ward's roof between them.
      if(Math.abs(actor.x)<9.8&&actor.y>18.5&&actor.y<34) {
        eye=[filmClamp(actor.x+4.2,-8.5,8.5),Math.max(19.3,actor.y-5.7),3.3];
      } else if(actor.x>14.9&&actor.x<29.1&&actor.y>3.35&&actor.y<10.1) {
        eye=[filmClamp(actor.x+3.5,16,27.8),4.25,2.75];
      } else if(frame.setId==='city'&&frame.season.set==='workshop'){
        eye=[filmClamp(actor.x+3.1,27.2,36.8),-21.1,2.65];
      }
      frame.camera={eye,
        target:[actor.x,actor.y,(actor.z||0)+1.3],fov:46,label:'ติดตาม '+(storyCast(actor.id)?.name||actor.name)};
    }
  }
  return frame;
}

// The scene monitor is DOM/SDK data only. It never participates in canvas
// drawing or capture. Sample the same camera at the current time so a paused
// seek, a prepared take and a live cut all describe the picture immediately.
let storyInspectorCache=null,storyInspectorSolids=null,storyInspectorDistrictSolids=null;
function storySceneSolids(district=false) {
  const cached=district?storyInspectorDistrictSolids:storyInspectorSolids;
  if(cached)return cached;
  const solids=district?storySceneSolids().slice():[];
  const build=district?buildGateCityDistrict:buildStorySet;
  build({
    box(x,y,z,width,depth,height,colour,angle=0) {
      // Keep substantial walls, house bodies and ceilings. Tiny trim and
      // floor layers are irrelevant to the two body visibility probes.
      if(Math.min(width,depth)<(district ? .18 : .3)||height<.12||Math.max(width,depth,height)<2)return;
      solids.push({x,y,z,width:width/2,depth:depth/2,height,c:Math.cos(angle),s:Math.sin(angle)});
    },
    cylinder(from,to,radius) {
      if(radius<1||to[2]-from[2]<3||Math.hypot(to[0]-from[0],to[1]-from[1])>.01)return;
      solids.push({x:from[0],y:from[1],z:from[2],radius:radius*.95,height:to[2]-from[2]});
    },quad(){},tri(){},ellipsoid(){}
  });
  if(district)storyInspectorDistrictSolids=solids;else storyInspectorSolids=solids;
  return solids;
}
function storyPointBlocked(from,to,solids) {
  return solids.some(box=>{
    if(box.radius){
      const x=from[0]-box.x,y=from[1]-box.y,dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2];
      const a=dx*dx+dy*dy,b=2*(x*dx+y*dy),c=x*x+y*y-box.radius*box.radius;
      let enter=.0001,exit=.9999;
      if(a<1e-8){if(c>0)return false;}
      else {
        const discriminant=b*b-4*a*c;if(discriminant<0)return false;
        const root=Math.sqrt(discriminant);enter=Math.max(enter,(-b-root)/(2*a));exit=Math.min(exit,(-b+root)/(2*a));
      }
      if(Math.abs(dz)<1e-8){if(from[2]<box.z||from[2]>box.z+box.height)return false;}
      else {
        const low=(box.z-from[2])/dz,high=(box.z+box.height-from[2])/dz;
        enter=Math.max(enter,Math.min(low,high));exit=Math.min(exit,Math.max(low,high));
      }
      return enter<=exit;
    }
    const local=point=>{
      const x=point[0]-box.x,y=point[1]-box.y;
      return [x*box.c+y*box.s,-x*box.s+y*box.c,point[2]-box.z];
    };
    const a=local(from),b=local(to),lo=[-box.width,-box.depth,0],hi=[box.width,box.depth,box.height];
    let enter=.0001,exit=.9999;
    for(let i=0;i<3;i++){
      const delta=b[i]-a[i];
      if(Math.abs(delta)<1e-8){if(a[i]<lo[i]||a[i]>hi[i])return false;continue;}
      let p=(lo[i]-a[i])/delta,q=(hi[i]-a[i])/delta;
      if(p>q)[p,q]=[q,p];
      enter=Math.max(enter,p);exit=Math.min(exit,q);
      if(enter>exit)return false;
    }
    return true;
  });
}
function storyCameraVisibility(frame,width,height) {
  const aspect=width/height,fov=Math.max(24,Math.min(78,frame.camera.fov||46));
  const safeFov=aspect<1?Math.min(102,2*Math.atan(Math.tan(fov*Math.PI/360)*1.35/aspect)*180/Math.PI):fov;
  const matrix=storyStageMultiply(storyStagePerspective(aspect,safeFov),storyStageLookAt(frame.camera.eye,frame.camera.target));
  const solids=!frame.setId||frame.setId==='city'?storySceneSolids(frame.setId==='city'):[];
  return (point,scale=1)=>{
    const [x,y,z]=point,w=matrix[3]*x+matrix[7]*y+matrix[11]*z+matrix[15];
    if(w<=.12)return false;
    const px=(matrix[0]*x+matrix[4]*y+matrix[8]*z+matrix[12])/w;
    const py=(matrix[1]*x+matrix[5]*y+matrix[9]*z+matrix[13])/w;
    if(Math.abs(px)>1.04||Math.abs(py)>.94||scale/(Math.tan(safeFov*Math.PI/360)*w)<.006)return false;
    return !storyPointBlocked(frame.camera.eye,point,solids);
  };
}
function storyActorActivity(actor) {
  if(actor.speaking)return actor.moving?'เดินพูด':'พูด';
  if(actor.action==='pickup'||actor.action==='setdown')return STORY_ACTION_LABELS[actor.action];
  if(actor.support)return actor.support.patient?'ลงน้ำหนักบนแขนคนพยุง':'พยุงคนเจ็บ';
  if(actor.handWith&&actor.moving)return 'เดินจับมือ'+(storyCast(actor.handWith)?.name||'คนข้าง ๆ');
  if(actor.bandaged&&actor.moving)return 'เดินกะเผลก';
  if(actor.heldItem)return (actor.moving?'ขน':'ถือ')+(actor.heldItem==='sack'?'ถุงเสบียง':actor.heldItem==='box'?'กล่อง':'ของ');
  if(actor.action==='kneel')return actor.role==='healer'?'คุกเข่ารักษาคนเจ็บ':'คุกเข่า';
  if(actor.action==='shield')return actor.moving?'เดินคุ้มกันด้วยโล่':'ตั้งแนวโล่';
  if(actor.action==='idle')return 'ยืนพัก / ฟัง';
  if(actor.action==='walk')return actor.formation?'เดินในแนวทหาร':'เดิน';
  return STORY_ACTION_LABELS[actor.action]||actor.action;
}
function storyCompactList(parts,limit=235) {
  const kept=[];
  for(let i=0;i<parts.length;i++){
    const remaining=parts.length-i,suffix=remaining>0?' · อีก '+remaining+' รายการ':'';
    if([...kept,parts[i]].join(' · ').length+(i<parts.length-1?suffix.length:0)>limit)
      return kept.join(' · ')+suffix;
    kept.push(parts[i]);
  }
  return kept.join(' · ');
}
function storyShotInspector() {
  const cueKey=storyPlayer.cues.map(cue=>[cue.actor,cue.action,cue.start,cue.duration].join(':')).join('|');
  const key=[storyPlayer.story.id,storyPlayer.film.time,storyPlayer.camera,storyPlayer.actor,canvas.width,canvas.height,cueKey].join('|');
  if(storyInspectorCache?.key===key)return storyInspectorCache;
  const frame=storyDirectionFrame(),shot=frame.shot;
  const timing='ผ่าน '+shot.elapsed.toFixed(1)+' / '+shot.duration.toFixed(1)+' วิ · เหลือ '+shot.remaining.toFixed(1)+' วิ · '+storyTimeLabel(shot.start)+'–'+storyTimeLabel(shot.end);
  const position='ฉาก '+shot.number+' / '+shot.total;
  if(frame.board){
    const {location,description}=frame.board;
    storyInspectorCache={key,shot,position,timing,label:shot.label,cast:'ฉากดำ',activity:description,context:location,
      castDetail:description,performers:'',background:'',props:location,visibleIds:[]};
    return storyInspectorCache;
  }
  const seen=storyCameraVisibility(frame,canvas.width,canvas.height);
  const visible=frame.actors.filter(actor=>actor.visible!==false&&[1.15,1.8].some(height=>
    seen([actor.x,actor.y,(actor.z||0)+height*(actor.scale||1)],actor.scale||1)));
  const focalDistance=Math.hypot(...frame.camera.eye.map((v,i)=>v-frame.camera.target[i]));
  // Name the principal actors near the camera's subject. Figures far behind
  // them are grouped as background, even when a wide lens can still see them.
  const main=visible.filter(actor=>storyCast(actor.id)&&focalDistance<75&&
    Math.hypot(actor.x-frame.camera.eye[0],actor.y-frame.camera.eye[1],(actor.z||0)+1-frame.camera.eye[2])<Math.max(18,focalDistance*1.8));
  const background=new Map();
  for(const actor of visible.filter(actor=>!main.includes(actor))){
    const name=actor.id.startsWith('town-')?'ชาวตลาด':actor.id.startsWith('district-')||actor.id.startsWith('promenade-')?'ชาวย่านพักอาศัย':
      ['soldier','guard','commander','scout'].includes(actor.role)?'ทหารอรุณนคร':actor.role.startsWith('enemy')?'ทหารเหนือ':
      actor.id.startsWith('porter-')?'คนขนเสบียง':storyCast(actor.id)?'คนด้านหลัง':'ชาวเมือง';
    if(!background.has(name))background.set(name,{count:0,actions:new Map()});
    const group=background.get(name),action=storyActorActivity(actor);
    group.count++;group.actions.set(action,(group.actions.get(action)||0)+1);
  }
  const extras=[...background].map(([name,group])=>name+' '+group.count+' คน');
  const extrasActions=[...background].map(([name,group])=>name+': '+[...group.actions].map(([action,count])=>action+' '+count).join(', '));
  const props=[];
  const add=(name,point)=>{if(seen(point,2))props.push(name);};
  if(frame.cart?.visible)add(frame.cart.broken?'เกวียนครอบครัวติดร่อง':'เกวียนครอบครัว',[frame.cart.x,frame.cart.y,(frame.cart.z||0)+1.2]);
  if(frame.supplyCart?.visible)add('เกวียนเสบียง',[frame.supplyCart.x,frame.supplyCart.y,(frame.supplyCart.z||0)+1.2]);
  for(const prop of frame.props||[])if(!props.includes(prop.name))add(prop.name,prop.point);
  if(!frame.setId||frame.setId==='city'){
    add(frame.gateOpen===0?'ประตูปิด':frame.gateOpen===1?'ประตูเปิด':'ประตูกำลังขยับ',[0,-28,4]);
    add('สะพานข้ามคูเมือง',[0,-38,.6]);
    add('ท้องพระโรง',[0,29,3]);
    add('เตียงในหอผู้ป่วย',[24.1,7.3,1.1]);
    add('ถังเสบียงค่ายเหนือ',[-3.2,-85.9,.9]);
  if(focalDistance>75)props.unshift('ย่านเมืองและกำแพงชั้นนอก');
  }
  const shortNames={king:'ราชา',queen:'ราชินี',enemyCommander:'แม่ทัพคราม',woundedEnemy:'ทหารบาดเจ็บ',commander:'แม่ทัพศรัณย์','store-guard':'ทหารคลัง'};
  const mainActions=main.map(actor=>(shortNames[actor.id]||actor.name)+': '+storyActorActivity(actor));
  const castParts=[...main.map(actor=>actor.name),...extras],activityParts=main.length?mainActions:extrasActions;
  const contextParts=[...props,...(main.length?extrasActions:[])];
  const cast=storyCompactList(castParts)||'ไม่มีคนอยู่ในกรอบกล้อง';
  const activity=storyCompactList(activityParts)||'ภาพสถานที่';
  const context=storyCompactList(contextParts)||'ดูองค์ประกอบตามมุมกล้องปัจจุบัน';
  storyInspectorCache={key,shot,visibleIds:visible.map(actor=>actor.id),
    position,timing,
    label:storyPlayer.camera==='scripted'?shot.label:frame.camera.label+' · ฉากตามบท: '+shot.label,
    cast,activity,context,castDetail:castParts.join(' · ')||cast,performers:mainActions.join(' · '),
    background:extrasActions.join(' · '),props:props.join(' · ')};
  return storyInspectorCache;
}

const storyWords = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('th',{granularity:'word'}) : null;
const storyGraphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('th',{granularity:'grapheme'}) : null;
function storyClusters(text,segmenter=storyGraphemes){
  // Preserve combining marks even on older WebKit without Intl.Segmenter.
  return segmenter ? [...segmenter.segment(text)].map(v=>v.segment)
    : (text.match(/\P{M}\p{M}*|\p{M}+/gu)||[]);
}
function storyWrapText(context,text,maxWidth) {
  // Shape complete Thai words; split an oversized word only at a grapheme
  // boundary. Never detach vowel/tone marks or insert spaces inside a word.
  const words=storyWords ? [...storyWords.segment(text)].map(v=>v.segment) : storyClusters(text);
  const lines=[];let line='';
  const push=()=>{if(line.trim())lines.push(line.trim());line='';};
  const append=segment=>{
    if(line&&context.measureText(line+segment).width>maxWidth)push();
    line+=line?segment:segment.trimStart();
  };
  for(const word of words){
    if(context.measureText(word).width>maxWidth){
      if(line)push();
      for(const cluster of storyClusters(word))append(cluster);
    }else append(word);
  }
  push();
  return lines;
}
function storyWrapCaption(context,text,maxWidth){
  const lines=storyWrapText(context,text,maxWidth);
  if(!storyWords||lines.length!==2||context.measureText(lines[1]).width>=maxWidth*.28)return lines;
  // Don't leave a short Thai word stranded below the main caption.
  // Keep the same font and line count; prefer a phrase boundary when possible.
  const full=text.trim();
  let best=lines,bestScore=Infinity;
  for(const {index} of storyWords.segment(full)){
    if(!index)continue;
    const first=full.slice(0,index).trimEnd(),last=full.slice(index).trimStart();
    if(!first||!last)continue;
    const a=context.measureText(first).width,b=context.measureText(last).width;
    if(Math.min(a,b)<maxWidth*.28||Math.max(a,b)>maxWidth)continue;
    const score=Math.abs(a-b)+(/\s/u.test(full[index-1])||/\s/u.test(full[index])?0:maxWidth*.34);
    if(score<bestScore){best=[first,last];bestScore=score;}
  }
  return best;
}
// Canvas text shaping uses the embedded Thai face at its actual weight. Use
// measured ink extents (including marks), rather than a guessed top baseline.
function storyCaptionInk(context,lines,size){
  let ascent=size*.80,descent=size*.24;
  for(const line of lines){
    const m=context.measureText(line);
    if(Number.isFinite(m.actualBoundingBoxAscent))ascent=Math.max(ascent,m.actualBoundingBoxAscent);
    if(Number.isFinite(m.actualBoundingBoxDescent))descent=Math.max(descent,m.actualBoundingBoxDescent);
  }
  return {ascent:Math.ceil(ascent),descent:Math.ceil(descent)};
}
function drawStoryboardCard(g,frame,w,h) {
  g.save();g.setTransform(1,0,0,1,0,0);
  g.globalAlpha=1;g.fillStyle='#000';g.fillRect(0,0,w,h);
  const font=Math.min(w*.049,h*.047),maxWidth=w*.80,lineH=font*1.66;
  const face='px "Story Thai", system-ui, sans-serif';
  g.textAlign='center';g.textBaseline='middle';
  g.font='500 '+font+face;
  const lines=storyWrapText(g,frame.board.description,maxWidth);
  const top=h*.43-(lines.length-1)*lineH/2;
  g.font='500 '+font*.72+face;g.fillStyle='#dfc394';
  g.fillText(frame.board.location,w/2,top-lineH*1.3,maxWidth);
  g.font='500 '+font+face;g.fillStyle='#f2eee6';
  lines.forEach((line,i)=>g.fillText(line,w/2,top+i*lineH,maxWidth));
  g.restore();
}
function drawStoryCaptions(frame,w,h,g=ctx,story=storyPlayer.story,captions=storyPlayer.captions) {
  const tall=h>w;
  const safe=Math.max(22,w*.05),scale=Math.min(w/1280,h/720);
  g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.direction='ltr';
  // Cinematic safe areas stay on the capture canvas, so Studio records them.
  const topBar=tall?h*.035:h*.052, bottomBar=tall?h*.035:h*.052;
  if(!frame.board){
    g.fillStyle='#070d11';g.fillRect(0,0,w,topBar);g.fillRect(0,h-bottomBar,w,bottomBar);
  }
  const ending=frame.time>=story.duration-4;
  if(!frame.board&&!frame.setId&&(frame.time<5||ending)) {
    const opacity=ending?1:Math.min(1,(5-frame.time)/1.2);
    g.globalAlpha=opacity;
    const gradient=g.createLinearGradient(0,0,0,h);
    gradient.addColorStop(0,'#08141a00');gradient.addColorStop(.45,'#08141a20');gradient.addColorStop(1,'#08141ab5');
    g.fillStyle=gradient;g.fillRect(0,0,w,h);
    const titleFont=tall?w*.084:Math.min(w*.075,72*scale);
    const titleScale=tall?w/850:scale;
    g.textAlign='left';g.textBaseline='middle';
    const centerLine=(line,y,max)=>{
      const width=Math.min(max,g.measureText(line).width);
      g.fillText(line,(w-width)/2,y,max);
    };
    g.fillStyle='#f0cf8c';g.font='500 '+Math.max(14,17*titleScale)+'px "Story Thai", system-ui, sans-serif';
    centerLine(ending?'จบตอนที่ '+story.episode:story.titleCard.byline,h*.62-titleFont*.96,w*.86);
    g.fillStyle='#fff0d2';g.shadowColor='#07121c';g.shadowBlur=18*scale;
    g.font='700 '+titleFont+'px "Story Thai", system-ui, sans-serif';
    centerLine(story.title,h*.62,w*.88);
    g.shadowBlur=0;g.font='400 '+Math.max(15,20*titleScale)+'px "Story Thai", system-ui, sans-serif';
    g.fillStyle='#ece4d3';
    centerLine(ending?story.titleCard.ending:story.titleCard.objectives,h*.62+titleFont*.96,w*.85);
    g.globalAlpha=1;
  }
  if(frame.openingTitle){
    const font=Math.max(17,Math.min(w*.055,h*.052));
    g.textAlign='center';g.textBaseline='middle';
    g.font='650 '+font+'px "Story Thai", system-ui, sans-serif';
    const panel=Math.min(w*.83,g.measureText(frame.openingTitle).width+2.4*font);
    g.fillStyle='#11171bee';g.beginPath();g.roundRect((w-panel)/2,h*.77-font*.83,panel,font*1.66,6);g.fill();
    g.fillStyle='#f0dfbc';g.fillText(frame.openingTitle,w/2,h*.77,panel-font);
  }
  if(frame.board&&ending){
    const next=seriesForStory(story).episodes.find(entry=>entry.story.episode===story.episode+1)?.story;
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#dfc394';
    g.font='500 '+Math.min(w*.044,h*.038)+'px "Story Thai", system-ui, sans-serif';
    g.fillText(next?'ตอนต่อไป · '+next.title:'จบเรื่อง · '+story.series,w/2,h*.78,w*.84);
  }
  if(frame.setId==='city'&&frame.locationCard){
    const size=Math.max(14,Math.min(w*.043,h*.032));
    g.font='500 '+size+'px "Story Thai", system-ui, sans-serif';g.textAlign='left';g.textBaseline='middle';
    const label=frame.locationCard.text,left=safe,top=topBar+size*.5;
    const width=Math.min(w-safe*2,g.measureText(label).width+size*1.35);
    g.fillStyle='#14202ae6';g.fillRect(left,top,width,size*1.9);
    g.fillStyle='#f2dfbd';g.fillText(label,left+size*.65,top+size,width-size*1.3);
  }
  const caption=frame.subtitle||frame.narration;
  if(captions && caption && !frame.finished) {
    const text=caption.text;
    let font=Math.round(tall?w*.047:Math.max(22,Math.min(w*.035,h*.049)));
    const boxWidth=Math.min(w-safe*2,tall?w:w*.80);
    let padding,maxWidth,lines;
    do {
      g.font='500 '+font+'px "Story Thai", system-ui, sans-serif';
      padding=font*.95;maxWidth=boxWidth-2*padding;
      lines=storyWrapCaption(g,text,maxWidth);
      if(lines.length<=(tall?3:2)||font<=17)break;
      font--;
    }while(true);
    const name=(story===storyPlayer.story?storyCast(caption.speaker):(story.cast?.find(a=>a.id===caption.speaker)||story.supportingCast?.find(a=>a.id===caption.speaker)))?.name||caption.speaker;
    g.textAlign='left';g.textBaseline='alphabetic';
    const bodyInk=storyCaptionInk(g,lines,font);
    const nameFont=Math.round(font*.68);
    g.font='650 '+nameFont+'px "Story Thai", system-ui, sans-serif';
    const nameInk=storyCaptionInk(g,[name],nameFont);
    const topPad=font*.28,bottomPad=font*.30,gap=font*.15;
    const lineH=Math.max(font*1.35,bodyInk.ascent+bodyInk.descent+font*.16);
    const boxH=Math.ceil(topPad+nameInk.ascent+nameInk.descent+gap+
      bodyInk.ascent+bodyInk.descent+(Math.max(1,lines.length)-1)*lineH+bottomPad);
    const y=h-bottomBar-Math.max(12,h*.025)-boxH,x=(w-boxWidth)/2;
    g.fillStyle='#09131cec';g.beginPath();g.roundRect(x,y,boxWidth,boxH,Math.max(6,9*scale));g.fill();
    const nameY=y+topPad+nameInk.ascent;
    g.fillStyle='#dfbd79';g.fillRect(x+font*.58,y+topPad,3*scale,nameInk.ascent+nameInk.descent);
    g.fillText(name,x+padding,nameY,maxWidth);
    g.font='500 '+font+'px "Story Thai", system-ui, sans-serif';g.fillStyle='#fff7e9';
    const firstY=nameY+nameInk.descent+gap+bodyInk.ascent;
    lines.forEach((line,index)=>g.fillText(line,x+padding,firstY+index*lineH,maxWidth));
  }
  g.restore();
}

function drawStoryFallback(g,frame,w,h) {
  // The software renderer uses the same complete meshes and camera whenever
  // available. Devices without WebGL still receive the same scene and actors.
  if(typeof drawStorySoftware==='function') { drawStorySoftware(g,frame,w,h);return; }
  g.fillStyle='#183239';g.fillRect(0,0,w,h);
  g.save();g.translate(w/2,h*.47);
  const sc=Math.min(w/130,h/165),p=(x,y,z=0)=>[(x-y*.45)*sc,(x*.12+y*.42-z)*sc];
  const house=(x,y,sx,sy,z,col)=>{
    const q=[[x-sx/2,y-sy/2],[x+sx/2,y-sy/2],[x+sx/2,y+sy/2],[x-sx/2,y+sy/2]];
    const face=(points,color)=>{g.fillStyle=color;g.beginPath();points.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.closePath();g.fill();};
    face([...q.map(a=>p(...a,0))],'#1a2428');
    face([p(...q[0]),p(...q[1]),p(...q[1],z),p(...q[0],z)],col);
    face([p(...q[1]),p(...q[2]),p(...q[2],z),p(...q[1],z)],'#626d66');
    face(q.map(a=>p(...a,z)),'#ccb38c');
  };
  g.fillStyle='#7c8b68';g.beginPath();[[-48,-32],[48,-32],[48,48],[-48,48]].forEach(([x,y],i)=>{const q=p(x,y);i?g.lineTo(...q):g.moveTo(...q);});g.closePath();g.fill();
  house(0,27,27,15,12,'#c3b699');house(-14,27,6,10,19,'#9c9a83');house(14,27,6,10,19,'#9c9a83');
  for(const y of [-12,4,20])for(const x of [-31,29])house(x,y,12,10,5,'#b2946a');
  house(-25,-28,38,2.3,7,'#91917b');house(25,-28,38,2.3,7,'#91917b');
  house(-9,-28,6,7,11,'#b5ac90');house(9,-28,6,7,11,'#b5ac90');
  for(const actor of [...frame.actors].sort((a,b)=>a.y-b.y)) {
    if(actor.visible===false)continue;
    const [x,y]=p(actor.x,actor.y,actor.z||0),r=Math.max(3,sc*.62);
    g.fillStyle=['king','queen'].includes(actor.role)?'#efd290':actor.role?.includes('enemy')?'#b76b58':'#77a4ae';
    g.beginPath();g.ellipse(x,y-r*1.6,r,r*1.8,0,0,TAU);g.fill();g.fillStyle='#e4ba91';g.beginPath();g.arc(x,y-r*3.3,r*.68,0,TAU);g.fill();
  }
  g.restore();
}
function drawFilmPicture(frame,target,w,h) {
  if(frame.board){drawStoryboardCard(target,frame,w,h);return;}
  if(!storyPlayer.stage) {
    try { storyPlayer.stage=createStoryStage(); }
    catch(error){storyPlayer.fallback=true;storyPlayer.stage={ready:false,render:()=>false};storyToast('แสดงภาพสำรอง · อุปกรณ์นี้เปิดกราฟิกสามมิติไม่ได้');}
  }
  let drawn=false;
  try { drawn=storyPlayer.stage.render(frame,w,h,low?'low':'high'); }
  catch(error){storyPlayer.fallback=true;storyToast('กราฟิกสามมิติหยุดทำงาน · กำลังใช้ภาพสำรอง');}
  if(drawn&&storyPlayer.stage.ready!==false){target.drawImage(storyPlayer.stage.canvas,0,0,w,h);storyPlayer.fallback=false;}
  else {drawStoryFallback(target,frame,w,h);storyPlayer.fallback=true;}
}

function renderStoryFilm(base) {
  if(!filmMode)return;
  const perf=globalThis.massPerf, timelineStart=perf?.stamp();
  const frame=storyDirectionFrame(base),cut=storyPlayer.frame?.shotIndex!==frame.shotIndex;storyPlayer.frame=frame;
  perf?.mark('timeline',timelineStart);
  const w=canvas.width,h=canvas.height;
  ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
  const pictureStart=perf?.stamp();drawFilmPicture(frame,ctx,w,h);perf?.mark('render',pictureStart);
  perf?.count(frame.board?'storyBoard':storyPlayer.fallback?'storyCanvas':'storyWebGL');
  const captionStart=perf?.stamp();drawStoryCaptions(frame,w,h);
  if(storyReferenceVisible())drawStoryReference(ctx,storyPlayer.story,frame);
  perf?.mark('captions',captionStart);
  const copyStart=perf?.stamp(),frozen=storyPlayer.frozenFrame;
  if(frozen.width!==w||frozen.height!==h){frozen.width=w;frozen.height=h;}
  frozen.getContext('2d',{alpha:false}).drawImage(canvas,0,0);
  perf?.mark('frameCopy',copyStart);
  storyPlayer.frozenReady=true;
  storyPlayer.lastPaint=storyPlayer.film.time;storyPlayer.forcePaint=false;
  if(cut)updateStoryControls();
}

function stopStoryScore() {
  for(const node of storyPlayer.scoreNodes)try{node.stop();}catch{}
  storyPlayer.scoreNodes.clear();
  storyPlayer.knockSchedule=null;
}
function storyTone(frequency,seconds,level,delay=0,wave='sine',pan=0,collection=null) {
  const context=battleAudio.context;
  if(!context||context.state!=='running'||!battleAudio.mix||document.hidden)return;
  const osc=context.createOscillator(),gain=context.createGain(),at=context.currentTime+delay;
  osc.type=wave;osc.frequency.value=frequency;
  gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(level,at+.04);
  gain.gain.exponentialRampToValueAtTime(.0001,at+seconds);
  osc.connect(gain);
  const panner=pan&&context.createStereoPanner?context.createStereoPanner():null;
  if(panner){panner.pan.value=pan;gain.connect(panner);panner.connect(battleAudio.mix);}
  else gain.connect(battleAudio.mix);
  storyPlayer.scoreNodes.add(osc);collection?.add(osc);
  osc.onended=()=>{storyPlayer.scoreNodes.delete(osc);collection?.delete(osc);osc.disconnect();gain.disconnect();panner?.disconnect();};
  osc.start(at);osc.stop(at+seconds+.02);
}
const STORY_SOUND_CUES=[
  {at:36,type:'bell'},{at:174,type:'clash'},{at:181,type:'clash'},{at:202,type:'clash'},{at:FILM_GATE_LATCH,type:'gate'},
  ...FILM_BOWL_KNOCKS.map(at=>({at,type:'bowl'})),...FILM_ANSWER_KNOCKS.map(at=>({at,type:'answer'}))
];
// A render frame may arrive after two closely spaced authored knocks.
// Schedule short, cancellable Web Audio starts against the playback clock
// rather than triggering both when the expensive Canvas paint finishes.
function playStoryKnock(cue,delay=0,nodes=null) {
  const near=cue.type==='bowl',pan=near?0:.46;
  storyTone(near?876:296,.22,near?.075:.043,delay,'triangle',pan,nodes);
  storyTone(near?1416:424,.32,near?.022:.012,delay+.012,'sine',pan,nodes);
  if(!near)storyTone(253,.26,.009,delay+.095,'triangle',.22,nodes);
}
function storyKnockLimit() {
  const film=storyPlayer.film;
  if(storyVideo.active){
    const chosen=storyVideoIndices(),position=chosen.indexOf(film.shotIndex);
    if(position<0)return film.time;
    let last=position;
    while(last+1<chosen.length&&chosen[last+1]===chosen[last]+1)last++;
    return film.shots[chosen[last]].end;
  }
  if(storyPlayer.referenceMode)return film.shots[film.shotIndex].end;
  return storyPlayer.story.duration;
}
function scheduleStoryKnocks(cues,before,t) {
  const context=battleAudio.context;
  if(!Number.isFinite(context?.currentTime)||!Number.isFinite(speed)||speed<=0)return false;
  let clock=storyPlayer.knockSchedule;
  if(!clock||clock.rate!==speed||clock.story!==storyPlayer.story||t<clock.last){
    // A speed change or seek invalidates pending future starts. Do not
    // trigger already-past contacts a second time.
    if(clock)for(const node of clock.nodes)try{node.stop();}catch{}
    clock={story:storyPlayer.story,rate:speed,film:t,audio:context.currentTime,
      from:clock?t:Math.min(before,t),last:t,scheduled:new Set(),nodes:new Set()};
    storyPlayer.knockSchedule=clock;
  }
  clock.last=t;
  const limit=storyKnockLimit(),horizon=t+2*speed;
  for(const cue of cues){
    if((cue.type!=='bowl'&&cue.type!=='answer')||cue.at<=clock.from||cue.at>=limit||cue.at>horizon||clock.scheduled.has(cue))continue;
    const delay=Math.max(0,clock.audio+(cue.at-clock.film)/clock.rate-context.currentTime);
    playStoryKnock(cue,delay,clock.nodes);clock.scheduled.add(cue);
  }
  return true;
}
function updateStoryAudio() {
  const frame=storyPlayer.frame||storyPlayer.film.sample();
  const moving=frame.actors.filter(a=>['walk','run','carry','pull'].includes(a.action)).length;
  const set=frame.setId||'city',premiere=storyPlayer.story.id===STORY_FILM.id;
  const place=frame.season?.set||set.replace(/^(?:gate-season-|drama-)/,'');
  const [viewX,viewY]=frame.camera?.target||[0,0];
  const cityRoom=premiere&&(Math.abs(viewX)<9.8&&viewY>18.5&&viewY<34||viewX>14.9&&viewX<29.1&&viewY>3.35&&viewY<10.1);
  const byWater=/river|bank|boat|dock|ferry/.test(place)||set==='city'&&place==='dyehouse',outdoors=!cityRoom&&(byWater||/road|parking|garden|market|gate|square|courtyard|city/.test(place));
  const hush=/funeral|temple-empty/.test(set)||premiere&&frame.time>=307&&frame.time<323;
  battleAudio.update({phase:storyPlayer.film.finished?'finished':started?'playing':'deployment',
    story:true,hush,ambience:byWater?'river':outdoors?'street':'room',running,time:storyPlayer.film.time,population:frame.actors.length,movingCount:moving,winner:0});
  storyVoice.tick(storyPlayer.story,storyPlayer.film.time,running&&!document.hidden,speed,battleAudio.context,battleAudio.mix);
  if(!running||document.hidden){stopStoryScore();storyPlayer.scoreBeat=-1;storyPlayer.footContacts.clear();return;}
  if(!battleAudio.context||battleAudio.context.state!=='running')return;
  const t=storyPlayer.film.time,beat=Math.floor(t/2.4);
  if(storyPlayer.score&&beat!==storyPlayer.scoreBeat&&!hush) {
    storyPlayer.scoreBeat=beat;
    const tense=premiere&&frame.sceneIndex>=4&&frame.sceneIndex<=8;
    const notes=frame.mood==='solemn'?[130.81,146.83,164.81,146.83]:tense?[146.83,155.56,146.83,130.81]:[196,246.94,293.66,220,261.63,246.94];
    const n=notes[beat%notes.length],level=(frame.subtitle||frame.narration)?.006:.012;
    storyTone(n,2.25,level);storyTone(n*1.5,2.1,level*.5,.12);
  }
  const before=storyPlayer.lastAudioTime;
  const footSet=frame.setId==='city'?set+'-'+frame.shotIndex:set;
  if(storyPlayer.footSet!==footSet||t-before>.3*Math.max(1,speed)||t<before)storyPlayer.footContacts.clear();
  storyPlayer.footSet=footSet;
  if(!hush){
    for(const actor of frame.actors){
      if(actor.visible===false||!actor.moving)continue;
      const distance=Math.hypot(actor.x-frame.camera.eye[0],actor.y-frame.camera.eye[1]);
      if(distance>18)continue;
      // Later episodes derive their gait from travelled distance; use the
      // same posed soles as the picture when no authored foot track exists.
      const feet=actor.footwork?.feet||storyActorPose(actor,t).feet;
      feet.forEach((foot,side)=>{
        const key=actor.id+':'+side,planted=foot[2]<=.115,previous=storyPlayer.footContacts.get(key);
        if(planted&&previous===false)battleAudio.footstep(.032/(1+distance*.25),Math.max(-.7,Math.min(.7,(actor.x-frame.camera.target[0])*.08)),!outdoors);
        storyPlayer.footContacts.set(key,planted);
      });
    }
  }
  const cues=premiere?STORY_SOUND_CUES:(storyPlayer.story.soundCues||[]);
  const scheduled=scheduleStoryKnocks(cues,before,t);
  for(const cue of cues) {
    if(before<cue.at&&t>=cue.at){
      if(cue.type==='bell'){storyTone(523.25,2,.04);storyTone(783.99,1.9,.016);}
      else if(cue.type==='bowl'||cue.type==='answer'){if(!scheduled)playStoryKnock(cue);}
      else {storyTone(cue.type==='gate'?55:155,.5,.06,0,'triangle');storyTone(370,.22,.025);}
    }
  }
  storyPlayer.lastAudioTime=t;
}
function updateStoryLoop(now,dt,raw) {
  const perf=globalThis.massPerf,timeStart=perf?.stamp();let sampled;
  if(raw>0){storyPlayer.rendered++;storyPlayer.elapsed+=raw;}
  if(storyPlayer.elapsed>.8){
    storyPlayer.fps=storyPlayer.rendered/storyPlayer.elapsed;storyPlayer.rendered=0;storyPlayer.elapsed=0;
    if(quality==='auto')low=storyPlayer.fps<27;
  }
  if(running&&!document.hidden){
    // Unlike combat this timeline can sample any timestamp directly. Using
    // wall time preserves the authored running time on slower renderers.
    const film=storyPlayer.film,advance=Math.max(0,Number.isFinite(raw)?raw:dt)*speed;
    if(storyVideo.active)storyVideoAdvance(advance);
    else if(storyPlayer.referenceMode && film.time+advance>=storyShotLastTime(film))sampled=film.seek(storyShotLastTime(film));
    else sampled=film.step(advance);
    if(storyPlaybackEnded()){running=false;recordingPrepared=false;stopStoryScore();}
  }
  perf?.mark('timeline',timeStart);
  if(storyPlayer.forcePaint||storyPlayer.lastPaint!==storyPlayer.film.time)renderStoryFilm(sampled);
  else if(storyPlayer.frozenReady) {
    // Native captureStream needs a newly painted frame to start its encoder.
    // Studio waits for that encoder before launch(), so a prepared/paused film
    // must keep supplying the identical image without advancing its clock.
    ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
    const copyStart=perf?.stamp();ctx.drawImage(storyPlayer.frozenFrame,0,0);perf?.mark('frameCopy',copyStart);perf?.count('frozenCopy');
  }
  const audioStart=perf?.stamp();updateStoryAudio();perf?.mark('audio',audioStart);
  const captureStart=perf?.stamp();storyVideoAfterPaint(now);perf?.mark('capture',captureStart);
  const uiStart=perf?.stamp();if(now-storyPlayer.lastUpdate>180){storyPlayer.lastUpdate=now;updateStoryControls();}perf?.mark('ui',uiStart);
}

function storyElement(tag,classes,text) {
  const element=document.createElement(tag);if(classes)element.className=classes;
  if(text!==undefined)element.textContent=text;return element;
}
function setupStoryWorkspace() {
  const ui=storyElement('div');ui.id='storyUI';
  ui.innerHTML=`
    <header id="storyTop"><button class="story-brand" type="button" id="storyHome" aria-label="กลับหน้าแรก Mass Battle"><span>‹ หน้าแรก</span></button>
      <div class="story-now"><strong id="playingTitle"></strong><span id="storyStatus"></span></div>
      <button id="storyNextEpisode" type="button" class="primary" hidden>ตอนถัดไป ›</button>
      <button id="storyClean" type="button" title="ซ่อนเมนูเพื่อดูภาพเต็ม">ดูเต็มภาพ</button></header>
    <p id="storyAccessibleCaption" class="sr-only" aria-live="polite" aria-atomic="true"></p>
    <section id="storyPanel" aria-label="เลือกฉากและกำกับเนื้อเรื่อง" hidden>
      <div class="story-tabs" role="tablist" aria-label="รายละเอียดภาพยนตร์">
        <button type="button" role="tab" id="storyTab0" aria-controls="storyPage0">เนื้อเรื่อง</button>
        <button type="button" role="tab" id="storyTab1" aria-controls="storyPage1">ตัวละคร</button>
        <button type="button" role="tab" id="storyTab2" aria-controls="storyPage2">กำกับท่าทาง</button>
        <button type="button" role="tab" id="storyTab3" aria-controls="storyPage3">ภาพและเสียง</button>
      </div>
      <div class="story-page" id="storyPage0" role="tabpanel" aria-labelledby="storyTab0">
        <div class="story-synopsis"><span id="filmLength" class="story-eyebrow"></span><h2 id="synopsisTitle"></h2>
        <p id="filmSynopsis"></p><button type="button" id="storyLibrary">เลือกตอนอื่น</button>
        <p id="storyObjective" class="story-objective"></p></div><div id="storyChapters" class="story-chapters"></div>
      </div>
      <div class="story-page" id="storyPage1" role="tabpanel" aria-labelledby="storyTab1" hidden><p class="story-help">ทุกคนมีหน้าที่และเส้นทางของตัวเอง · เลือกดูการกระทำในฉากปัจจุบัน</p><div id="storyCast" class="story-cast"></div></div>
      <div class="story-page" id="storyPage2" role="tabpanel" aria-labelledby="storyTab2" hidden>
        <p class="story-help">เลือกท่าทางแล้วเพิ่มคิว ณ เวลาที่ต้องการ ทหารปรับดาบและโล่ได้ระหว่างเดิน ส่วนท่ามือทั่วไปใช้ในช่วงที่ตัวละครยืนว่าง</p>
        <div class="story-direction-grid">
          <label>ตัวละคร<select id="storyActor"></select></label>
          <label>ท่าทาง<select id="storyAction"></select></label>
          <label>ระยะเวลา (วินาที)<input id="storyActionDuration" type="number" min="1" max="12" step="0.5" value="4" inputmode="decimal"></label>
          <button type="button" id="storyAddCue" class="primary">เพิ่มคิวที่เวลานี้</button>
        </div><p id="storyActorState" class="story-help"></p><div id="storyCues"></div>
        <button type="button" id="storyClearCues">คืนท่าทางตามบททั้งหมด</button>
      </div>
      <div class="story-page" id="storyPage3" role="tabpanel" aria-labelledby="storyTab3" hidden>
        <div class="story-direction-grid">
          <label>กล้อง<select id="storyCamera"><option value="scripted">ตามบทภาพยนตร์</option><option value="overview">ภาพกว้างของเมือง</option><option value="follow">ติดตามตัวละครที่เลือก</option></select></label>
          <label>แนวภาพ<select id="storyResolution"><option value="1920x1080">แนวนอน 16:9 · 1080p</option><option value="1280x720">แนวนอน 16:9 · 720p</option><option value="1080x1920">แนวตั้ง 9:16</option><option value="1080x1080">สี่เหลี่ยม 1:1</option><option value="1080x1350">แนวตั้ง 4:5</option></select></label>
          <label>คุณภาพ<select id="storyQuality"><option value="auto">ปรับตามอุปกรณ์</option><option value="high">ละเอียด</option><option value="low">ประหยัด</option></select></label>
          <button type="button" id="storyCaptions">บทสนทนา: เปิด</button>
          <label class="story-reference"><input type="checkbox" id="storyShotDebug" checked>ป้ายดีบักตอนเลือกฉากอัด</label>
          <button type="button" id="storyMusic">ดนตรี: เปิด</button>
          <label class="story-volume">เสียงทั้งหมด <output id="storyVolumeValue">100%</output><input id="storyVolume" type="range" min="0" max="100" step="5" value="100" aria-label="ระดับเสียงทั้งหมด"></label>
          <label class="story-reference"><input type="checkbox" id="storyReference">ดูเฉพาะฉากนี้ (ไม่บันทึก)</label>
          <button type="button" id="storyFull">เต็มจอ</button>
        </div><p class="story-help">บทสนทนาและเสียงที่เปิดไว้จะติดไปกับคลิป · เสียงพากย์จะเล่นเมื่อมีชุดเสียงของตอนนี้ · บน SimVerse ใช้เมนูพากย์ AI หรือเว็บเดี่ยวนำเข้าไฟล์ .json</p>
        <label>นำเข้าชุดเสียง AI ของตอนนี้<input id="storyVoiceImport" type="file" accept=".json,application/json"></label><div class="story-direction-grid"><button id="storyVoiceToggle" type="button">เสียงพากย์: เปิด</button><button id="storyVoiceClear" type="button">ล้างชุดเสียง</button></div><p id="storyVoiceState" class="story-help" role="status"></p><p id="storyAudioState" class="story-help"></p><p id="storyRenderState" class="story-help"></p>
      </div>
      <p id="storyNotice" role="status" aria-live="polite"></p>
    </section>
    <nav id="storyControls" aria-label="ควบคุมภาพยนตร์">
      <section id="storyShotMonitor" aria-label="ข้อมูลและการถ่ายภาพฉากปัจจุบัน">
        <div class="story-shot-heading"><strong id="storyShotPosition"></strong><label class="story-shot-jump">ไปฉาก <input id="storyShotNumber" type="text" inputmode="numeric" maxlength="3" autocomplete="off" aria-label="ไปฉากที่"></label><span class="story-shot-note">1 หมายเลข = 1 ช่วงอัด</span>
          <div class="story-shot-nav" aria-label="เลื่อนไปทีละฉาก"><button type="button" id="storyShotPrevious" aria-label="ฉากก่อนหน้า" title="ฉากก่อนหน้า">‹</button><button type="button" id="storyShotReplay">ต้นฉากนี้</button><button type="button" id="storyShotNext" aria-label="ฉากถัดไป" title="ฉากถัดไป">›</button></div></div>
        <div class="story-shot-summary"><div><p id="storyShotLabel"></p><p id="storyShotTiming"></p></div>
          <div class="story-export-actions"><label class="story-video-inline"><span>ฉากที่จะอัด</span><input id="storyVideoInline" type="text" maxlength="80" autocomplete="off" placeholder="เช่น 1,3-5" aria-label="เลขฉากที่จะอัด"></label><button type="button" class="primary" id="storyVideoOpen">อัดฉากนี้</button><button type="button" id="storyVideoSelect">รายการฉาก</button><button type="button" id="storySnapshot" title="บันทึกเฟรมนี้เป็น PNG พร้อมข้อมูลฉาก">ภาพนิ่ง</button></div></div>
        <output id="storyVideoStatus" aria-live="polite"></output>
        <output id="storySnapshotStatus" aria-live="polite"></output>
        <div class="story-shot-details" tabindex="0" aria-label="ตัวละคร การกระทำ และสิ่งที่อยู่ในกล้อง"><p id="storyShotCast"></p><p id="storyShotActivity"></p><p id="storyShotContext"></p></div>
        <div class="story-frame-review" aria-label="ตรวจภาพทีละเฟรม"><span>ตรวจภาพ · 30 เฟรม/วินาที</span><button type="button" id="storyFramePrevious" aria-label="ถอยหนึ่งเฟรม" title="ถอยหนึ่งเฟรม (ปุ่ม ,)">‹ เฟรม</button><output id="storyFrameTime">0:00.000</output><button type="button" id="storyFrameNext" aria-label="เดินหน้าหนึ่งเฟรม" title="เดินหน้าหนึ่งเฟรม (ปุ่ม .)">เฟรม ›</button></div>
      </section>
      <div class="story-playback">
      <div class="story-transport"><button type="button" class="primary" id="storyPlay">เริ่มเรื่อง</button><button type="button" id="storyRestart">เริ่มใหม่</button><button type="button" id="storyPanelToggle" aria-expanded="false" aria-controls="storyPanel">เลือกฉาก</button>
        <label class="story-speed"><span class="sr-only">ความเร็วภาพยนตร์</span><select id="storySpeed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label></div>
      <div class="story-timeline">
        <button type="button" id="storyBackFive" class="story-skip" aria-label="ย้อน 5 วินาที" title="ย้อน 5 วินาที">−5 วิ</button>
        <span id="storyTime">0:00</span>
        <input id="storySeek" aria-label="เลื่อนไปยังเวลาในเรื่อง" type="range" min="0" step="0.1" value="0">
        <span id="filmEnd"></span>
        <button type="button" id="storyForwardFive" class="story-skip" aria-label="ข้าม 5 วินาที" title="ข้าม 5 วินาที">+5 วิ</button>
      </div>
      </div>
    </nav>
    <dialog id="storyVideoDialog" aria-labelledby="storyVideoTitle">
      <header class="story-video-head"><h2 id="storyVideoTitle">เลือกฉากที่จะอัด</h2><button type="button" id="storyVideoClose" aria-label="ปิด">×</button></header>
      <p>แตะเลือกได้เลย · ข้ามฉากที่ไม่เลือก · ไม่ต้องยืนยัน</p>
      <div class="story-video-toolbar"><output id="storyVideoSummary" aria-live="polite"></output><button type="button" id="storyVideoClear">ล้าง</button></div>
      <label class="story-video-range">เลือกด้วยหมายเลข (ไม่บังคับ)<input id="storyVideoRange" type="text" maxlength="80" autocomplete="off" placeholder="เช่น 1,3-5 หรือ ทั้งหมด"></label>
      <div id="storyVideoList" aria-label="ฉากที่ต้องการบันทึก"></div>
      <button type="button" class="primary" id="storyVideoRecord">อัดฉากนี้</button>
    </dialog>`;
  document.body.append(ui);
  const film=storyPlayer.story;
  $('storyHome').onclick=()=>selectWorkspace('home');
  $('storyNextEpisode').onclick=()=>{const next=storyNextEpisode();if(next)selectWorkspace(next.story.id);};
  $('playingTitle').textContent=$('synopsisTitle').textContent=episodeLabel(film);
  $('storyLibrary').onclick=()=>selectWorkspace(seriesForStory(film).id);
  if(film.storyboard){
    $('storyTab1').hidden=!film.illustratedShots;
    $('storyTab2').hidden=true;
    $('storyCamera').parentElement.hidden=true;
    $('storyShotMonitor').querySelector('.story-shot-note').textContent=film.illustratedShots>=storyPlayer.film.shots.length?'ภาพยนตร์ครบทุกฉาก · เลือกตรวจได้ทีละเฟรม':film.illustratedShots?'มีฉากภาพยนตร์และบทฉาก':'บทฉากดำ · คำบรรยายสถานที่และเหตุการณ์ติดคลิป';
  }
  $('filmLength').textContent=`${film.illustratedShots?(film.illustratedShots>=storyPlayer.film.shots.length?'ภาพยนตร์ 3D ครบทุกฉาก':'3D '+film.illustratedShots+' ฉาก + บทฉากดำ'):film.storyboard?'บทฉากดำ':'ภาพยนตร์'} · ${storyPlayer.film.shots.length} ฉาก · ${storyTimeLabel(film.duration)} นาที`;
  $('filmSynopsis').textContent=film.synopsis || film.subtitle;
  const restore=storyElement('button',null,'แสดงเมนู');restore.id='storyRestore';restore.type='button';restore.onclick=()=>hideUI(false);document.body.append(restore);
  for(let i=0;i<4;i++){
    $('storyTab'+i).onclick=()=>setStoryTab(i);
    $('storyTab'+i).onkeydown=event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      const tabs=[0,1,2,3].filter(tab=>!$('storyTab'+tab).hidden),step=event.key==='ArrowRight'?1:-1;
      const index=event.key==='Home'?tabs[0]:event.key==='End'?tabs.at(-1):tabs[(tabs.indexOf(i)+step+tabs.length)%tabs.length];
      setStoryTab(index);$('storyTab'+index).focus();
    };
  }
  storyPlayer.film.shots.forEach((shot,index)=>{
    const button=storyElement('button','story-chapter');button.type='button';button.dataset.scene=String(index);
    const number=storyElement('span','chapter-number',String(index+1));
    const copy=storyElement('span','chapter-copy');copy.append(storyElement('strong',null,shot.label),storyElement('small',null,storyTimeLabel(shot.start)+'–'+storyTimeLabel(shot.end)+' · '+(shot.end-shot.start)+' วิ'));
    button.append(number,copy);button.onclick=()=>chooseStoryScene(index);$('storyChapters').append(button);
  });
  storyActorsForDirection().forEach(actor=>{
    const option=new Option(actor.name,actor.id);$('storyActor').add(option);
    const card=storyElement('button','story-cast-card');card.type='button';card.dataset.actor=actor.id;
    const avatar=storyElement('canvas','story-portrait');avatar.width=240;avatar.height=255;avatar.setAttribute('aria-hidden','true');
    const description=storyElement('span','cast-description');description.append(storyElement('strong',null,actor.name),storyElement('small',null,actor.description||actor.role));
    card.append(avatar,description,storyElement('span','cast-action',''));
    card.onclick=()=>{
      if(film.storyboard){storyToast(actor.name+' · '+(actor.description||actor.role));return;}
      $('storyActor').value=storyPlayer.actor=actor.id;storyPlayer.forcePaint=true;setStoryTab(2);updateStoryControls();
    };$('storyCast').append(card);
  });
  for(const action of STORY_EDIT_ACTIONS)$('storyAction').add(new Option(STORY_ACTION_LABELS[action],action));
  $('storyActor').value=storyPlayer.actor;
  $('storyActor').onchange=()=>{storyPlayer.actor=$('storyActor').value;storyPlayer.forcePaint=true;updateStoryControls();};
  $('storyPlay').onclick=start;
  $('storyRestart').onclick=()=>{storyVideoEndTake();resetStoryFilm();storyToast(storyPlayer.referenceMode?'กลับไปต้นฉากแล้ว':'กลับไปต้นเรื่องแล้ว · คิวการแสดงที่เพิ่มไว้ยังอยู่');};
  $('storyShotPrevious').onclick=()=>moveStoryShot(-1);
  $('storyShotReplay').onclick=()=>moveStoryShot(0);
  $('storyShotNext').onclick=()=>moveStoryShot(1);
  $('storyReference').onchange=event=>setStoryReferenceMode(event.target.checked);
  $('storyShotDebug').onchange=event=>setStoryShotDebug(event.target.checked);
  $('storySnapshot').onclick=saveStorySnapshot;
  setupStoryVideoUI();
  $('storyPanelToggle').onclick=()=>{storyPlayer.panelOpen=!storyPlayer.panelOpen;updateStoryControls();};
  $('storySeek').oninput=event=>seekStoryTimeline(Number(event.target.value));
  $('storyBackFive').onclick=()=>jumpStoryPlayback(-5);
  $('storyForwardFive').onclick=()=>jumpStoryPlayback(5);
  $('storyFramePrevious').onclick=()=>stepStoryFrame(-1);
  $('storyFrameNext').onclick=()=>stepStoryFrame(1);
  $('storySpeed').onchange=event=>{speed=Number(event.target.value);updateStoryControls();};
  $('storyCamera').onchange=event=>{storyPlayer.camera=event.target.value;storyPlayer.forcePaint=true;renderStoryFilm();updateStoryControls();};
  $('storyResolution').onchange=event=>setResolution(event.target.value);
  $('storyQuality').onchange=event=>{quality=event.target.value;low=quality==='low';storyPlayer.forcePaint=true;};
  $('storyCaptions').onclick=()=>{storyPlayer.captions=!storyPlayer.captions;storyPlayer.forcePaint=true;updateStoryControls();};
  $('storyMusic').onclick=()=>{storyPlayer.score=!storyPlayer.score;storyPlayer.scoreBeat=-1;if(!storyPlayer.score)stopStoryScore();updateStoryControls();};
  $('storyVolume').oninput=event=>{battleAudio.setVolume(Number(event.target.value)/100);updateStoryControls();};
  $('storyVoiceImport').onchange=async event=>{
    const input=event.target,file=input.files?.[0];if(!file)return;
    try{
      if(running||storyVideo.local||recordingPrepared)throw Error('กรุณาพักการฉายก่อนนำเข้าเสียง');
      const selected=storyPlayer.story;
      if(await storyVoice.load(file,selected,()=>storyPlayer.story===selected&&!running&&!recordingPrepared&&!storyVideo.local&&!storyVideo.active)){
        storyToast('นำเข้าชุดเสียง AI แล้ว');updateStoryControls();
      }else if(storyPlayer.story===selected)storyToast('ยังไม่เปลี่ยนชุดเสียง · พักภาพยนตร์แล้วนำเข้าอีกครั้ง');
    }catch(error){storyToast(error.message||'นำเข้าชุดเสียงไม่ได้');}
    finally{input.value='';}
  };
  $('storyVoiceToggle').onclick=()=>{storyVoice.enabled=!storyVoice.enabled;storyVoice.stop();updateStoryControls();};
  $('storyVoiceClear').onclick=()=>{storyVoice.clear();updateStoryControls();};
  $('storyClean').onclick=()=>setCaptureClean(true);
  $('storyFull').onclick=()=>$('full').click();
  $('storyAddCue').onclick=addStoryCue;
  $('storyClearCues').onclick=()=>{storyPlayer.cues=[];saveStoryCues();renderStoryCueList();storyPlayer.forcePaint=true;storyToast('คืนท่าทางทั้งหมดตามบทภาพยนตร์แล้ว');};
  try {
    const saved=JSON.parse(localStorage.getItem(storyCueKey()) ??
      (film.id === 'gate-of-dawn' ? localStorage.getItem('mass-battle-story-cues-v3') : null) ?? '[]');
    if(Array.isArray(saved))storyPlayer.cues=saved.slice(0,96).filter(validStoryCue);
  } catch {}
  renderStoryCueList();setStoryTab(0);
}
function validStoryCue(cue) {
  return cue&&typeof cue==='object'&&STORY_EDIT_ACTIONS.includes(cue.action)&&!!storyCast(cue.actor)&&
    Number.isFinite(cue.start)&&cue.start>=0&&cue.start<storyPlayer.story.duration&&
    Number.isFinite(cue.duration)&&cue.duration>=.5&&cue.duration<=12&&cue.start+cue.duration<=storyPlayer.story.duration;
}
function storyCueKey() { return 'mass-battle-story-cues-v3/' + storyPlayer.story.id; }
function saveStoryCues() {
  try{localStorage.setItem(storyCueKey(),JSON.stringify(storyPlayer.cues));}
  catch{storyToast('คิวใช้ได้ในรอบนี้ แต่เบราว์เซอร์ไม่อนุญาตให้เก็บไว้หลังปิดหน้า');}
}
function addStoryCue() {
  if(storyVideo.local||recordingPrepared||storyVideo.active){storyToast('หยุดบันทึกก่อนเปลี่ยนท่าทาง');return;}
  if(running){setPaused(true);}
  const time=storyPlayer.film.time,scene=storyPlayer.story.scenes[storyPlayer.film.sceneIndex];
  const duration=Math.min(Number($('storyActionDuration').value),scene.end-time);
  const cue={actor:$('storyActor').value,action:$('storyAction').value,start:time,duration};
  if(!validStoryCue(cue)){storyToast('เลือกระยะเวลา 1–12 วินาที และเลื่อนก่อนท้ายฉากเพื่อเพิ่มคิว');return;}
  const actor=storyPlayer.film.sample().actors.find(item=>item.id===cue.actor);
  if(isGearCue(cue.action)&&!actor?.gear){storyToast('เลือกทหารที่มีดาบและโล่');return;}
  if(!storyCueAllowed(actor,cue.action)){storyToast('ตัวละครกำลังเคลื่อนที่หรือทำงานตามบท · เลื่อนไปช่วงที่ยืนก่อนเพิ่มท่าทาง');return;}
  if(storyPlayer.cues.length>=96){storyToast('มีคิวครบ 96 คิวแล้ว · ลบคิวที่ไม่ใช้ก่อน');return;}
  storyPlayer.cues=storyPlayer.cues.filter(old=>old.actor!==cue.actor||old.start+old.duration<=cue.start||old.start>=cue.start+cue.duration);
  storyPlayer.cues.push(cue);saveStoryCues();renderStoryCueList();storyPlayer.forcePaint=true;renderStoryFilm();
  storyToast('เพิ่ม '+STORY_ACTION_LABELS[cue.action]+' ให้ '+storyCast(cue.actor).name+' เวลา '+storyTimeLabel(time));
}
function renderStoryCueList() {
  const list=$('storyCues');if(!list)return;list.replaceChildren();
  if(!storyPlayer.cues.length){list.append(storyElement('p','story-help','ยังไม่มีคิวเพิ่มเติม · ใช้การแสดงตามบทครบทุกฉาก'));return;}
  [...storyPlayer.cues].sort((a,b)=>a.start-b.start).forEach(cue=>{
    const row=storyElement('div','story-cue');
    const view=storyElement('button',null,storyTimeLabel(cue.start)+' · '+storyCast(cue.actor).name+' · '+STORY_ACTION_LABELS[cue.action]+' ('+cue.duration.toFixed(1)+' วิ)');view.type='button';view.onclick=()=>seekStoryFilm(cue.start);
    const remove=storyElement('button',null,'ลบ');remove.type='button';remove.setAttribute('aria-label','ลบคิวของ '+storyCast(cue.actor).name+' เวลา '+storyTimeLabel(cue.start));
    remove.onclick=()=>{storyPlayer.cues=storyPlayer.cues.filter(item=>item!==cue);saveStoryCues();renderStoryCueList();storyPlayer.forcePaint=true;};row.append(view,remove);list.append(row);
  });
}
function setStoryTab(index) {
  storyPlayer.tab=index;
  for(let i=0;i<4;i++){
    const selected=i===index;$('storyPage'+i).hidden=!selected;
    $('storyTab'+i).classList.toggle('active',selected);$('storyTab'+i).setAttribute('aria-selected',String(selected));$('storyTab'+i).tabIndex=selected?0:-1;
  }
  if(index===1)drawStoryPortraits();
}
function drawStoryPortraits() {
  if(!storyPlayer.stage)return;
  const saved=storyPlayer.frame;
  for(const card of $('storyCast').children) {
    const portraitCanvas=card.querySelector('canvas');if(portraitCanvas.dataset.drawn)continue;
    const cast=storyCast(card.dataset.actor);
    let source=saved,model=source?.actors.find(actor=>actor.id===cast.id);
    if(!model||model.visible===false){
      for(const shot of storyPlayer.film.shots){
        const sample=storyPlayer.film.sample((shot.start+shot.end)/2);
        const candidate=sample.actors.find(actor=>actor.id===cast.id&&actor.visible!==false);
        if(candidate){model=candidate;source=sample;break;}
      }
    }
    model=model||FILM_CAST_BY_ID.get(cast.id)||cast;
    const scale=model.scale||1;
    const {width,height}=portraitCanvas;
    const frame={time:0,portrait:true,setId:source?.setId,
      actors:[{...model,...cast,x:0,y:0,z:0,heading:-.88,action:'idle',previousAction:'idle',actionTime:0,scale,moving:false,speed:0,visible:true,
        footwork:null,lookAt:null,contacts:null,support:null,handTarget:null,handWith:null,handhold:null,heldItem:null,performance:null,speaking:false,recline:null}],
      camera:{eye:[1.80*scale,-1.10*scale,1.86*scale],target:[0,0,1.71*scale],fov:34}};
    if(storyPlayer.stage.render(frame,width,height,'high')) {
      portraitCanvas.getContext('2d').drawImage(storyPlayer.stage.canvas,0,0,width,height);portraitCanvas.dataset.drawn='true';
    } else if(typeof drawStorySoftware==='function') {
      drawStorySoftware(portraitCanvas.getContext('2d'),frame,width,height);portraitCanvas.dataset.drawn='true';
    }
  }
  storyPlayer.frame=saved;storyPlayer.forcePaint=true;
}
function updateStoryControls() {
  if(!$('storyPlay'))return;
  const film=storyPlayer.film,frame=storyPlayer.frame?.time===film.time&&!storyPlayer.forcePaint?storyPlayer.frame:storyDirectionFrame();
  const scene=storyPlayer.story.scenes[film.sceneIndex],monitor=storyShotInspector();
  document.body.classList.toggle('battle-active',running);
  $('storyPanel').hidden=!storyPlayer.panelOpen;$('storyPanelToggle').setAttribute('aria-expanded',String(storyPlayer.panelOpen));
  $('storyPanelToggle').textContent=storyPlayer.panelOpen?'ปิดรายละเอียด':'รายละเอียด';
  $('storyPlay').textContent=running?'หยุดชั่วคราว':storyPlaybackEnded()?'ดูอีกครั้ง':started?'เล่นต่อ':storyPlayer.referenceMode?'เล่นฉากนี้':'เริ่มเรื่อง';
  $('storyReference').checked=storyPlayer.referenceMode;
  $('storyShotDebug').checked=storyPlayer.shotDebug;
  $('storyShotDebug').disabled=!!storyVideo.local||storyVideo.active||recordingPrepared;
  $('storyStatus').textContent=storyFilmStatus();$('storyTime').textContent=storyTimeLabel(film.time);
  $('storyNextEpisode').hidden=!film.finished||!storyNextEpisode();
  $('storyFrameTime').textContent=storyPreciseTime(film.time);
  const line=frame.subtitle||frame.narration;
  const caption=storyPlayer.captions&&line?((storyCast(line.speaker)?.name||line.speaker)+' · '+line.text):'';
  if(caption!==storyPlayer.lastSubtitle){storyPlayer.lastSubtitle=caption;$('storyAccessibleCaption').textContent=caption;}
  if(typeof saveFilmProgress==='function')saveFilmProgress();
  const end=storyPlayer.referenceMode?monitor.shot.end:film.duration;
  $('storySeek').min=String(storyPlayer.referenceMode?monitor.shot.start:0);
  $('storySeek').max=String(end);$('storySeek').step=storyPlayer.referenceMode?'0.01':'0.1';
  $('filmEnd').textContent=storyTimeLabel(end);
  const [jumpMin,jumpMax]=storyJumpBounds();
  const lockJump=!canJumpStoryPlayback();
  $('storyBackFive').disabled=lockJump||film.time<=jumpMin;
  $('storyForwardFive').disabled=lockJump||film.time>=jumpMax;
  $('storyFramePrevious').disabled=lockJump||film.time<=jumpMin;
  $('storyFrameNext').disabled=lockJump||film.time>=jumpMax;
  $('storySeek').value=String(film.time);$('storySeek').setAttribute('aria-valuetext',storyTimeLabel(film.time)+' '+monitor.position+' '+monitor.shot.label);
  $('storyShotMonitor').dataset.shot=String(monitor.shot.index);
  $('storyShotPosition').textContent=monitor.position;
  $('storyShotLabel').textContent=monitor.label;
  $('storyShotTiming').textContent=monitor.timing;
  $('storyShotCast').textContent=(frame.board?'คำบรรยาย · ':'ในกล้อง · ')+(monitor.performers||monitor.castDetail);
  $('storyShotActivity').textContent=monitor.background?'คนรอบฉาก · '+monitor.background:'';
  $('storyShotActivity').hidden=!monitor.background;
  $('storyShotContext').textContent=monitor.props?'สิ่งที่เห็น · '+monitor.props:'';
  $('storyShotContext').hidden=!monitor.props;
  $('storyShotPrevious').disabled=monitor.shot.index===0;
  $('storyShotNext').disabled=monitor.shot.index===storyPlayer.film.shots.length-1;
  $('storyQuality').value=quality;
  $('storySpeed').value=String(speed);$('storyResolution').value=$('resolution').value;
  $('storyCaptions').textContent='บทสนทนา: '+(storyPlayer.captions?'เปิด':'ปิด');$('storyCaptions').setAttribute('aria-pressed',String(storyPlayer.captions));
  $('storyMusic').textContent='ดนตรี: '+(storyPlayer.score?'เปิด':'ปิด');$('storyMusic').setAttribute('aria-pressed',String(storyPlayer.score));
  $('storyVolume').value=String(Math.round(battleAudio.volume*100));
  $('storyVolumeValue').textContent=battleAudio.volume===0?'ปิดเสียง':Math.round(battleAudio.volume*100)+'%';
  $('storyObjective').textContent='เป้าหมายฉากนี้ · '+(scene.objective||frame.objective||'');
  $('storyVoiceState').textContent=storyVoice.status(storyPlayer.story);
  const voiceReady=!!storyVoice.trackFor(storyPlayer.story),voiceLocked=!!storyVideo.local||recordingPrepared||storyVideo.active;
  const voiceLabel=storyPlayer.story.narrator?'เสียงบรรยาย':'เสียงพากย์';
  $('storyVoiceToggle').textContent=voiceReady?voiceLabel+' · '+(storyVoice.enabled?'เปิด':'ปิด'):'ยังไม่มีเสียงพากย์';
  $('storyVoiceToggle').setAttribute('aria-pressed',String(voiceReady&&storyVoice.enabled));
  $('storyVoiceToggle').disabled=!voiceReady||voiceLocked;
  $('storyVoiceClear').disabled=storyVoice.pack?.episodeId!==storyPlayer.story.id||voiceLocked;
  $('storyVoiceImport').disabled=running||voiceLocked;
  $('storyVolume').disabled=voiceLocked;
  $('storyAudioState').textContent=battleAudio.status();
  $('storyRenderState').textContent=frame.board?'ฉากดำพร้อมคำบรรยาย':(storyPlayer.fallback?'ภาพสำรอง':'ภาพสามมิติ')+' · '+Math.round(storyPlayer.fps)+' FPS · '+frame.camera.label;
  for(const button of $('storyChapters').children){const active=Number(button.dataset.scene)===monitor.shot.index;button.classList.toggle('active',active);button.setAttribute('aria-current',active?'step':'false');}
  if(storyPlayer.panelOpen){
    for(const card of $('storyCast').children){const actor=frame.actors.find(item=>item.id===card.dataset.actor);card.querySelector('.cast-action').textContent=actor?(STORY_ACTION_LABELS[actor.action]||actor.action):'อยู่นอกฉาก';}
    const actor=frame.actors.find(item=>item.id===storyPlayer.actor);
    $('storyActorState').textContent=(storyCast(storyPlayer.actor)?.name||'')+' · '+(actor?STORY_ACTION_LABELS[actor.action]||actor.action:'อยู่นอกฉาก')+' · '+scene.title+' · '+storyTimeLabel(film.time);
  }
  $('coach')?.classList.add('dismissed');$('exitClean').hidden=!captureClean;
  updateStoryVideoUI();
}

function buildStorySceneControls() {
  const monitor='01 · ฉากในกล้อง',group='02 · เล่นภาพยนตร์',direction='03 · กล้องและการแสดง',visuals='04 · ภาพและเสียง';
  const range=storyPlayer.referenceMode?storyPlayer.film.shots[storyPlayer.film.shotIndex]:{start:0,end:storyPlayer.film.duration};
  const action=(id,label,apply,g=group)=>({id,group:g,label,kind:'action',apply});
  const status=(id,label,read,g=group)=>({id,group:g,label,kind:'status',read:()=>String(read()).slice(0,240)});
  const toggle=(id,label,read,apply,g=visuals)=>({id,group:g,label,kind:'boolean',read,apply:value=>{apply(value===true);storyPlayer.forcePaint=true;updateStoryControls();}});
  const select=(id,label,options,read,apply,g=direction)=>({id,group:g,label,kind:'select',options,read,apply:value=>{if(!options.some(o=>o.value===value))throw Error('ตัวเลือกไม่ถูกต้อง');apply(value);storyPlayer.forcePaint=true;updateStoryControls();}});
  return [
    status('shotPosition','ฉากปัจจุบัน',()=>{const shot=storyShotInspector();return shot.position+' · '+shot.label;},monitor),
    status('shotTiming','เวลาในฉาก / ความยาว',()=>storyShotInspector().timing,monitor),
    status('shotCast','ใครอยู่ในกล้อง',()=>storyShotInspector().cast,monitor),
    status('shotActivity','กำลังทำอะไร',()=>storyShotInspector().activity,monitor),
    status('shotContext','ผู้คนและสิ่งของรอบฉาก',()=>storyShotInspector().context,monitor),
    // The host exposes at most 20 options per select. A numeric scene picker
    // keeps every camera cut reachable, including shots past the host option limit.
    {id:'chapter',group:monitor,label:'ไปฉากที่ (1–'+storyPlayer.film.shots.length+')',kind:'number',input:'keypad',min:1,max:storyPlayer.film.shots.length,step:1,
      read:()=>storyPlayer.film.shotIndex+1,apply:value=>{
        if(!Number.isInteger(Number(value))||Number(value)<1||Number(value)>storyPlayer.film.shots.length)throw Error('เลือกหมายเลขฉาก 1–'+storyPlayer.film.shots.length);
        chooseStoryScene(Number(value)-1);
      }},
    action('shotPrevious','ฉากก่อนหน้า',()=>moveStoryShot(-1),monitor),
    action('shotReplay','กลับต้นฉากนี้',()=>moveStoryShot(0),monitor),
    action('shotNext','ฉากถัดไป',()=>moveStoryShot(1),monitor),
    {id:'storyReference',group:group,label:'ดูเฉพาะฉากนี้ (ไม่บันทึก)',kind:'boolean',read:()=>storyPlayer.referenceMode,apply:v=>setStoryReferenceMode(v===true)},
    ...storyVideoStudioControls(),
    action('storySnapshot','ภาพนิ่ง (PNG)',saveStorySnapshot,monitor),
    status('storyStatus','สถานะเนื้อเรื่อง',storyFilmStatus),
    action('start','เริ่ม / พัก / เล่นต่อ',start),toggle('pause','หยุดชั่วคราว',()=>!running,setPaused,group),
    action('restart','เริ่มเรื่องใหม่',()=>{storyVideoEndTake();resetStoryFilm();}),
    action('storyBackFive','ย้อน 5 วินาที',()=>jumpStoryPlayback(-5)),
    action('storyForwardFive','ข้าม 5 วินาที',()=>jumpStoryPlayback(5)),
    action('storyFramePrevious','ถอยหนึ่งเฟรม (30 fps)',()=>stepStoryFrame(-1)),
    action('storyFrameNext','เดินหน้าหนึ่งเฟรม (30 fps)',()=>stepStoryFrame(1)),
    {id:'storyTime',group,label:'เวลาในเรื่อง (วินาที)',kind:'number',min:range.start,max:range.end,step:storyPlayer.referenceMode?.01:.5,read:()=>storyPlayer.film.time,apply:seekStoryTimeline},
    select('speed','ความเร็ว',[{value:'0.5',label:'0.5×'},{value:'1',label:'1×'},{value:'2',label:'2×'}],()=>String(speed),v=>{speed=Number(v);},group),
    status('storyGoal','เป้าหมายฉาก',()=>storyPlayer.film.sample().objective),
    select('storyCamera','กล้อง',[{value:'scripted',label:'ตามบทภาพยนตร์'},{value:'overview',label:'มุมกว้างของเมือง'},{value:'follow',label:'ติดตามตัวละคร'}],()=>storyPlayer.camera,v=>{storyPlayer.camera=v;$('storyCamera').value=v;}),
    select('storyActor','ตัวละคร',storyActorsForDirection().map(actor=>({value:actor.id,label:actor.name})),()=>storyPlayer.actor,v=>{storyPlayer.actor=v;$('storyActor').value=v;}),
    status('storyShot','มุมกล้องปัจจุบัน',()=>storyShotInspector().label,direction),
    select('storyAction','ท่าทางเพิ่มเติม',STORY_EDIT_ACTIONS.map(value=>({value,label:STORY_ACTION_LABELS[value]})),()=>$('storyAction').value,v=>{$('storyAction').value=v;}),
    {id:'storyActionDuration',group:direction,label:'ระยะเวลาท่าทาง (วินาที)',kind:'number',min:1,max:12,step:.5,read:()=>Number($('storyActionDuration').value),apply:v=>{if(!Number.isFinite(v)||v<1||v>12)throw Error('ใช้ระยะเวลา 1–12 วินาที');$('storyActionDuration').value=String(v);}},
    action('storyAddCue','เพิ่มท่าทางที่เวลานี้',addStoryCue,direction),
    action('storyClearCues','คืนการแสดงตามบท',()=>$('storyClearCues').click(),direction),
    select('resolution','แนวจอ / ความละเอียด',[...$('storyResolution').options].map(o=>({value:o.value,label:o.textContent})),()=>$('resolution').value,setResolution,visuals),
    select('quality','คุณภาพ',[...$('storyQuality').options].map(o=>({value:o.value,label:o.textContent})),()=>quality,v=>{quality=v;low=v==='low';$('storyQuality').value=v;},visuals),
    {id:'storyShotDebug',group:visuals,label:'ป้ายดีบักตอนเลือกฉากอัด',kind:'boolean',read:()=>storyPlayer.shotDebug,apply:setStoryShotDebug,lockDuringRecording:true},
    toggle('storyCaptions','แสดงบทสนทนา',()=>storyPlayer.captions,v=>{storyPlayer.captions=v;}),
    toggle('storyMusic','ดนตรีบรรยากาศ',()=>storyPlayer.score,v=>{storyPlayer.score=v;storyPlayer.scoreBeat=-1;if(!v)stopStoryScore();}),
    {id:'storyVolume',group:visuals,label:'ระดับเสียงทั้งหมด (%)',kind:'number',min:0,max:100,step:5,read:()=>Math.round(battleAudio.volume*100),apply:v=>{if(!Number.isFinite(v)||v<0||v>100)throw Error('เลือกระดับเสียง 0–100');battleAudio.setVolume(v/100);updateStoryControls();},lockDuringRecording:true},
    toggle('cleanView','ซ่อนเมนู',()=>captureClean,setCaptureClean),
    status('storyVoiceEpisode','ตอนสำหรับพากย์ AI',()=>storyPlayer.story.id,visuals),
    status('storyVoiceState','ชุดเสียงพากย์',()=>storyVoice.status(storyPlayer.story),visuals),
    toggle('storyVoiceEnabled','เปิดเสียงพากย์ AI',()=>storyVoice.enabled&&!!storyVoice.trackFor(storyPlayer.story),v=>{
      if(!storyVoice.trackFor(storyPlayer.story)){storyToast('นำเข้าชุดเสียงของตอนนี้ก่อนเปิดเสียงพากย์');return;}
      storyVoice.enabled=v;storyVoice.stop();
    }),
    status('audioStatus','สถานะเสียง',audioStatus,visuals),
    status('storyNotice','ข้อความ',()=>$('storyNotice').textContent||'พร้อม',visuals)
  ] .filter(item=>!storyPlayer.story.storyboard||item.group!==direction).map(item=>['chapter','shotPrevious','shotReplay','shotNext','storyReference','storyTime','storyBackFive','storyForwardFive','storyFramePrevious','storyFrameNext','storyVoiceEnabled','restart','speed','storyCamera','resolution'].includes(item.id)?{...item,lockDuringRecording:true}:item);
}

window.addEventListener('keydown',event=>{
  if(!filmMode||menuPage||event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.repeat||
    /INPUT|SELECT|TEXTAREA/.test(event.target?.tagName)||event.target?.isContentEditable||$('storyVideoDialog')?.open)return;
  if(event.key===','||event.key==='.'){
    event.preventDefault();stepStoryFrame(event.key===','?-1:1);
  }
});

document.addEventListener('visibilitychange',()=>{
  if(document.hidden){storyVoice.stop();stopStoryScore();}
  storyPlayer.forcePaint=true;
});
// Preload both real caption weights, including the stacked-mark glyphs.
if(document.fonts){
  const sample='นี้ นั้น ที่ ตั้ง ขึ้น น้ำ พื้นที่';
  Promise.all([400,500,650,700].map(weight=>document.fonts.load(weight+' 48px "Story Thai"',sample)))
    .then(()=>{storyPlayer.forcePaint=true;},()=>{storyPlayer.forcePaint=true;});
  document.fonts.ready.then(()=>{storyPlayer.forcePaint=true;});
}
