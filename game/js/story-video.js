'use strict';

// One authored camera cut = one shot. Selection is sorted in story order, not
// click order. No extra render surface or recorder is created inside Studio.
const storyVideo = { enabled:false, active:false, selected:new Set(), done:false, stop:null, message:'', heldAt:null, lastStopAttempt:-Infinity, local:null };

function storyVideoIndices() {
  return [...storyVideo.selected].filter(i=>Number.isInteger(i)&&i>=0&&i<storyPlayer.film.shots.length).sort((a,b)=>a-b);
}
// The authored timeline is in story seconds; the export runs in wall-clock
// seconds at the chosen playback rate. The encoder also holds the last frame
// briefly, so this remains an estimate rather than a promised file duration.
function storyVideoEstimatedSeconds(indices=storyVideoIndices()) {
  const shots=storyPlayer.film.shots;
  const rate=Number.isFinite(speed)&&speed>0?speed:1;
  return indices.reduce((sum,i)=>sum+shots[i].end-shots[i].start,0)/rate;
}
function storyVideoDurationLabel(indices) {
  const seconds=Math.round(storyVideoEstimatedSeconds(indices)*10)/10;
  const tenths=Math.round(seconds*10)%10;
  return 'คลิปประมาณ '+storyTimeLabel(seconds)+(tenths?'.'+tenths:'')+' นาที · '+speed+'×';
}
function storyVideoSummary() {
  const indices=storyVideoIndices();
  return indices.length?indices.length+' ฉาก · '+storyVideoDurationLabel(indices)+(storyVideo.done?' · จบชุดฉาก':''):'ยังไม่ได้เลือกฉาก';
}
function storyVideoResetProgress() {
  storyVideo.done=false;storyVideo.stop=null;storyVideo.heldAt=null;storyVideo.lastStopAttempt=-Infinity;
}
function storyVideoFirstTime() {
  storyVideoResetProgress();
  return storyPlayer.film.shots[storyVideoIndices()[0]]?.start ?? 0;
}
function storyVideoChange(indices) {
  if(storyVideo.local)return;
  if(running)setPaused(true);
  storyVideo.selected=new Set(indices.filter(i=>Number.isInteger(i)&&i>=0&&i<storyPlayer.film.shots.length));
  storyVideoEndTake();
  storyVideo.enabled=storyVideo.selected.size>0;
  storyVideo.message='';
  // Preview the shot/time badge without altering the current playhead.
  // Browsing a different camera cut leaves this selection unchanged.
  storyPlayer.forcePaint=true;
  updateStoryControls();
}
function storyVideoToggleShot(index,checked) {
  const next=new Set(storyVideo.selected);
  if(checked===undefined)checked=!next.has(index);
  if(checked)next.add(index);else next.delete(index);
  storyVideoChange([...next]);
}
function storyVideoSelectionText(indices=storyVideoIndices()) {
  if(!indices.length)return 'ทั้งตอน';
  const runs=[];
  for(let i=0;i<indices.length;i++){
    const start=indices[i];let end=start;
    while(i+1<indices.length&&indices[i+1]===end+1)end=indices[++i];
    runs.push(start===end?String(start+1):(start+1)+'-'+(end+1));
  }
  return runs.join(',');
}
function parseStoryVideoSelection(value,count) {
  const input=String(value??'').trim().replace(/[๐-๙]/g,digit=>String(digit.charCodeAt(0)-0x0e50)).replace(/[–—]/g,'-').replace(/\s*-\s*/g,'-');
  if(!input||input==='ทั้งตอน')return [];
  if(input==='ทั้งหมด')return Array.from({length:count},(_,i)=>i);
  const result=new Set();
  for(const token of input.split(/[\s,;]+/)){
    const match=/^(\d+)(?:-(\d+))?$/.exec(token);
    if(!match)throw Error('ใส่เลขฉาก เช่น 1,3-5 หรือ ทั้งตอน');
    const first=Number(match[1]),last=Number(match[2]||match[1]);
    if(first<1||last>count||first>last||!Number.isSafeInteger(first)||!Number.isSafeInteger(last))throw Error('หมายเลขฉากต้องอยู่ในช่วง 1–'+count);
    for(let i=first-1;i<last;i++)result.add(i);
  }
  return [...result].sort((a,b)=>a-b);
}
function storyVideoSetSelection(value) {
  storyVideoChange(parseStoryVideoSelection(value,storyPlayer.film.shots.length));
}
function storyVideoEndTake() {
  if(storyVideo.active)storyPlayer.forcePaint=true;
  storyVideo.active=false;
  storyVideoResetProgress();
}
function storyVideoBeginTake() {
  storyVideoEndTake();
  storyVideo.active=storyVideo.enabled&&storyVideo.selected.size>0;
  if(storyVideo.active){storyPlayer.referenceMode=false;storyPlayer.forcePaint=true;}
}
function storyVideoEnsurePosition() {
  if(!storyVideo.active)return;
  const film=storyPlayer.film;
  if(storyVideo.done||film.finished||!storyVideo.selected.has(film.shotIndex))seekStoryFilm(storyVideoFirstTime(),true);
}
function storyVideoAdvance(advance) {
  const film=storyPlayer.film,shots=film.shots,indices=storyVideoIndices();
  if(storyVideo.done||!indices.length)return;
  let pos=indices.indexOf(film.shotIndex);
  if(pos<0){pos=0;film.seek(shots[indices[0]].start);}
  let remaining=Math.max(0,Number.isFinite(advance)?advance:0);
  let time=film.time, jumped=false;
  // Only consume time in chosen shots. Adjacent cuts retain continuous sound;
  // nonadjacent cuts seek directly and reset audio cues from the skipped region.
  while(pos<indices.length){
    const index=indices[pos],shot=shots[index],left=Math.max(0,shot.end-time);
    if(remaining<left){film.seek(time+remaining);break;}
    if(pos===indices.length-1){
      film.seek(Math.max(shot.start,shot.end-.001));storyVideo.done=true;break;
    }
    remaining-=left;
    const next=indices[++pos];
    jumped=jumped||next!==index+1;
    time=shots[next].start;
  }
  if(jumped){
    storyVoice.stop();stopStoryScore();battleAudio.reset(seed);
    storyPlayer.scoreBeat=-1;storyPlayer.lastAudioTime=film.time;
  }
}
function storyVideoCaptureStart({requestStop}={}) {
  if(filmMode&&storyVideo.enabled&&!storyVideo.local&&typeof requestStop==='function'){
    // Studio can stop a previous take without telling this game (or start a
    // new capture in current-scene mode without launch()). A selected range
    // always describes a fresh clip, never the remainder of an old take.
    const first=storyPlayer.film.shots[storyVideoIndices()[0]]?.start;
    if(!storyVideo.active||storyVideo.done||storyPlayer.film.time!==first){
      const clean=captureClean;storyVideoBeginTake();resetStoryFilm();setCaptureClean(clean);
    }
    if(!running)setPaused(false);
    storyVideo.stop=requestStop;storyVideo.heldAt=null;storyVideo.lastStopAttempt=-Infinity;
  }
}
function storyVideoAfterPaint(now) {
  if(!storyVideo.active||!storyVideo.done)return;
  if(storyVideo.heldAt===null)storyVideo.heldAt=now;
  // Hold the final painted frame briefly before normal encoder finalization.
  if(now-storyVideo.heldAt<180||now-storyVideo.lastStopAttempt<250)return;
  storyVideo.lastStopAttempt=now;
  if(storyVideo.local){stopStoryLocalVideo();return;}
  if(storyVideo.stop?.())storyVideo.stop=null;
}
function storyVideoFilename(indices,story) {
  return story.id+'-ep'+story.episode+'-shots-'+indices.map(i=>i+1).join('-');
}
function storyVideoDownload(blob,name) {
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);
  try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
}
function stopStoryLocalVideo() {
  const state=storyVideo.local;
  if(state&&state.recorder.state!=='inactive'){
    if(running)setPaused(true);
    state.recorder.stop();
  }
}
function startStoryLocalVideo() {
  if(storyVideo.local)return;
  if(document.body.classList.contains('studio-hosted')){
    storyToast('ใช้ปุ่มบันทึกวิดีโอของ SimVerse Studio');return;
  }
  if(typeof MediaRecorder==='undefined'||typeof canvas.captureStream!=='function'){
    storyToast('เบราว์เซอร์นี้ไม่รองรับการบันทึกวิดีโอโดยตรง · ลองผ่าน SimVerse');return;
  }
  const temporary=!storyVideo.enabled||!storyVideo.selected.size;
  if(temporary)storyVideoChange([storyPlayer.film.shotIndex]);
  storyVideoBeginTake();
  storyVideo.message='';
  // Preparation paints the first selected frame before constructing the encoder.
  const clean=captureClean;resetStoryFilm();setCaptureClean(clean);
  const chunks=[],indices=storyVideoIndices(),name=storyVideoFilename(indices,storyPlayer.story);
  let stream,recorder;
  try{
    stream=canvas.captureStream(30);
    for(const track of battleAudio.capture?.stream?.getAudioTracks()||[])stream.addTrack(track.clone());
    const mime=['video/mp4','video/webm;codecs=vp8,opus','video/webm'].find(type=>MediaRecorder.isTypeSupported(type));
    recorder=new MediaRecorder(stream,mime?{mimeType:mime}:{});
    const state={recorder,failed:false};
    storyVideo.local=state;
    recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
    recorder.onerror=()=>{state.failed=true;stopStoryLocalVideo();};
    recorder.onstart=()=>{if(storyVideo.local===state&&recorder.state==='recording')setPaused(false);};
    recorder.onstop=()=>{
      stream.getTracks().forEach(track=>track.stop());
      if(storyVideo.local!==state)return;
      storyVideo.local=null;
      storyVideoEndTake();
      if(temporary){storyVideo.selected.clear();storyVideo.enabled=false;storyPlayer.forcePaint=true;}
      const type=recorder.mimeType||chunks[0]?.type||'video/webm';
      if(!state.failed&&chunks.length){
        storyVideoDownload(new Blob(chunks,{type}),name+(type.includes('mp4')?'.mp4':'.webm'));
        storyVideo.message='ดาวน์โหลดวิดีโอแล้ว';
      }else storyVideo.message='บันทึกไม่สำเร็จ · ลองอีกครั้ง';
      storyToast(storyVideo.message);
      updateStoryControls();
    };
    recorder.start(1000);
    if($('storyVideoDialog')?.open)$('storyVideoDialog').close();
    updateStoryControls();
  }catch(error){
    stream?.getTracks().forEach(track=>track.stop());storyVideo.local=null;
    storyVideoEndTake();
    if(temporary){storyVideo.selected.clear();storyVideo.enabled=false;}
    storyVideo.message='เริ่มบันทึกไม่ได้ · '+String(error.message||error);storyToast(storyVideo.message);updateStoryControls();
  }
}
function storyVideoLeave() {
  stopStoryLocalVideo();
  storyVideo.enabled=false;storyVideo.selected.clear();
  storyVideo.message='';storyVideoEndTake();
}
function setupStoryVideoUI() {
  const shots=storyPlayer.film.shots,dialog=$('storyVideoDialog'),list=$('storyVideoList');
  shots.forEach((shot,index)=>{
    const label=storyElement('label','story-video-item');
    const input=document.createElement('input');input.type='checkbox';input.dataset.shot=String(index);
    input.onchange=()=>{clearStoryVideoFieldErrors();storyVideoToggleShot(index,input.checked);};
    label.append(input,storyElement('span',null,(index+1)+' · '+shot.label+' ('+storyTimeLabel(shot.start)+'–'+storyTimeLabel(shot.end)+')'));
    const row=storyElement('div','story-video-row'),view=storyElement('button','story-video-view','ดู');
    view.type='button';view.setAttribute('aria-label','ดูฉาก '+(index+1));view.onclick=()=>{chooseStoryScene(index);dialog.close();};
    row.append(label,view);list.append(row);
  });
  $('storyVideoOpen').onclick=()=>storyVideo.local?stopStoryLocalVideo():startStoryLocalVideo();
  $('storyVideoSelect').onclick=()=>{
    if(storyVideo.local)return;
    clearStoryVideoFieldErrors();dialog.showModal();updateStoryVideoUI();
    list.querySelector('[data-shot="'+storyPlayer.film.shotIndex+'"]')?.closest('label')?.scrollIntoView({block:'nearest'});
  };
  $('storyVideoClose').onclick=()=>dialog.close();
  dialog.onclose=()=>{clearStoryVideoFieldErrors();updateStoryVideoUI();};
  $('storyVideoClear').onclick=()=>{clearStoryVideoFieldErrors();storyVideoChange([]);};
  $('storyVideoRecord').onclick=startStoryLocalVideo;
  for(const id of ['storyVideoRange','storyVideoInline']){
    const field=$(id);
    field.oninput=()=>{
      try{
        const selected=parseStoryVideoSelection(field.value,shots.length);
        clearStoryVideoFieldErrors();
        storyVideoChange(selected);
      }catch(error){
        field.setCustomValidity(error.message);
        field.setAttribute('aria-invalid','true');
        updateStoryVideoUI();
      }
    };
    field.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();field.blur();}};
    field.onblur=()=>updateStoryVideoUI();
  }
  const jump=$('storyShotNumber');
  jump.onchange=()=>{
    const value=Number(jump.value.trim().replace(/[๐-๙]/g,digit=>String(digit.charCodeAt(0)-0x0e50)));
    if(Number.isInteger(value)&&value>=1&&value<=shots.length)chooseStoryScene(value-1);
    else {jump.value=String(storyPlayer.film.shotIndex+1);storyToast('เลือกเลขฉาก 1–'+shots.length);}
  };
  jump.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();jump.blur();}};
}
function clearStoryVideoFieldErrors() {
  for(const id of ['storyVideoRange','storyVideoInline']){
    const field=$(id);if(field){field.setCustomValidity('');field.removeAttribute('aria-invalid');}
  }
}
function updateStoryVideoUI() {
  if(!$('storyVideoOpen'))return;
  const local=!!storyVideo.local,count=storyVideoIndices().length;
  const label=local?'หยุดอัด':count?'อัด '+count+' ฉาก':'อัดฉากนี้';
  $('storyVideoOpen').textContent=label;
  $('storyVideoOpen').setAttribute('aria-pressed',String(local));
  $('storyVideoSelect').disabled=local;
  $('storyVideoSelect').textContent=count?'รายการ ('+count+')':'รายการฉาก';
  $('storyVideoSummary').textContent=count?storyVideoSummary():'ฉากปัจจุบัน · '+storyVideoDurationLabel([storyPlayer.film.shotIndex]);
  const inline=$('storyVideoInline'),range=$('storyVideoRange'),dialog=$('storyVideoDialog'),jump=$('storyShotNumber');
  const invalid=inline.validity.customError?inline:dialog.open&&range.validity.customError?range:null;
  $('storyVideoStatus').textContent=invalid?invalid.validationMessage:local?'กำลังอัด · '+storyVideoSummary():storyVideo.message||(count?storyVideoSummary():'');
  $('storyVideoOpen').disabled=!local&&!!invalid;
  $('storyVideoRecord').disabled=!!invalid;
  $('storyVideoRecord').textContent=label;
  $('storyVideoClear').disabled=!count&&!invalid;
  inline.disabled=jump.disabled=local;
  for(const field of [inline,range]){
    if(document.activeElement!==field&&!field.validity.customError)field.value=count?storyVideoSelectionText():'';
  }
  if(document.activeElement!==jump)jump.value=String(storyPlayer.film.shotIndex+1);
  if($('storyVideoDialog').open){
    for(const input of $('storyVideoList').querySelectorAll('input')){
      const index=Number(input.dataset.shot);
      input.checked=storyVideo.selected.has(index);
      input.closest('label').classList.toggle('selected',input.checked);
      input.closest('label').classList.toggle('current',index===storyPlayer.film.shotIndex);
    }

  }
  for(const id of ['storyReference','storyShotPrevious','storyShotReplay','storyShotNext','storySeek','storyRestart','storyPlay','storySpeed','storyPanelToggle','storyHome','storyLibrary','storyResolution','storyCamera','storyQuality','storyActor','storyAddCue','storyClearCues','storyCaptions','storyMusic']){
    if(local&&$(id))$(id).disabled=true;
  }
  if(!local){
    for(const id of ['storyReference','storyShotReplay','storySeek','storyRestart','storyPlay','storySpeed','storyPanelToggle','storyHome','storyLibrary','storyResolution','storyCamera','storyQuality','storyActor','storyAddCue','storyClearCues','storyCaptions','storyMusic'])if($(id))$(id).disabled=false;
  }
}
function storyVideoStudioControls() {
  const group='01 · ฉากในกล้อง',modern=Number(window.SimVerse?.version)>=10;
  const action=(id,label,apply)=>({id,group,label,kind:'action',apply,lockDuringRecording:true});
  return [
    action('shotVideoOnly','เลือกอัดเฉพาะฉากนี้',()=>storyVideoChange([storyPlayer.film.shotIndex])),
    {id:'shotVideoToggle',group,label:'รวมฉากนี้ในคลิป',kind:'boolean',
      read:()=>storyVideo.selected.has(storyPlayer.film.shotIndex),
      apply:value=>storyVideoToggleShot(storyPlayer.film.shotIndex,value===true),lockDuringRecording:true},
    ...(modern?[{id:'shotVideoSelection',group,label:'เลขฉากที่อัด (เช่น 1,3-5)',kind:'text',maxLength:80,
      read:()=>storyVideoSelectionText(),apply:storyVideoSetSelection,lockDuringRecording:true}]:[]),
    {id:'shotVideoSummary',group,label:'ความยาวคลิปโดยประมาณ',kind:'status',
      read:()=>storyVideoIndices().length?storyVideoSelectionText()+' · '+storyVideoSummary():'ทั้งตอน · เลือกฉากเพื่อคำนวณความยาวคลิป'},
    action('shotVideoClear','ล้างชุดฉาก / เล่นทั้งตอน',()=>storyVideoChange([]))
  ];
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&storyVideo.local)stopStoryLocalVideo();});
