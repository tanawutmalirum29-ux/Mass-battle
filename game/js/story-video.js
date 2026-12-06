'use strict';

// One authored camera cut = one shot. Selection is sorted in story order, not
// click order. No extra render surface or recorder is created inside Studio.
const storyVideo = { enabled:false, selected:new Set(), done:false, rangeStart:1,
  rangeEnd:1, stop:null, heldAt:null, lastStopAttempt:-Infinity, local:null };

function storyVideoIndices() {
  return [...storyVideo.selected].filter(i=>Number.isInteger(i)&&i>=0&&i<storyPlayer.film.shots.length).sort((a,b)=>a-b);
}
function storyVideoSummary() {
  const indices=storyVideoIndices(), shots=storyPlayer.film.shots;
  const seconds=indices.reduce((sum,i)=>sum+shots[i].end-shots[i].start,0);
  return (indices.length?indices.length+' ฉาก · '+storyTimeLabel(seconds)+' นาที':'ยังไม่ได้เลือกฉาก')+
    (storyVideo.enabled?' · ใช้งาน':'')+(storyVideo.done?' · จบชุดฉาก':'');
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
  storyVideoResetProgress();
  if(!storyVideo.selected.size)storyVideo.enabled=false;
  if(storyVideo.enabled)seekStoryFilm(storyVideoFirstTime());
  storyPlayer.forcePaint=true;
  updateStoryControls();refreshStudioControls();
}
function storyVideoToggleShot(index,checked) {
  const next=new Set(storyVideo.selected);
  if(checked===undefined)checked=!next.has(index);
  if(checked)next.add(index);else next.delete(index);
  storyVideoChange([...next]);
}
function storyVideoAddRange(start,end) {
  const count=storyPlayer.film.shots.length;
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<1||end>count||start>end)throw Error('เลือกช่วงฉากจาก 1 ถึง '+count+' ตามลำดับ');
  const next=new Set(storyVideo.selected);
  for(let i=start-1;i<end;i++)next.add(i);
  storyVideoChange([...next]);
}
function storyVideoEnable(enabled) {
  if(storyVideo.local)return;
  if(running)setPaused(true);
  if(enabled&&!storyVideo.selected.size)storyVideo.selected.add(storyPlayer.film.shotIndex);
  storyVideo.enabled=enabled===true;
  storyVideoResetProgress();
  if(storyVideo.enabled){
    storyPlayer.referenceMode=false;
    seekStoryFilm(storyVideoFirstTime());
  }
  storyPlayer.forcePaint=true;renderStoryFilm();updateStoryControls();refreshStudioControls();
}
function storyVideoEnsurePosition() {
  if(!storyVideo.enabled)return;
  const film=storyPlayer.film;
  if(storyVideo.done||film.finished||!storyVideo.selected.has(film.shotIndex))seekStoryFilm(storyVideoFirstTime());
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
    stopStoryScore();battleAudio.reset(seed);
    storyPlayer.scoreBeat=-1;storyPlayer.lastAudioTime=film.time;
  }
}
function storyVideoCaptureStart({requestStop}={}) {
  if(filmMode&&storyVideo.enabled&&!storyVideo.local&&typeof requestStop==='function'){
    storyVideo.stop=requestStop;storyVideo.heldAt=null;storyVideo.lastStopAttempt=-Infinity;
  }
}
function storyVideoAfterPaint(now) {
  if(!storyVideo.enabled||!storyVideo.done)return;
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
  storyVideoEnable(true);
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
      const type=recorder.mimeType||chunks[0]?.type||'video/webm';
      if(!state.failed&&chunks.length){
        storyVideoDownload(new Blob(chunks,{type}),name+(type.includes('mp4')?'.mp4':'.webm'));
        storyToast('ส่งไฟล์วิดีโอให้เบราว์เซอร์ดาวน์โหลดแล้ว');
      }else storyToast('บันทึกวิดีโอไม่สำเร็จ · ลองอีกครั้ง');
      updateStoryControls();
    };
    recorder.start(1000);
    $('storyVideoDialog')?.close();
    updateStoryControls();
  }catch(error){
    stream?.getTracks().forEach(track=>track.stop());storyVideo.local=null;
    storyToast('เริ่มบันทึกไม่ได้ · '+String(error.message||error));updateStoryControls();
  }
}
function storyVideoLeave() {
  stopStoryLocalVideo();
  storyVideo.enabled=false;storyVideo.selected.clear();
  storyVideo.rangeStart=storyVideo.rangeEnd=1;storyVideoResetProgress();
}
function setupStoryVideoUI() {
  const shots=storyPlayer.film.shots,dialog=$('storyVideoDialog'),list=$('storyVideoList');
  const start=$('storyVideoRangeStart'),end=$('storyVideoRangeEnd');
  start.max=end.max=String(shots.length);start.value=end.value='1';
  shots.forEach((shot,index)=>{
    const label=storyElement('label','story-video-item');
    const input=document.createElement('input');input.type='checkbox';input.dataset.shot=String(index);
    input.onchange=()=>storyVideoToggleShot(index,input.checked);
    label.append(input,storyElement('span',null,(index+1)+' · '+shot.label+' ('+storyTimeLabel(shot.start)+'–'+storyTimeLabel(shot.end)+')'));
    list.append(label);
  });
  $('storyVideoOpen').onclick=()=>{
    if(storyVideo.local){stopStoryLocalVideo();return;}
    if(!storyVideo.selected.size)storyVideoToggleShot(storyPlayer.film.shotIndex,true);
    start.value=String(storyVideo.rangeStart=storyPlayer.film.shotIndex+1);
    end.value=String(storyVideo.rangeEnd=storyPlayer.film.shotIndex+1);
    dialog.showModal();updateStoryVideoUI();
  };
  $('storyVideoClose').onclick=()=>dialog.close();
  $('storyVideoCurrent').onclick=()=>storyVideoChange([storyPlayer.film.shotIndex]);
  $('storyVideoAll').onclick=()=>storyVideoChange(shots.map((_,i)=>i));
  $('storyVideoClear').onclick=()=>storyVideoChange([]);
  $('storyVideoAddRange').onclick=()=>{try{
    storyVideo.rangeStart=Number(start.value);storyVideo.rangeEnd=Number(end.value);
    storyVideoAddRange(storyVideo.rangeStart,storyVideo.rangeEnd);
  }catch(error){$('storyVideoSummary').textContent=error.message;}};
  $('storyVideoUse').onclick=()=>{storyVideoEnable(true);dialog.close();};
  $('storyVideoFull').onclick=()=>{storyVideoEnable(false);dialog.close();};
  $('storyVideoRecord').onclick=startStoryLocalVideo;
}
function updateStoryVideoUI() {
  if(!$('storyVideoOpen'))return;
  const local=!!storyVideo.local;
  $('storyVideoOpen').textContent=local?'หยุดบันทึก':'ถ่ายวิดีโอฉาก';
  $('storyVideoOpen').setAttribute('aria-pressed',String(storyVideo.enabled||local));
  $('storyVideoSummary').textContent=storyVideoSummary();
  $('storyVideoStatus').textContent=local?'กำลังบันทึก · '+storyVideoSummary():storyVideo.enabled?storyVideoSummary():'';
  $('storyVideoRecord').disabled=!storyVideo.selected.size;
  $('storyVideoUse').disabled=!storyVideo.selected.size;
  if($('storyVideoDialog').open){
    for(const input of $('storyVideoList').querySelectorAll('input'))input.checked=storyVideo.selected.has(Number(input.dataset.shot));
  }
  for(const id of ['storyReference','storyShotPrevious','storyShotReplay','storyShotNext','storySeek','storyRestart','storyPlay','storySpeed','storyPanelToggle','storyHome','storyLibrary','storyResolution','storyCamera','storyQuality','storyActor','storyAddCue','storyClearCues','storyCaptions','storyMusic']){
    if(local&&$(id))$(id).disabled=true;
  }
  if(!local){
    for(const id of ['storyReference','storyShotReplay','storySeek','storyRestart','storyPlay','storySpeed','storyPanelToggle','storyHome','storyLibrary','storyResolution','storyCamera','storyQuality','storyActor','storyAddCue','storyClearCues','storyCaptions','storyMusic'])if($(id))$(id).disabled=false;
  }
}
function storyVideoStudioControls() {
  const group='01a · ถ่ายวิดีโอฉาก',count=storyPlayer.film.shots.length;
  const action=(id,label,apply)=>({id,group,label,kind:'action',apply,lockDuringRecording:true});
  const number=(id,label,key)=>({id,group,label,kind:'number',input:'keypad',min:1,max:count,step:1,
    read:()=>storyVideo[key],apply:value=>{if(!Number.isInteger(Number(value))||Number(value)<1||Number(value)>count)throw Error('เลือกหมายเลขฉาก 1–'+count);storyVideo[key]=Number(value);},lockDuringRecording:true});
  return [
    {id:'shotVideoMode',group,label:'บันทึกเฉพาะชุดฉากที่เลือก',kind:'boolean',read:()=>storyVideo.enabled,apply:storyVideoEnable,lockDuringRecording:true},
    {id:'shotVideoSummary',group,label:'จำนวนและความยาวชุดฉาก',kind:'status',read:storyVideoSummary},
    {id:'shotVideoList',group,label:'หมายเลขฉากที่เลือก',kind:'status',read:()=>storyVideoIndices().map(i=>i+1).join(', ').slice(0,240)||'ยังไม่ได้เลือก'},
    action('shotVideoOnly','เลือกเฉพาะฉากปัจจุบัน',()=>storyVideoChange([storyPlayer.film.shotIndex])),
    action('shotVideoToggle','เพิ่ม / เอาฉากปัจจุบันออก',()=>storyVideoToggleShot(storyPlayer.film.shotIndex)),
    number('shotVideoFrom','ช่วงฉาก · เริ่ม','rangeStart'),
    number('shotVideoTo','ช่วงฉาก · สิ้นสุด','rangeEnd'),
    action('shotVideoRange','เพิ่มช่วงฉากที่กำหนด',()=>storyVideoAddRange(storyVideo.rangeStart,storyVideo.rangeEnd)),
    action('shotVideoAll','เลือกทุกฉาก',()=>storyVideoChange(storyPlayer.film.shots.map((_,i)=>i))),
    action('shotVideoClear','ล้างฉากที่เลือก',()=>storyVideoChange([])),
    {id:'shotVideoHelp',group,label:'วิธีถ่าย',kind:'status',read:()=> 'เลือกฉาก · เปิดโหมด · ใช้ปุ่มบันทึกของ Studio (เริ่มใหม่) · SDK v10 หยุดเมื่อจบชุด'}
  ];
}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&storyVideo.local)stopStoryLocalVideo();});
